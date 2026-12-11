// Runs loadout abilities (brief §14): energy + cooldown checks, frame-timed
// startup → active → recovery, and each implemented ability's effect.
import * as THREE from 'three'
import { G } from '../world'
import { useGame } from '../store'
import { sfx, sfxVar } from '../audio'
import { burst } from '../fx'
import { vfx } from '../render/vfx'
import { cameraFx } from '../camera/cameraFx'
import { lock } from '../camera/lockOn'
import { getUp } from '../space'
import { projectTangent } from '../math'
import { hittables, resolveHit, type Hittable } from '../combat/targets'
import { fireBolt } from '../combat/projectiles'
import type { AttackDef } from '../combat/attacks.config'
import { ABILITIES, type AbilityDef } from './abilities.config'
import { getLoadout } from '../progression/LoadoutManager'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any
const FPS = 60

export const abilityState = {
  cooldowns: {} as Record<string, number>,
  /** curved dash in progress (Foxfire Dash) */
  dash: null as null | { from: THREE.Vector3; ctrl: THREE.Vector3; to: THREE.Vector3; t: number; dur: number },
  cast: null as null | { def: AbilityDef; t: number; fired: boolean; dir: THREE.Vector3 },
  /** Umbral Arms combo in progress (the ShadowArms visual reads on / swing / side) */
  arms: null as null | { def: AbilityDef; t: number; i: number; on: number; swing: number; side: number },
}
if (import.meta.env && import.meta.env.DEV) (window as Any).__abilities = abilityState

const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const _c = new THREE.Vector3()
const _up = new THREE.Vector3()
const _list: Hittable[] = []

/** combat-system attack data synthesised from an ability config */
function asAttack(a: AbilityDef, extra: Partial<AttackDef> = {}): AttackDef {
  return {
    id: 'ab_' + a.id,
    weapon: 'katana',
    kind: 'ranged',
    pose: 'bow',
    startup: a.startup,
    active: a.active,
    recovery: a.recovery,
    damage: a.damage,
    posture: a.posture,
    knockback: a.params?.knockback ?? 3,
    lift: 0,
    reaction: 'stagger',
    hitstop: 0.07,
    shake: 0.2,
    cancel: { from: a.startup + a.active, into: ['dodge'] },
    vfx: a.vfx[0] || '',
    sfx: a.sfx,
    hitSfx: 'hit',
    ...extra,
  }
}

function ctx() {
  const p = G.player as Any
  return { origin: p.pos, up: p.up, damageMul: 1, postureMul: 1, counter: false }
}

export function abilityReadiness(id: string) {
  const def = ABILITIES[id]
  const p = G.player as Any
  const cd = abilityState.cooldowns[id] || 0
  return { cd, frac: def ? cd / def.cooldown : 0, affordable: !!def && p.energy >= def.energyCost }
}

/** try to cast the ability in a loadout slot (0..3) */
export function castSlot(slot: number, wish: THREE.Vector3, wishLen: number): boolean {
  const id = getLoadout()[slot]
  const st = useGame.getState() as Any
  if (!id) {
    st.toast('Empty ability slot', 'Set your loadout before entering an arena.', 'locked')
    return false
  }
  const def = ABILITIES[id]
  const p = G.player as Any
  if (abilityState.cast || p.dead || p.hurtT > 0 || p.action === 'dodge' || p.action === 'guardBreak') return false
  if ((abilityState.cooldowns[id] || 0) > 0) {
    sfx('uiBack', 0.4)
    return false
  }
  if (p.energy < def.energyCost) {
    sfx('uiBack', 0.4)
    st.toast('Not enough energy', def.displayName + ' needs ' + def.energyCost + '.', 'locked')
    return false
  }
  p.energy -= def.energyCost
  p.energyDelay = 1
  abilityState.cooldowns[id] = def.cooldown
  // direction: input, else facing (projected on the ground plane)
  const dir = (wishLen > 0.1 ? wish.clone() : p.facing.clone()) as THREE.Vector3
  projectTangent(dir, p.up).normalize()
  abilityState.cast = { def, t: 0, fired: false, dir }
  p.castT = (def.startup + def.active + def.recovery) / FPS
  if (p.action === 'attack' || p.action === 'charge') p.action = 'none'
  p.guarding = false
  sfxVar(def.sfx, 0.5, 0.1)
  if (def.id === 'shadow_step') {
    // sink into shadow: no i-frames until the exit (brief: "i-frames on exit only")
    burst(_v.copy(p.pos), { count: 14, color: '#1a1238', color2: '#8f7bff', speed: 3, life: 0.45, size: 0.14, grav: -1 })
  }
  return true
}

