import { space } from '../space'
import * as THREE from 'three'
import { G, uid } from '../world'
import { input } from '../input'
import { useGame } from '../store'
import { GRAVITY, R, projectTangent, clamp } from '../math'
import { heightAt } from '../terrain'
import { sfx, sfxVar, hum } from '../audio'
import { burst, emit } from '../fx'
import { damageEnemy, damagePlayer } from '../combat'
import { actions } from '../input/actions'

const _v = new THREE.Vector3()
const _v2 = new THREE.Vector3()
const _d = new THREE.Vector3()

export const FIRE_COST = 14

export function tkReach() {
  return useGame.getState().upgrades.tk >= 2 ? 13 : 9
}

function pointRayDist(pt, o, d) {
  _v.copy(pt).sub(o)
  const t = _v.dot(d)
  if (t < 0) return 1e9
  return _v.addScaledVector(d, -t).length()
}

/** pick the telekinesis target most centred in front of the camera */
export function findTkTarget() {
  const p = G.player
  const reach = tkReach() + 2
  const fwd = _d.copy(G.cam.viewF)
  projectTangent(fwd, p.up).normalize()
  let best = null
  let bs = 1e9
  const test = (pos, obj, extra = 0) => {
    _v.copy(pos).sub(p.pos)
    const dist = _v.length()
    if (dist > reach + extra) return
    projectTangent(_v, p.up)
    const l = _v.length()
    const ang = l < 0.01 ? 0 : Math.acos(Math.max(-1, Math.min(1, _v.dot(fwd) / l)))
    if (ang > 0.75 && dist > 2.2) return
    const score = ang * 2 + dist * 0.06
    if (score < bs) {
      bs = score
      best = obj
    }
  }
  for (const o of G.tk) {
    if (!o.body || o.consumed) continue
    const t = o.body.translation()
    test(_v2.set(t.x, t.y, t.z), o)
  }
  for (const s of G.tkSwitches) {
    if (s.enabled && !s.enabled()) continue
    test(s.pos, s, 4)
  }
  return best
}
void pointRayDist
function handPos(out) {
  const p = G.player
  _d.crossVectors(p.up, p.facing).normalize()
  return out.copy(p.pos).addScaledVector(p.up, 0.35).addScaledVector(p.facing, 0.55).addScaledVector(_d, 0.3)
}

export function castFire() {
  const p = G.player
  const st = useGame.getState()
  const rank = st.upgrades.fire
  const cost = rank >= 3 ? FIRE_COST * 0.65 : FIRE_COST
  if (p.cooldowns.fire > 0) return
  if (p.energy < cost) {
    if (!G._noEnergyT || G.time - G._noEnergyT > 1.5) {
      G._noEnergyT = G.time
      sfx('uiBack', 0.5)
      st.toast('Not enough energy', 'Energy recovers when you stop casting.', 'locked')
    }
    return
  }
  p.energy -= cost
  p.energyDelay = 0.8
  p.cooldowns.fire = 0.42
  p.castT = 0.32
  p.facing.copy(G.aim.dir)
  const start = handPos(new THREE.Vector3())
  const dir = G.aim.dir.clone()
  const tgt = G.aim.target
  let alt = start.length() - R - heightAt(_v.copy(start).normalize())
  if (tgt && tgt.kind === 'target') alt = tgt.pos.length() - R - heightAt(_v.copy(tgt.pos).normalize())
  if (tgt && tgt.kind === 'enemy') alt = 0.8
  if (tgt && tgt.kind === 'boss') alt = 2.2
  G.projectiles.push({
    homing: tgt ? tgt.pos : null,
    id: uid(),
    kind: 'fire',
    owner: 'player',
    pos: start,
    prev: start.clone(),
    vel: dir.multiplyScalar(22),
    alt,
    dmg: rank >= 2 ? 22 : 17,
    blast: rank >= 2 ? 2.5 : 0,
    life: 1.1,
    radius: 0.35,
  })
  sfxVar('fireCast', 0.6)
  burst(start, { count: 8, color: '#ffcf6b', color2: '#ff6a2a', speed: 3, life: 0.3, size: 0.16 })
}

