// Boss 04 — Kazuki Araya, aggressive shadow-construct fighter (brief §7, REF-04).
// Relentless pressure, heavy attacks, battlefield control: closes distance
// aggressively, chains melee into ranged constructs, uses binding attacks and
// punishes repeated dodges in the same direction. Ability family "Umbral Veil":
// Umbral Arms, Shadow Bind, Veil Step, Crescent Construct; ultimate "Silent
// Dusk" (a domain that dims the arena). Tunables at the top.
import * as THREE from 'three'
import { G } from '../../world'
import { useGame } from '../../store'
import { sfx, sfxVar } from '../../audio'
import { burst } from '../../fx'
import { vfx } from '../../render/vfx'
import { cameraFx } from '../../camera/cameraFx'
import { registerHittable } from '../../combat/targets'
import { registerLockTarget } from '../../camera/lockOn'
import type { BossApi, BossConfig, BossEntity, BossMove } from '../BossStateMachine'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export const KAZUKI_TUNING = {
  maxHp: 1500,
  maxPosture: 140,
  /** Umbral Arms: three construct swings, the last a slam that smashes cover */
  arms: { dmg: [9, 11, 18], range: 3.6, arc: 160, times: [0.45, 0.85, 1.4], lunge: 7, slamRadius: 3, slamTele: 0.5 },
  /** Shadow Bind: a chain lane; caught = rooted, pulled in and hit */
  bind: { telegraph: 0.6, length: 16, width: 1.4, root: 1.0, dmg: 6, pullTime: 0.25, followDmg: 14 },
  /** Veil Step: vanish, reappear at your flank (or where your repeated dodge goes) and strike */
  veil: { vanish: 0.25, strikeTele: 0.35, dmg: 12, flank: 2.4, readOffset: 4.2 },
  /** dodges in the same direction within this window get read */
  read: { window: 5, count: 2 },
  /** Crescent Construct: fan of ground crescents per phase that carve through cover */
  crescent: { count: [1, 2, 3], spread: 0.42, telegraph: 0.55, speed: 22, dmg: 12, radius: 1.1, life: 1.8 },
  /** Dusk Rush (phase 2+): straight construct charge that breaks cover */
  rush: { telegraph: 0.5, dist: 14, time: 0.4, dmg: 10, width: 1.6 },
  /** Silent Dusk: break the three seals before the dark closes */
  dusk: { dur: 12, sealHp: 3, perSealDmg: 13, throwEvery: 2.4, firstDelay: 4, exhaust: 3 },
}
const T = KAZUKI_TUNING
const UP = new THREE.Vector3(0, 1, 0)
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const CRIMSON = '#d6455a'
const VIOLET = '#8a4cff'

function veilPuff(pos: THREE.Vector3, k = 1) {
  burst(_v.copy(pos).addScaledVector(UP, 1), { count: Math.round(16 * k), color: '#120a18', color2: VIOLET, speed: 3 * k, life: 0.55, size: 0.2, grav: -1 })
  vfx.shockwave(_w.copy(pos).addScaledVector(UP, 0.04), UP, 1.6 * k, CRIMSON, 0.3)
}

function ground(api: BossApi, x: number, z: number, fromY: number) {
  return api.arena.surfaceY(x, z, fromY)
}

function snare(seconds: number) {
  const p = G.player as Any
  if ((p.rootImmuneT || 0) > 0) return false
  p.snaredT = Math.max(p.snaredT || 0, seconds)
  p.rootImmuneT = seconds + 1
  return true
}

/** the direction (perpendicular to boss→player) the player keeps dodging, if read */
function readSide(b: BossEntity): number {
  const r = (b as Any).dodgeRead
  return r && G.time - r.t < T.read.window ? r.side : 0
}