function fire(def: AbilityDef, dir: THREE.Vector3) {
  const p = G.player as Any
  getUp(p.pos, _up)
  switch (def.id) {
    case 'echo_pulse': {
      const feet = _v.copy(p.pos).addScaledVector(_up, -0.8)
      vfx.shockwave(feet, _up, def.range * 1.15, def.color, 0.5)
      cameraFx.shake(0.25)
      cameraFx.impact(0.3)
      sfx('echo', 0.6, 1.3)
      const atk = asAttack(def, { reaction: 'stagger', knockback: def.params?.knockback ?? 8, hitstop: 0.08 })
      for (const h of hittables(_list)) {
        h.center(_c)
        if (_c.distanceTo(p.pos) > def.range + h.radius) continue
        resolveHit(h, atk, ctx(), _w.copy(_c).lerp(p.pos, 0.3))
      }
      break
    }
    case 'spirit_bolt': {
      const from = _w.copy(p.pos).addScaledVector(_up, 0.55).addScaledVector(p.facing, 0.6).clone()
      const aim = _v
      if (lock.target) aim.copy(lock.raw).sub(from)
      else {
        // nearest target in front, else straight ahead
        let best: Hittable | null = null
        let bd = def.range
        for (const h of hittables(_list)) {
          h.center(_c)
          const d = _c.distanceTo(from)
          if (d > bd) continue
          if (_c.clone().sub(from).normalize().dot(dir) < 0.75) continue
          bd = d
          best = h
        }
        if (best) best.center(aim).sub(from)
        else aim.copy(dir)
      }
      aim.normalize()
      _c.copy(aim)
      projectTangent(_c, p.up)
      if (_c.lengthSq() > 1e-4) p.facing.copy(_c.normalize())
      const atk = asAttack(def, {
        projectile: { speed: def.params?.speed ?? 40, gravity: 0, range: def.range, radius: 0.38, pierce: false, color: def.color, length: 1.4 },
        reaction: 'flinch',
      })
      fireBolt(atk, from, aim, ctx())
      cameraFx.fovPunch(-2, 0.2)
      break
    }
    case 'guard_ward': {
      p.wardT = def.params?.duration ?? 2.5
      p.wardReduction = def.params?.reduction ?? 0.6
      vfx.shockwave(_v.copy(p.pos).addScaledVector(_up, -0.8), _up, 2, def.color, 0.4)
      sfx('heal', 0.6, 1.4)
      break
    }
    case 'foxfire_dash': {
      const phys = G.phys as Any
      const dist = def.range
      let free = dist
      if (phys.world && phys.rapier) {
        if (!(G as Any)._stepProbe) (G as Any)._stepProbe = new phys.rapier.Ball(0.4)
        const flags = phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS
        const hit = phys.world.castShape(_w.copy(p.pos).addScaledVector(_up, 0.2), { x: 0, y: 0, z: 0, w: 1 }, dir, (G as Any)._stepProbe, 0, dist, true, flags, undefined, undefined, phys.body || undefined)
        if (hit) free = Math.max(0, hit.time_of_impact - 0.3)
      }
      const from = p.pos.clone()
      const to = p.pos.clone().addScaledVector(dir, free)
      // bend the path to the side you are steering (or alternate)
      const side = (abilityState as Any).side = -((abilityState as Any).side || 1)
      const ctrl = from.clone().lerp(to, 0.5).add(new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(side * (def.params?.bend ?? 3) * (free / dist)))
      abilityState.dash = { from, ctrl, to, t: 0, dur: def.params?.dashTime ?? 0.24 }
      p.iframes = Math.max(p.iframes, def.params?.iframes ?? 0.25)
      // the foxfire orb left behind drifts at the nearest target
      let target: Hittable | null = null
      let bd = 20
      for (const h of hittables(_list)) {
        h.center(_c)
        const d = _c.distanceTo(from)
        if (d < bd) {
          bd = d
          target = h
        }
      }
      const aim = target ? target.center(_c).sub(from).normalize() : dir.clone()
      fireBolt(asAttack(def, { projectile: { speed: def.params?.orbSpeed ?? 7, gravity: 0, range: 18, radius: 0.55, pierce: false, color: def.color, length: 0.6 }, reaction: 'stagger', knockback: 5 }), from.clone().addScaledVector(_up, 0.4), aim, ctx())
      burst(_v.copy(from), { count: 14, color: def.color, color2: '#ffffff', speed: 3, life: 0.5, size: 0.14, grav: -1 })
      cameraFx.fovPunch(5, 0.25)
      sfxVar('dodge', 0.7, 0.1)
      sfx('ignite', 0.4, 1.8)
      break
    }
    case 'wisteria_bind': {
      // locked target, else the nearest target in front within range
      let best: Hittable | null = null
      if (lock.target) best = hittables(_list).find((h) => h.id === lock.target!.id) || null
      if (!best) {
        let bd = def.range
        for (const h of hittables(_list)) {
          h.center(_c)
          const d = _c.distanceTo(p.pos)
          if (d > bd || _w.copy(_c).sub(p.pos).normalize().dot(dir) < 0.5) continue
          bd = d
          best = h
        }
      }
      if (!best) {
        sfx('uiBack', 0.4)
        break
      }
      best.center(_c)
      const feet = _w.copy(_c).addScaledVector(_up, -0.9)
      vfx.shockwave(feet, _up, 1.8, def.color, 0.5)
      for (let i = 0; i < 4; i++) burst(_v.copy(feet).addScaledVector(_up, 0.3 + i * 0.35), { count: 6, color: '#5a3fa8', color2: def.color, speed: 2, life: 0.7, size: 0.15, grav: 0 })
      best.root?.(def.params?.root ?? 1.2)
      resolveHit(best, asAttack(def, { reaction: 'flinch', knockback: 0, hitstop: 0.05 }), ctx(), _c.clone())
      sfx('spore', 0.6, 0.8)
      break
    }
    case 'umbral_arms': {
      abilityState.arms = { def, t: 0, i: 0, on: 0, swing: 0, side: 1 }
      sfx('tkGrab', 0.5, 0.7)
      burst(_v.copy(p.pos), { count: 16, color: '#160c20', color2: def.color, speed: 3, life: 0.5, size: 0.18, grav: -1 })
      break
    }
    case 'shadow_step': {
      const phys = G.phys as Any
      const dist = def.range
      let free = dist
      if (phys.world && phys.rapier) {
        if (!(G as Any)._stepProbe) (G as Any)._stepProbe = new phys.rapier.Ball(0.4)
        const origin = _w.copy(p.pos).addScaledVector(_up, 0.2)
        const flags = phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS
        const hit = phys.world.castShape(origin, { x: 0, y: 0, z: 0, w: 1 }, dir, (G as Any)._stepProbe, 0, dist, true, flags, undefined, undefined, phys.body || undefined)
        if (hit) free = Math.max(0, hit.time_of_impact - 0.25)
      }
      const start = p.pos.clone()
      p.pos.addScaledVector(dir, free)
      phys.body?.setTranslation(p.pos, true)
      p.vel.copy(dir).multiplyScalar(4)
      p.iframes = Math.max(p.iframes, def.params?.exitIframes ?? 0.35)
      // shadow trail between the two points
      for (let i = 0; i <= 6; i++) burst(_v.copy(start).lerp(p.pos, i / 6), { count: 3, color: '#1a1238', color2: '#6a4cff', speed: 1, life: 0.4, size: 0.13, grav: 0 })
      vfx.shockwave(_v.copy(p.pos).addScaledVector(_up, -0.8), _up, 1.8, def.color, 0.35)
      cameraFx.fovPunch(4, 0.25)
      sfxVar('dodge', 0.7, 0.1)
      break
    }
  }
}