function grab(o) {
  const p = G.player
  p.holding = o
  o.held = true
  o.thrown = 0
  o.holdH = o.kind === 'block' ? 1.9 : 1.7
  G.aim.holdH = o.holdH
  const t0 = o.body.translation()
  G.aim.holdDist = clamp(Math.hypot(t0.x - p.pos.x, t0.y - p.pos.y, t0.z - p.pos.z), 2.2, tkReach())
  sfx('tkGrab', 0.6)
  hum(true)
  const t = o.body.translation()
  burst(_v.set(t.x, t.y, t.z), { count: 16, color: '#8ff0ff', speed: 3, life: 0.5, size: 0.14, grav: -1 })
}

export function releaseTk(throwIt = false) {
  const p = G.player
  const o = p.holding
  if (!o) return
  o.held = false
  p.holding = null
  hum(false)
  if (throwIt && o.body) {
    const st = useGame.getState()
    const sp = st.upgrades.tk >= 2 ? 27 : 23
    const dir = G.aim.dir
    o.body.setLinvel({ x: dir.x * sp + p.up.x * 1.5, y: dir.y * sp + p.up.y * 1.5, z: dir.z * sp + p.up.z * 1.5 }, true)
    o.body.setAngvel({ x: Math.random() * 4, y: Math.random() * 4, z: Math.random() * 4 }, true)
    o.thrown = 1.4
    o.hitSet = new Set()
    p.energy = Math.max(0, p.energy - 8)
    p.energyDelay = 0.8
    p.castT = 0.3
    p.facing.copy(dir)
    sfx('tkThrow', 0.7)
  } else if (o.body) {
    const v = o.body.linvel()
    o.body.setLinvel({ x: v.x * 0.4, y: v.y * 0.4, z: v.z * 0.4 }, true)
  }
}

export function updatePowers(dt) {
  // world powers rely on the globe (terrain-following fire, TK props): off inside arenas until the Phase 07 loadout
  if (space.mode === 'arena') return
  const p = G.player
  const st = useGame.getState()
  const eq = st.equipped
  const rmbDown = input.mouse.down[2] || actions.pressed('usePower')
  const rmbHeld = input.mouse.buttons[2] || actions.held('usePower')

  // telekinesis target highlight
  G.aim.tkTarget = eq === 'telekinesis' && !p.holding ? findTkTarget() : null

  if (eq === 'fire') {
    if (p.holding) releaseTk(false)
    if (rmbHeld && p.action !== 'dodge' && p.hurtT <= 0) castFire()
  } else if (eq === 'telekinesis') {
    if (rmbDown && !p.holding) {
      const t = G.aim.tkTarget
      if (t && t.onActivate) {
        if (p.energy >= 10 && p.cooldowns.telekinesis <= 0) {
          p.energy -= 10
          p.energyDelay = 0.8
          p.cooldowns.telekinesis = 0.6
          p.castT = 0.4
          p.facing.copy(G.aim.dir)
          t.onActivate()
          sfx('tkGrab', 0.6, 1.3)
          G.tkPulse = { pos: t.pos.clone(), t: 0 }
          burst(t.pos, { count: 20, color: '#8ff0ff', speed: 3, life: 0.6, size: 0.14, grav: -1 })
        }
      } else if (t && t.body) {
        if (p.energy >= 6) grab(t)
        else st.toast('Not enough energy', '', 'locked')
      } else {
        sfx('uiBack', 0.35)
      }
    }
    if (p.holding) {
      const o = p.holding
      const drain = st.upgrades.tk >= 3 ? 5.5 : 10
      p.energy -= drain * dt
      p.energyDelay = 0.6
      if (input.mouse.wheel) G.aim.holdDist = clamp((G.aim.holdDist || 3.6) - input.mouse.wheel * 0.006, 2, tkReach())
      if (actions.held('holdRaise')) G.aim.holdH = clamp((G.aim.holdH || 1.8) + dt * 2, 0.8, 4.2)
      if (actions.held('holdLower')) G.aim.holdH = clamp((G.aim.holdH || 1.8) - dt * 2, 0.8, 4.2)
      if (input.mouse.down[0] || actions.pressed('attack')) releaseTk(true)
      else if (!rmbHeld || p.energy <= 0 || p.dead) {
        if (p.energy <= 0) st.toast('Your grip falters', 'Out of energy.', 'locked')
        releaseTk(false)
      }
    }
  } else if (p.holding) releaseTk(false)

  if (rmbDown && (eq === 'frost' || eq === 'blink')) st.equip(eq)
  if (rmbDown && !eq) st.toast('No power awakened yet', 'Seek the glowing shrine.', 'locked')
}