// ---------------------------------------------------------------- moves
const umbralArms: BossMove = {
  id: 'arms',
  name: 'Umbral Arms',
  phases: [1, 2, 3],
  range: [0, 4.5],
  cooldown: 3.2,
  cost: 1.5,
  weight: 1.3,
  recovery: 0.7,
  start(api) {
    ;(api.boss as Any).arms = { on: 1, swing: 0, side: 1 }
    sfx('tkGrab', 0.45, 0.6)
  },
  update(api) {
    const b = api.boss as Any
    const m = b.m
    m.i = m.i ?? 0
    const t = b.moveT * api.phaseScale(1, 1.1, 1.2)
    const next = T.arms.times[m.i]
    if (next !== undefined) {
      const lead = next - t
      api.face(api.toPlayer, lead > 0.15 ? 9 : 2)
      b.glow = lead < 0.2 ? 1 : 0.35
      const last = m.i === T.arms.times.length - 1
      api.setPose(last ? 'slam' : m.i % 2 ? 'slashL' : 'slashR', Math.max(0, 1 - lead / 0.3))
      b.arms.side = m.i % 2 ? -1 : 1
      b.arms.swing = Math.max(0, 1 - lead / 0.3)
      // chase between swings: he never lets you breathe
      if (lead > 0.12 && api.dist > 2) b.vel.copy(api.toPlayer).multiplyScalar(T.arms.lunge)
      if (last && !m.tele && lead < T.arms.slamTele) {
        const at = b.pos.clone().addScaledVector(b.facing, 2.2)
        at.y = ground(api, at.x, at.z, b.pos.y + 2) + 0.03
        m.slamAt = at
        m.tele = api.telegraph('circle', at, { radius: T.arms.slamRadius, dur: lead, color: CRIMSON })
      }
      if (t >= next) {
        if (last) {
          const at = m.slamAt || b.pos
          vfx.shockwave(_v.copy(at).setY(at.y + 0.03), UP, T.arms.slamRadius * 1.2, CRIMSON, 0.45)
          burst(_v.copy(at).addScaledVector(UP, 0.5), { count: 22, color: '#120a18', color2: VIOLET, speed: 6, life: 0.6, size: 0.22, grav: 4 })
          cameraFx.shake(0.35)
          sfx('slam', 0.6, 0.9)
          _v.copy(api.player.pos).sub(at)
          if (Math.hypot(_v.x, _v.z) < T.arms.slamRadius && Math.abs(_v.y) < 2.4) api.hitPlayer(T.arms.dmg[2], at, 11)
          api.arena.breakAt?.(at, T.arms.slamRadius, 2)
        } else {
          api.strike(T.arms.range, T.arms.arc, T.arms.dmg[m.i], 6)
          api.arena.breakAt?.(_v.copy(b.pos).addScaledVector(b.facing, 2), 1.4, 1)
        }
        m.i++
      }
    }
    b.arms.on = 1
    return t >= T.arms.times[T.arms.times.length - 1] + 0.3
  },
  cancel(api) {
    ;(api.boss as Any).arms = null
  },
}