/** per frame (before locomotion) */
export function updateAbilities(dt: number) {
  const p = G.player as Any
  for (const k in abilityState.cooldowns) abilityState.cooldowns[k] = Math.max(0, abilityState.cooldowns[k] - dt)
  p.wardT = Math.max(0, (p.wardT || 0) - dt)
  // curved dash: move along a quadratic arc
  const d = abilityState.dash
  if (d) {
    d.t += dt
    const k = Math.min(1, d.t / d.dur)
    const a = (1 - k) * (1 - k)
    const b2 = 2 * (1 - k) * k
    const c2 = k * k
    p.pos.set(a * d.from.x + b2 * d.ctrl.x + c2 * d.to.x, a * d.from.y + b2 * d.ctrl.y + c2 * d.to.y, a * d.from.z + b2 * d.ctrl.z + c2 * d.to.z)
    ;(G.phys as Any).body?.setTranslation(p.pos, true)
    if (Math.random() < 0.8) burst(_v.copy(p.pos), { count: 2, color: '#9fd8ff', color2: '#ffffff', speed: 1, life: 0.35, size: 0.12, grav: 0 })
    if (k >= 1) abilityState.dash = null
  }
  updateArms(dt)
  const c = abilityState.cast
  if (!c) return
  if (p.dead || p.hurtT > 0) {
    // interrupted before the effect: refund half the cooldown
    if (!c.fired) abilityState.cooldowns[c.def.id] *= 0.5
    abilityState.cast = null
    return
  }
  c.t += dt
  const f = c.t * FPS
  if (!c.fired && f >= c.def.startup) {
    c.fired = true
    fire(c.def, c.dir)
  }
  if (f >= c.def.startup + c.def.active + c.def.recovery) abilityState.cast = null
}