/** physics for all telekinesis objects: radial gravity, holding, thrown impacts */
export function updateTkObjects(dt) {
  const p = G.player
  for (const o of G.tk) {
    const b = o.body
    if (!b) continue
    if (o.consumed) {
      o.consumedT -= dt
      if (o.consumedT <= 0) o.respawn()
      continue
    }
    if (!o.mass) o.mass = b.mass() || 1
    const t = b.translation()
    _v.set(t.x, t.y, t.z)
    const up = _d.copy(_v).normalize()
    const r = _v.length()
    // lost? respawn at home
    if (r < R - 6 || r > R + 60 || (o.homeLeash && _v.distanceTo(o.home) > o.homeLeash)) {
      o.respawn()
      continue
    }
    if (o.held && p.holding === o) {
      const reach = tkReach()
      // target: in front of the player along the aim, at the chosen distance
      const hd = Math.min(reach, G.aim.holdDist || 3.6)
      const tgt = _v2.copy(p.pos).addScaledVector(G.aim.dir, hd)
      const td = tgt.clone().normalize()
      const gh = heightAt(td)
      const hh = G.aim.holdH || 1.8
      tgt.copy(td).multiplyScalar(Math.max(R + gh, p.pos.length() - 0.8) + hh)
      const delta = tgt.sub(_v)
      const sp = Math.min(16, delta.length() * 9)
      delta.setLength(sp)
      b.setLinvel({ x: delta.x, y: delta.y, z: delta.z }, true)
      const av = b.angvel()
      b.setAngvel({ x: av.x * 0.9, y: av.y * 0.9, z: av.z * 0.9 }, true)
      if (_v.distanceTo(p.pos) > reach + 5) releaseTk(false)
      if (Math.random() < dt * 25) emit(_v, _v2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.5), '#8ff0ff', 0.5, 0.12)
      continue
    }
    // radial gravity
    const m = o.mass
    b.applyImpulse({ x: -up.x * GRAVITY * m * dt, y: -up.y * GRAVITY * m * dt, z: -up.z * GRAVITY * m * dt }, true)

    if (o.thrown > 0) {
      o.thrown -= dt
      const lv = b.linvel()
      const speed = Math.hypot(lv.x, lv.y, lv.z)
      if (Math.random() < dt * 30) emit(_v, _v2.set(0, 0, 0), '#8ff0ff', 0.35, 0.18)
      if (speed > 5) {
        const st = useGame.getState()
        const dmg = (o.kind === 'boulder' ? 30 : 26) * (st.upgrades.tk >= 2 ? 1.6 : 1)
        for (const e of G.enemies) {
          if (e.dead || o.hitSet.has(e.id)) continue
          if (e.pos.distanceTo(_v) < e.radius + o.radius + 0.5) {
            o.hitSet.add(e.id)
            damageEnemy(e, dmg, 'tk', _v, 9)
            b.setLinvel({ x: lv.x * 0.4, y: lv.y * 0.4, z: lv.z * 0.4 }, true)
            G.hitstop = 0.06
            sfx('hit', 0.7, 0.8)
          }
        }
        if (G.boss && G.boss.tkHit && !o.hitSet.has('boss')) {
          if (G.boss.tkHit(o, _v)) o.hitSet.add('boss')
        }
      } else if (o.thrown < 1.0) o.thrown = 0
    }
  }
}