const shadowBind: BossMove = {
  id: 'bind',
  name: 'Shadow Bind',
  phases: [1, 2, 3],
  range: [3, 16],
  cooldown: 7,
  cost: 2,
  weight: 1,
  recovery: 0.6,
  score(api) {
    // likes to catch a player who stays at range or keeps flying around
    return api.dist > 6 || api.player.flying ? 1.6 : 0.8
  },
  start(api) {
    const b = api.boss
    const m = b.m
    m.stage = 'aim'
    m.dir = api.toPlayer.clone()
    m.len = Math.min(T.bind.length, api.dist + 3)
    m.from = b.pos.clone()
    m.tele = api.telegraph('line', b.pos.clone().setY(b.pos.y + 0.03), { dir: m.dir, length: m.len, width: T.bind.width, dur: T.bind.telegraph, color: VIOLET })
    sfx('tkThrow', 0.4, 0.8)
  },
  update(api) {
    const b = api.boss as Any
    const m = b.m
    if (m.stage === 'aim') {
      api.setPose('cast', Math.min(1, b.moveT / 0.3))
      b.glow = 0.6
      if (b.moveT >= T.bind.telegraph) {
        // chains race along the lane
        for (let i = 1; i <= 8; i++) burst(_v.copy(m.from).addScaledVector(m.dir, (m.len * i) / 8).addScaledVector(UP, 0.6), { count: 3, color: '#1a1026', color2: VIOLET, speed: 1.5, life: 0.5, size: 0.16, grav: 0 })
        sfx('tkGrab', 0.6, 1.2)
        const p = api.player.pos
        _v.copy(p).sub(m.from)
        const along = _v.dot(m.dir)
        const lateral = Math.abs(_v.x * -m.dir.z + _v.z * m.dir.x)
        const caught = along > 0 && along < m.len && lateral < T.bind.width / 2 + 0.45 && api.player.altitude < 2.5
        if (caught && api.hitPlayer(T.bind.dmg, b.pos, 0) && snare(T.bind.root)) {
          m.stage = 'pull'
          m.t0 = 0
          m.pullFrom = b.pos.clone()
          return false
        }
        return true
      }
      return false
    }
    // caught: dash in along the chain and follow up with a heavy strike
    m.t0 += api.dt
    const k = Math.min(1, m.t0 / T.bind.pullTime)
    _v.copy(api.player.pos).addScaledVector(api.toPlayer, -1.3)
    b.pos.lerpVectors(m.pullFrom, _v, k)
    b.flying = true
    api.face(api.toPlayer, 14)
    api.setPose(k < 1 ? 'dash' : 'slashR', 1)
    b.glow = 1
    if (k >= 1 && !m.hit) {
      m.hit = true
      b.flying = false
      api.strike(2.8, 140, T.bind.followDmg, 8)
      cameraFx.shake(0.3)
    }
    return m.hit && m.t0 > T.bind.pullTime + 0.25
  },
  cancel(api) {
    api.boss.flying = false
  },
}

const veilStep: BossMove = {
  id: 'veil',
  name: 'Veil Step',
  phases: [1, 2, 3],
  range: [0, 40],
  cooldown: 3.6,
  cost: 1,
  weight: 0.8,
  recovery: 0.5,
  mobility: true,
  score(api) {
    // a read on your dodges is his favourite punish
    if (readSide(api.boss)) return 6
    return api.dist > 9 ? 2 : 0.6
  },
  start(api) {
    const b = api.boss as Any
    const m = b.m
    m.stage = 'vanish'
    m.side = readSide(b)
    veilPuff(b.pos, 0.8)
    sfxVar('dodge', 0.6, 0.15)
  },
  update(api) {
    const b = api.boss as Any
    const m = b.m
    if (m.stage === 'vanish') {
      b.alpha = Math.max(0, 1 - b.moveT / T.veil.vanish)
      api.setPose('crouch', 1)
      if (b.moveT >= T.veil.vanish) {
        const p = api.player.pos
        const perp = _w.set(-api.toPlayer.z, 0, api.toPlayer.x)
        const to = new THREE.Vector3()
        if (m.side) {
          // where your next dodge in the same direction will land
          to.copy(p).addScaledVector(perp, m.side * T.veil.readOffset).addScaledVector(api.toPlayer, 1.2)
          if (!b.readTold) {
            b.readTold = true
            api.say('Same way again? I saw it coming.')
            useGame.getState().toast('Kazuki reads your dodges', 'Dodging the same way twice lets him cut you off. Vary your direction.', 'boss')
          }
          b.dodgeRead = null
        } else {
          // flank or behind
          const s = Math.random() < 0.5 ? -1 : 1
          to.copy(p).addScaledVector(perp, s * T.veil.flank).addScaledVector(api.toPlayer, T.veil.flank * 0.6)
        }
        to.y = ground(api, to.x, to.z, p.y + 2)
        api.teleport(to)
        b.alpha = 1
        veilPuff(b.pos, 0.7)
        m.aim = (m.side ? _v.copy(p).addScaledVector(perp, m.side * T.veil.readOffset) : _v.copy(p)).sub(b.pos).setY(0).normalize().clone()
        b.facing.copy(m.aim)
        m.tele = api.telegraph('line', b.pos.clone().setY(b.pos.y + 0.03), { dir: m.aim, length: 4, width: 2.6, dur: T.veil.strikeTele, color: CRIMSON })
        m.stage = 'strike'
        m.t0 = 0
      }
      return false
    }
    m.t0 += api.dt
    api.setPose('slashL', Math.min(1, m.t0 / T.veil.strikeTele))
    b.glow = 1
    if (m.t0 >= T.veil.strikeTele && !m.hit) {
      m.hit = true
      b.vel.copy(m.aim).multiplyScalar(8)
      api.strike(3.4, 120, T.veil.dmg, 7)
    }
    return m.hit && m.t0 > T.veil.strikeTele + 0.2
  },
  cancel(api) {
    api.boss.alpha = 1
  },
}