/** one swing of the Umbral Arms combo (two cone swipes, then an area slam) */
function armsHit(def: AbilityDef, n: number) {
  const p = G.player as Any
  getUp(p.pos, _up)
  const slam = n === 2
  const P = def.params || {}
  const center = slam ? _c.copy(p.pos).addScaledVector(p.facing, P.slamReach ?? 2.2) : _c.copy(p.pos)
  const reach = slam ? (P.slamRadius ?? 3.2) : def.range
  const cosArc = Math.cos(THREE.MathUtils.degToRad((P.arc ?? 150) / 2))
  const atk = asAttack(def, {
    damage: Math.round(def.damage * (slam ? (P.slamMul ?? 1.8) : 1)),
    posture: slam ? def.posture * 2 : def.posture,
    reaction: slam ? 'stagger' : 'flinch',
    knockback: slam ? (P.knockback ?? 9) : 3,
    hitstop: slam ? 0.1 : 0.06,
    kind: slam ? 'slam' : 'heavy',
  })
  const hitPos = new THREE.Vector3()
  for (const h of hittables(_list)) {
    h.center(hitPos)
    _w.copy(hitPos).sub(center)
    const d = _w.length()
    if (d > reach + h.radius) continue
    if (!slam && d > 0.6 && _w.normalize().dot(p.facing) < cosArc) continue
    resolveHit(h, atk, ctx(), hitPos.clone().lerp(center, 0.3))
  }
  if (slam) {
    vfx.shockwave(_v.copy(center).addScaledVector(_up, -0.8), _up, reach * 1.2, def.color, 0.45)
    burst(_v.copy(center), { count: 22, color: '#160c20', color2: def.color, speed: 6, life: 0.6, size: 0.2, grav: 4 })
    cameraFx.shake(0.35)
    cameraFx.impact(0.4)
    sfx('slam', 0.6, 0.9)
  } else {
    vfx.spark(_v.copy(p.pos).addScaledVector(p.facing, 1.6), 0.9, def.color)
    sfxVar('swingHeavy', 0.55, 0.15)
    cameraFx.shake(0.15)
  }
}

function updateArms(dt: number) {
  const a = abilityState.arms
  if (!a) return
  const p = G.player as Any
  a.t += dt
  const P = a.def.params || {}
  const times = [0, P.hit2 ?? 0.3, P.hit3 ?? 0.68]
  a.on = Math.min(1, a.on + dt * 8)
  if (p.dead) a.i = 99
  const next = times[a.i]
  if (next !== undefined) {
    // aim each swing at the lock-on target if there is one
    if (lock.target) {
      _w.copy(lock.raw).sub(p.pos)
      projectTangent(_w, p.up)
      if (_w.lengthSq() > 1e-4) p.facing.copy(_w.normalize())
    }
    a.side = a.i % 2 ? -1 : 1
    a.swing = THREE.MathUtils.clamp(1 - (next - a.t) / 0.2, 0, 1)
    if (a.t >= next) {
      armsHit(a.def, a.i)
      a.i++
    }
  } else {
    a.swing = 1
    a.on -= dt * 4
    if (a.on <= 0) abilityState.arms = null
  }
}

export function resetAbilities() {
  abilityState.arms = null
  abilityState.dash = null
  abilityState.cooldowns = {}
  abilityState.cast = null
}