/** projectile simulation (player fire bolts, enemy spores) */
export function updateProjectiles(dt) {
  const { world, rapier, body: playerBody } = G.phys
  const p = G.player
  for (let i = G.projectiles.length - 1; i >= 0; i--) {
    const pr = G.projectiles[i]
    pr.life -= dt
    let dead = pr.life <= 0
    pr.prev.copy(pr.pos)
    pr.pos.addScaledVector(pr.vel, dt)
    const up = _d.copy(pr.pos).normalize()
    const gh = heightAt(up)
    pr.pos.copy(up).multiplyScalar(R + gh + pr.alt)
    const speed = pr.vel.length()
    if (pr.homing) {
      _v.copy(pr.homing).sub(pr.pos)
      projectTangent(_v, up)
      if (_v.lengthSq() > 0.01) pr.vel.lerp(_v.setLength(speed), 1 - Math.exp(-5 * dt))
    }
    projectTangent(pr.vel, up).setLength(speed)
    // trail
    if (pr.kind === 'fire') {
      emit(pr.pos, _v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.2), Math.random() < 0.5 ? '#ffd27a' : '#ff6a2a', 0.35, 0.2, 'glow', -2)
    } else if (Math.random() < 0.6) emit(pr.pos, _v.set(0, 0, 0), '#b7ff6a', 0.4, 0.14, 'glow', 0)

    if (!dead && pr.owner === 'player') {
      // enemies
      for (const e of G.enemies) {
        if (e.dead) continue
        _v.copy(e.pos).addScaledVector(up, 0.6)
        if (_v.distanceTo(pr.pos) < e.radius + pr.radius + 0.25) {
          damageEnemy(e, pr.dmg, 'fire', pr.prev, 3)
          dead = true
          break
        }
      }
      if (!dead) {
        for (const t of G.fireTargets) {
          if (!t.alive()) continue
          if (t.pos.distanceTo(pr.pos) < t.radius + pr.radius) {
            t.onFire(pr)
            dead = true
            break
          }
        }
      }
      if (!dead && G.boss && G.boss.fireHit && G.boss.fireHit(pr)) dead = true
    } else if (!dead && pr.owner === 'enemy') {
      _v.copy(p.pos).addScaledVector(p.up, 0.1)
      if (!p.dead && _v.distanceTo(pr.pos) < 0.75 + pr.radius) {
        if (p.iframes <= 0) {
          damagePlayer(pr.dmg, pr.prev, 5)
          dead = true
        }
      }
    }
    // world collision
    if (!dead && world && rapier) {
      const seg = _v.copy(pr.pos).sub(pr.prev)
      const len = seg.length()
      if (len > 1e-4) {
        seg.multiplyScalar(1 / len)
        const ray = new rapier.Ray(pr.prev, seg)
        const hit = world.castRay(ray, len, true, rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, playerBody || undefined)
        if (hit) dead = true
      }
    }
    if (dead) {
      if (pr.kind === 'fire') {
        burst(pr.pos, { count: pr.blast ? 26 : 14, color: '#ffd27a', color2: '#ff5a1f', speed: pr.blast ? 7 : 4.5, life: 0.5, size: 0.2 })
        sfxVar('explode', pr.blast ? 0.55 : 0.35)
        if (pr.blast) {
          for (const e of G.enemies) {
            if (e.dead) continue
            if (e.pos.distanceTo(pr.pos) < pr.blast + e.radius) damageEnemy(e, pr.dmg * 0.6, 'fire', pr.pos, 5)
          }
        }
      } else {
        burst(pr.pos, { count: 10, color: '#c6ff7a', color2: '#6a8f2a', speed: 3, life: 0.4, size: 0.16 })
      }
      G.projectiles.splice(i, 1)
    }
  }
}

/** health / energy motes */
export function updatePickups(dt) {
  const p = G.player
  for (let i = G.pickups.length - 1; i >= 0; i--) {
    const k = G.pickups[i]
    k.t += dt
    const d = k.pos.distanceTo(p.pos)
    if (d < 3.5 && k.t > 0.4 && !p.dead) {
      _v.copy(p.pos).sub(k.pos).normalize().multiplyScalar(10 * dt * (4 - d))
      k.pos.add(_v)
    }
    if (d < 0.9 && k.t > 0.4 && !p.dead) {
      if (k.kind === 'heal') {
        p.hp = Math.min(p.maxHp, p.hp + 20)
        sfx('heal', 0.5)
        burst(p.pos, { count: 12, color: '#8dff9a', speed: 2.5, life: 0.6, size: 0.14, grav: -3 })
      } else {
        p.energy = Math.min(p.maxEnergy, p.energy + 35)
        sfx('pickup', 0.4, 1.3)
        burst(p.pos, { count: 12, color: '#8ff0ff', speed: 2.5, life: 0.6, size: 0.14, grav: -3 })
      }
      G.pickups.splice(i, 1)
      continue
    }
    if (k.t > 40) G.pickups.splice(i, 1)
  }
}