/** a flat crescent wave of construct shadow that carves through cover */
function throwCrescent(api: BossApi, from: THREE.Vector3, dir: THREE.Vector3, tele: number) {
  const start = from.clone()
  start.y = ground(api, start.x, start.z, from.y + 2) + 0.7
  api.telegraph('line', start.clone().setY(start.y - 0.67), { dir: dir.clone(), length: T.crescent.speed * T.crescent.life * 0.55, width: T.crescent.radius * 2, dur: tele, color: CRIMSON })
  api.shoot(start, dir.clone().multiplyScalar(T.crescent.speed), {
    radius: T.crescent.radius,
    dmg: T.crescent.dmg,
    life: T.crescent.life,
    color: CRIMSON,
    delay: tele,
    kind: 'crescent',
    pierce: true,
    onStep: (a, s) => {
      a.arena.breakAt?.(s.pos, s.radius, 2)
    },
  })
}

const crescentConstruct: BossMove = {
  id: 'crescent',
  name: 'Crescent Construct',
  phases: [1, 2, 3],
  range: [5, 30],
  cooldown: 5,
  cost: 2,
  weight: 1.1,
  recovery: 0.6,
  score(api) {
    // chains into this when you back off after his melee
    const last = api.boss.history[api.boss.history.length - 1]
    return last === 'arms' || last === 'veil' ? 1.8 : 1
  },
  start(api) {
    const b = api.boss
    const n = T.crescent.count[b.phase - 1]
    const base = Math.atan2(api.toPlayer.x, api.toPlayer.z)
    for (let i = 0; i < n; i++) {
      const a = base + (i - (n - 1) / 2) * T.crescent.spread
      throwCrescent(api, b.pos, new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), T.crescent.telegraph + i * 0.12)
    }
    ;(b as Any).arms = { on: 1, swing: 0, side: 1 }
    sfx('ignite', 0.5, 0.7)
  },
  update(api) {
    const b = api.boss as Any
    api.face(api.toPlayer, 6)
    b.glow = b.moveT < T.crescent.telegraph ? 0.8 : 0
    api.setPose(b.moveT < T.crescent.telegraph ? 'cast' : 'slashR', Math.min(1, b.moveT / T.crescent.telegraph))
    if (b.arms) b.arms.swing = Math.min(1, b.moveT / T.crescent.telegraph)
    if (b.moveT >= T.crescent.telegraph && !b.m.cue) {
      b.m.cue = true
      sfxVar('swingHeavy', 0.6, 0.1)
    }
    return b.moveT > T.crescent.telegraph + 0.35
  },
  cancel(api) {
    ;(api.boss as Any).arms = null
  },
}

const duskRush: BossMove = {
  id: 'rush',
  name: 'Dusk Rush',
  phases: [2, 3],
  range: [6, 22],
  cooldown: 6,
  cost: 1.5,
  weight: 1,
  recovery: 0.8,
  mobility: true,
  start(api) {
    const b = api.boss
    const m = b.m
    m.dir = api.toPlayer.clone()
    m.from = b.pos.clone()
    m.to = b.pos.clone().addScaledVector(m.dir, Math.min(T.rush.dist, api.dist + 3))
    api.arena.clamp(m.to, 0.8)
    m.tele = api.telegraph('line', b.pos.clone().setY(b.pos.y + 0.03), { dir: m.dir, length: m.from.distanceTo(m.to), width: T.rush.width, dur: T.rush.telegraph, color: CRIMSON })
  },
  update(api) {
    const b = api.boss as Any
    const m = b.m
    if (b.moveT < T.rush.telegraph) {
      api.setPose('crouch', b.moveT / T.rush.telegraph)
      b.glow = 0.7
      return false
    }
    const k = Math.min(1, (b.moveT - T.rush.telegraph) / T.rush.time)
    b.flying = true
    b.pos.lerpVectors(m.from, m.to, k)
    b.pos.y = ground(api, b.pos.x, b.pos.z, m.from.y + 2)
    api.setPose('dash', 1)
    b.glow = 1
    api.arena.breakAt?.(b.pos, 1.2, 2)
    if (Math.random() < 0.6) burst(_v.copy(b.pos).addScaledVector(UP, 0.8), { count: 2, color: '#120a18', color2: VIOLET, speed: 1, life: 0.4, size: 0.18, grav: 0 })
    if (!m.hit) {
      _v.copy(api.player.pos).sub(b.pos)
      if (Math.hypot(_v.x, _v.z) < T.rush.width && Math.abs(_v.y) < 2) {
        m.hit = true
        api.hitPlayer(T.rush.dmg, b.pos, 10)
      }
    }
    if (k >= 1) b.flying = false
    return k >= 1
  },
  cancel(api) {
    api.boss.flying = false
  },
}

// ---------------------------------------------------------------- Silent Dusk
interface Seal {
  pos: THREE.Vector3
  hp: number
  alive: boolean
  flash: number
}

function sealsOf(b: BossEntity): Seal[] {
  return ((b as Any).seals || []) as Seal[]
}

function releaseSeals(b: BossEntity) {
  const x = b as Any
  for (const u of x.sealUnreg || []) u()
  x.sealUnreg = []
  x.seals = []
}

const silentDusk: BossMove = {
  id: 'dusk',
  name: 'Silent Dusk',
  phases: [3],
  range: [0, 80],
  cooldown: 30,
  cost: 0,
  weight: 1,
  recovery: 0.5,
  mobility: true,
  ultimate: true,
  score(api) {
    return (api.boss as Any).ultArmed ? 12 : 0
  },
  start(api) {
    const b = api.boss as Any
    b.ultArmed = false
    b.invulnT = 1.5
    b.m.stage = 'raise'
    b.m.t0 = 0
    b.m.throwT = 1.4
    veilPuff(b.pos, 2)
    sfx('roar', 0.8, 0.8)
    cameraFx.impact(0.7)
    // three seals rise in the shadow pockets
    releaseSeals(b)
    const L = api.arena as Any
    const pockets: [number, number, number][] = L.pockets || []
    const c = api.arena.center
    b.seals = pockets.map((p) => ({ pos: new THREE.Vector3(c.x + p[0], api.arena.groundY + p[1], c.z + p[2]), hp: T.dusk.sealHp, alive: true, flash: 0 }))
    b.sealUnreg = []
    ;(b.seals as Seal[]).forEach((s, i) => {
      const center = (out: THREE.Vector3) => out.copy(s.pos).addScaledVector(UP, 1.4)
      const alive = () => s.alive && !b.defeated
      b.sealUnreg.push(
        registerHittable({
          id: 'seal-' + i,
          kind: 'enemy',
          radius: 0.9,
          center,
          alive,
          takeDamage: () => {
            if (!s.alive) return -1
            s.hp -= 1
            s.flash = 0.15
            sfxVar('hitWeak', 0.6, 0.2)
            if (s.hp <= 0) {
              s.alive = false
              burst(_v.copy(s.pos).addScaledVector(UP, 1.4), { count: 30, color: '#ffffff', color2: CRIMSON, speed: 6, life: 0.8, size: 0.2, grav: 2 })
              vfx.shockwave(_v.copy(s.pos).addScaledVector(UP, 0.05), UP, 4, '#ffd0d6', 0.5)
              sfx('shieldBreak', 0.6, 1.5)
              const left = sealsOf(b).filter((x) => x.alive).length
              useGame.getState().toast(left ? 'Seal broken — ' + left + ' left' : 'The dusk breaks!', undefined, 'boss')
            }
            return 1
          },
        }),
        registerLockTarget({ id: 'seal-' + i, name: 'Dusk Seal', radius: 0.9, point: center, alive }),
      )
    })
    if (!b.ultTold) {
      b.ultTold = true
      useGame.getState().toast('Silent Dusk!', 'Break the three glowing seals in the shadow pockets before the dark closes in.', 'boss')
    }
  },
  update(api, dt) {
    const b = api.boss as Any
    const m = b.m
    m.t0 += dt
    for (const s of sealsOf(b)) s.flash = Math.max(0, s.flash - dt)
    const seals = sealsOf(b)
    const left = seals.filter((s) => s.alive).length
    if (m.stage === 'raise') {
      api.setPose('phase', m.t0)
      api.arena.setMood('eclipse', Math.min(1, m.t0 / 1.2))
      if (m.t0 > 1.2) {
        m.stage = 'domain'
        m.t0 = 0
        b.hidden = true
      }
      return false
    }
    if (m.stage === 'domain') {
      b.invulnT = Math.max(b.invulnT, 0.1)
      // the dark lifts a little with every seal broken
      api.arena.setMood('eclipse', 0.35 + 0.65 * (left / Math.max(1, seals.length)))
      m.throwT -= dt
      if (m.throwT <= 0 && left > 0) {
        // step out of the dark at the edge of your vision, throw, vanish again
        m.throwT = T.dusk.throwEvery
        const p = api.player.pos
        const a = Math.random() * Math.PI * 2
        const from = new THREE.Vector3(p.x + Math.cos(a) * 13, 0, p.z + Math.sin(a) * 13)
        api.arena.clamp(from, 1)
        from.y = ground(api, from.x, from.z, api.arena.groundY + 20)
        api.teleport(from)
        b.hidden = false
        b.alpha = 1
        veilPuff(b.pos, 0.6)
        _v.copy(p).sub(b.pos).setY(0).normalize()
        b.facing.copy(_v)
        throwCrescent(api, b.pos, _v.clone(), T.crescent.telegraph)
        m.showT = 0.7
      }
      if (m.showT > 0) {
        m.showT -= dt
        api.setPose('slashR', 1 - m.showT / 0.7)
        if (m.showT <= 0) {
          b.hidden = true
          veilPuff(b.pos, 0.5)
        }
      }
      if (left === 0 || m.t0 >= T.dusk.dur) {
        b.hidden = false
        b.alpha = 1
        // the dusk falls on whatever seals still stand
        const p = api.player.pos
        const c = api.arena.center
        _v.set(c.x + (p.x - c.x) * 0.5, api.arena.groundY, c.z + (p.z - c.z) * 0.5)
        _v.y = ground(api, _v.x, _v.z, api.arena.groundY + 20)
        api.teleport(_v)
        if (left > 0) {
          cameraFx.impact(1)
          cameraFx.shake(0.8)
          sfx('shieldBreak', 0.8, 0.7)
          vfx.shockwave(new THREE.Vector3(c.x, api.arena.groundY + 0.05, c.z), UP, api.arena.radius, CRIMSON, 0.9)
          api.hitPlayer(T.dusk.perSealDmg * left, b.pos, 12)
          m.stage = 'end'
        } else {
          // you broke his domain: he is left open
          b.body.posture = b.body.maxPosture
          b.body.postureCd = 2
          cameraFx.impact(0.8)
          sfx('levelup', 0.5, 0.7)
          api.say('…You broke the dusk itself.')
          m.stage = 'exhausted'
        }
        m.t0 = 0
        releaseSeals(b)
      }
      return false
    }
    if (m.stage === 'exhausted') {
      api.arena.setMood('eclipse', Math.max(0, 1 - m.t0 / 1))
      api.setPose('stagger', m.t0)
      b.glow = 0
      return m.t0 > T.dusk.exhaust
    }
    api.arena.setMood('eclipse', Math.max(0, 1 - m.t0 / 1.2))
    api.setPose('stance')
    return m.t0 > 1
  },
  cancel(api) {
    const b = api.boss as Any
    b.hidden = false
    b.alpha = 1
    releaseSeals(b)
    api.arena.setMood('eclipse', 0)
  },
}

export const KAZUKI_BOSS: BossConfig = {
  id: 'kazuki',
  name: 'Kazuki Araya',
  title: 'The Umbral Veil',
  tagline: 'He never stops coming. Don’t dodge the same way twice.',
  maxHp: T.maxHp,
  maxPosture: T.maxPosture,
  phases: [
    { at: 1, tokenRegen: 1.5, speed: 1.1, think: [0.5, 0.9] },
    { at: 0.66, tokenRegen: 1.9, speed: 1.2, think: [0.4, 0.75], line: 'Stop running. Fight me properly.', mood: 'dusk' },
    { at: 0.33, tokenRegen: 2.3, speed: 1.3, think: [0.3, 0.6], line: 'Then let the dusk swallow you.', mood: 'eclipse-ready' },
  ],
  move: { walk: 7.2, strafe: 5, turn: 10, gravity: 30 },
  tokens: { max: 6, start: 4 },
  // aggressive: he keeps close
  spacing: [2.5, 4.5],
  moves: [umbralArms, shadowBind, veilStep, crescentConstruct, duskRush, silentDusk],
  defeatLine: '…Fine. You earned these arms. Don’t waste them.',
  observe(api, dt) {
    const b = api.boss as Any
    // read repeated dodges in the same direction (relative to him)
    const p = G.player as Any
    const dodging = p.action === 'dodge'
    if (dodging && !b.wasDodging && p.dodgeDir) {
      const perp = _w.set(-api.toPlayer.z, 0, api.toPlayer.x)
      const lat = p.dodgeDir.x * perp.x + p.dodgeDir.z * perp.z
      const side = lat > 0.35 ? 1 : lat < -0.35 ? -1 : 0
      b.dodgeLog = (b.dodgeLog || []).filter((d: Any) => G.time - d.t < T.read.window)
      b.dodgeLog.push({ t: G.time, side })
      const recent = b.dodgeLog.slice(-T.read.count)
      if (side && recent.length >= T.read.count && recent.every((d: Any) => d.side === side)) b.dodgeRead = { side, t: G.time }
    }
    b.wasDodging = dodging
    // construct arms fade out between attacks
    if (b.arms && (!b.move || (b.move.id !== 'arms' && b.move.id !== 'crescent'))) {
      b.arms.on -= dt * 3
      if (b.arms.on <= 0) b.arms = null
    }
    if (b.phase === 3 && !b.ultArmed && (b.cooldowns.dusk || 0) <= 0 && b.move?.id !== 'dusk') {
      b.ultTimer = (b.ultTimer ?? T.dusk.firstDelay) - dt
      if (b.ultTimer <= 0) {
        b.ultArmed = true
        b.ultTimer = 0
      }
    }
    if (b.defeated && b.seals?.length) releaseSeals(b)
  },
  onPhase(api, n) {
    api.arena.setMood(n === 2 ? 'dusk' : 'eclipse-ready', 1)
  },
  dispose(b) {
    releaseSeals(b)
  },
}

/** appearance applied to the shared rig for Kazuki (REF-04 palette); placeholder for his own model */
export const KAZUKI_LOOK = {
  name: 'Kazuki Araya',
  body: { build: 'standard', height: 1 },
  face: { skin: '#e8d3c2', brows: 'angled', mark: 'none' },
  hair: { style: 'swept', base: '#d4d6de', highlight: '#8e95a8' },
  eyes: { shape: 'narrow', iris: '#9a3a2e', highlight: 'single', glow: false },
  outfit: { style: 'tactical', coat: '#121218', overlay: '#121218', trim: '#a93c4a', pants: '#16161c', boots: '#0e0e12', gloves: '#1a1a20' },
  accessories: { earCuff: false, mask: false, ornament: false, foxEars: false, tail: false, charm: true, back: 'none' },
  aura: { color: '#d6455a', fx: 'embers' },
}
