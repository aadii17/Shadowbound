import * as THREE from 'three'
import { G, uid } from '../world'
import { ENEMY_DEFS } from '../data'
import { CAMPS, SITES } from '../layout'
import { R, dirFromLatLon, projectTangent, clamp } from '../math'
import { heightAt } from '../terrain'
import { damagePlayer, damageEnemy } from '../combat'
import { burst } from '../fx'
import { buildingPush } from '../city'
import { sfxVar } from '../audio'
import { enemyHittable, updateBody } from '../combat/targets'

const _v = new THREE.Vector3()
const _t = new THREE.Vector3()
const _up = new THREE.Vector3()
const siteList = Object.values(SITES)

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

export function makeEnemy(type, pos, opts = {}) {
  const def = ENEMY_DEFS[type]
  const up = pos.clone().normalize()
  const p = up.clone().multiplyScalar(R + heightAt(up))
  const fwd = projectTangent(new THREE.Vector3(0.3, 1, 0.2), up).normalize()
  return {
    id: uid(),
    type,
    def,
    pos: p,
    home: p.clone(),
    facing: fwd,
    vel: new THREE.Vector3(),
    knock: new THREE.Vector3(),
    hp: def.hp,
    maxHp: def.hp,
    radius: def.radius,
    state: 'idle',
    t: Math.random() * 2,
    wander: null,
    attackCd: 1 + Math.random(),
    flash: 0,
    hitT: 0,
    burnT: 0,
    burnTick: 0,
    dead: false,
    deathT: 0,
    spawnT: opts.spawnT ?? 1,
    arena: !!opts.arena,
    aggro: false,
    anim: Math.random() * 10,
    lunge: new THREE.Vector3(),
    attackHit: false,
    lastHurt: 0,
  }
}

export function spawnCamps() {
  G.enemies.length = 0
  const r = rng(4242)
  for (const c of CAMPS) {
    const center = dirFromLatLon(c.lat, c.lon)
    const north = projectTangent(new THREE.Vector3(0, 1, 0), center).normalize()
    const east = new THREE.Vector3().crossVectors(north, center).normalize()
    const list = [...Array(c.t).fill('thornling'), ...Array(c.s).fill('spitter')]
    list.forEach((type, i) => {
      const a = (i / list.length) * Math.PI * 2 + r() * 0.8
      const rad = type === 'spitter' ? 3.5 + r() * 2 : 1.5 + r() * 2.5
      const d = center.clone().addScaledVector(north, (Math.cos(a) * rad) / R).addScaledVector(east, (Math.sin(a) * rad) / R).normalize()
      const e = makeEnemy(type, d.multiplyScalar(R))
      e.camp = c.id
      G.enemies.push(e)
    })
  }
}

function keepOutOfSites(e) {
  const d = _up.copy(e.pos).normalize()
  for (const s of siteList) {
    if (e.arena && s.key === 'arena') {
      // confine to arena floor
      const l = s.frame.toLocal(e.pos, _t)
      const rr = Math.hypot(l.x, l.z)
      if (rr > 10.5) {
        l.x *= 10.5 / rr
        l.z *= 10.5 / rr
        s.frame.toWorld(l.x, 0, l.z, e.pos)
      }
      continue
    }
    const ang = Math.acos(clamp(d.dot(s.dir), -1, 1)) * R
    const lim = s.r + 1.5
    if (ang < lim) {
      // push outward along the tangent
      _t.copy(d).sub(s.dir)
      projectTangent(_t, d).normalize()
      e.pos.addScaledVector(_t, (lim - ang) * 0.5 + 0.01)
    }
  }
}

function reproject(e) {
  _up.copy(e.pos).normalize()
  e.pos.copy(_up).multiplyScalar(R + heightAt(_up))
}

export function updateEnemies(dt) {
  const p = G.player
  const list = G.enemies
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i]
    e.anim += dt
    e.flash = Math.max(0, e.flash - dt)
    if (e.dead) {
      e.deathT += dt
      if (e.arena && e.deathT > 1.6) list.splice(i, 1)
      else if (!e.arena && e.deathT > 75 && e.home.distanceTo(p.pos) > 32) {
        Object.assign(e, { dead: false, hp: e.maxHp, state: 'idle', spawnT: 0, aggro: false, burnT: 0, air: 0 })
        if (e.cb) Object.assign(e.cb, { air: 0, vUp: 0, juggle: 0, staggerT: 0, downT: 0, brokenT: 0, posture: 0 })
        e.pos.copy(e.home)
      }
      continue
    }
    if (e.spawnT < 1) {
      e.spawnT += dt * 0.9
      continue
    }
    const up = _up.copy(e.pos).normalize()
    e.hitT = Math.max(0, e.hitT - dt)
    // combat body: launch / juggle / stagger / knockdown / posture break (combat/targets.ts)
    const cb = enemyHittable(e).body
    const disabled = updateBody(cb, dt, e.pos)
    e.air = cb.air
    if (disabled) {
      e.hitT = Math.max(e.hitT, 0.05)
      if (e.state === 'windup' || e.state === 'lunge') e.state = 'recover'
    }
    e.attackCd = Math.max(0, e.attackCd - dt)
    // burning
    if (e.burnT > 0) {
      e.burnT -= dt
      e.burnTick -= dt
      if (Math.random() < dt * 20) burst(_v.copy(e.pos).addScaledVector(up, 0.6), { count: 1, color: '#ffb347', color2: '#ff4a1a', speed: 1.5, life: 0.5, size: 0.18, grav: -3 })
      if (e.burnTick <= 0) {
        e.burnTick = 0.5
        damageEnemy(e, 3, 'burn', null, 0)
        if (e.dead) continue
      }
    }

    const toP = _v.copy(p.pos).sub(e.pos)
    projectTangent(toP, up)
    const dist = toP.length()
    const dirP = dist > 0.01 ? toP.clone().multiplyScalar(1 / dist) : e.facing.clone()
    const canSee = !p.dead && G.mode === 'play' && p.victoryT <= 0
    const def = e.def
    if (canSee && (dist < def.detect || (e.aggro && dist < def.detect * 1.8))) e.aggro = true
    else if (!canSee || dist > def.detect * 2) e.aggro = false

    e.vel.set(0, 0, 0)
    if (e.type === 'thornling') updateThornling(e, dt, dist, dirP)
    else updateSpitter(e, dt, dist, dirP)

    // knockback
    e.pos.addScaledVector(e.knock, dt)
    e.knock.multiplyScalar(Math.exp(-6 * dt))
    e.pos.addScaledVector(e.vel, dt)
    // separation
    for (const o of list) {
      if (o === e || o.dead) continue
      const dd = e.pos.distanceTo(o.pos)
      const min = e.radius + o.radius
      if (dd < min && dd > 1e-4) {
        _t.copy(e.pos).sub(o.pos).multiplyScalar(((min - dd) / dd) * 0.5)
        e.pos.add(_t)
      }
    }
    if (dist < e.radius + 0.4 && !p.dead) {
      _t.copy(dirP).multiplyScalar(-(e.radius + 0.4 - dist))
      e.pos.add(_t)
    }
    keepOutOfSites(e)
    const push = buildingPush(e.pos, e.radius + 0.1)
    if (push) e.pos.add(push)
    reproject(e)
  }
}

function moveToward(e, dir, speed, dt) {
  e.vel.copy(dir).multiplyScalar(speed)
  e.facing.lerp(dir, 1 - Math.exp(-10 * dt)).normalize()
}

function updateThornling(e, dt, dist, dirP) {
  const up = _up
  projectTangent(e.facing, up).normalize()
  if (e.hitT > 0) {
    if (e.state === 'windup' || e.state === 'lunge') e.state = 'recover'
    e.t = 0.3
    return
  }
  e.t -= dt
  switch (e.state) {
    case 'idle':
    case 'wander': {
      if (e.aggro) {
        e.state = 'chase'
        sfxVar('enemyHit', 0.25, 0.4)
        break
      }
      if (e.t <= 0) {
        e.t = 2 + Math.random() * 3
        e.state = e.state === 'idle' ? 'wander' : 'idle'
        const r = 3.5
        e.wander = e.home.clone().add(new THREE.Vector3((Math.random() - 0.5) * r * 2, (Math.random() - 0.5) * r * 2, (Math.random() - 0.5) * r * 2))
      }
      if (e.state === 'wander' && e.wander) {
        const d = _t.copy(e.wander).sub(e.pos)
        projectTangent(d, up)
        if (d.length() > 0.5) moveToward(e, d.normalize(), 1.3, dt)
      }
      break
    }
    case 'chase': {
      if (!e.aggro || (!e.arena && e.pos.distanceTo(e.home) > 16)) {
        e.state = 'return'
        break
      }
      if (dist < 2.1 && e.attackCd <= 0) {
        e.state = 'windup'
        e.t = 0.48
        e.lunge.copy(dirP)
        break
      }
      // circle-strafe a little when cooling down
      const spd = e.def.speed * (e.attackCd > 0 && dist < 3 ? 0.4 : 1)
      if (dist > 1.4) moveToward(e, dirP, spd, dt)
      else e.facing.lerp(dirP, 1 - Math.exp(-10 * dt)).normalize()
      break
    }
    case 'windup': {
      e.facing.lerp(dirP, 1 - Math.exp(-6 * dt)).normalize()
      e.lunge.copy(e.facing)
      if (e.t <= 0) {
        e.state = 'lunge'
        e.t = 0.24
        e.attackHit = false
        sfxVar('swing', 0.35, 0.3)
      }
      break
    }
    case 'lunge': {
      e.vel.copy(e.lunge).multiplyScalar(10)
      if (!e.attackHit && dist < 1.35) {
        e.attackHit = true
        damagePlayer(e.def.dmg, e.pos, 7, e)
      }
      if (e.t <= 0) {
        e.state = 'recover'
        e.t = 0.75
        e.attackCd = 0.9 + Math.random() * 0.6
      }
      break
    }
    case 'recover':
      if (e.t <= 0) e.state = e.aggro ? 'chase' : 'return'
      break
    case 'return': {
      if (e.aggro && (e.arena || e.pos.distanceTo(e.home) < 12)) {
        e.state = 'chase'
        break
      }
      const d = _t.copy(e.home).sub(e.pos)
      projectTangent(d, up)
      if (d.length() < 0.8) {
        e.state = 'idle'
        e.t = 1
        e.hp = Math.min(e.maxHp, e.hp + 10)
      } else moveToward(e, d.normalize(), 3.2, dt)
      break
    }
  }
}

function updateSpitter(e, dt, dist, dirP) {
  const up = _up
  projectTangent(e.facing, up).normalize()
  if (e.hitT > 0) {
    if (e.state === 'windup') e.state = 'idle'
    return
  }
  e.t -= dt
  if (e.aggro) e.facing.lerp(dirP, 1 - Math.exp(-3 * dt)).normalize()
  switch (e.state) {
    case 'idle':
      if (e.aggro && e.attackCd <= 0) {
        e.state = 'windup'
        e.t = dist < 2.6 ? 0.55 : 0.75
        e.close = dist < 2.6
      }
      break
    case 'windup':
      if (e.t <= 0) {
        if (e.close) {
          // root thrash
          burst(_t.copy(e.pos).addScaledVector(up, 0.3), { count: 18, color: '#7a5a3a', kind: 'solid', speed: 5, life: 0.5, size: 0.2, upBias: 0.2 })
          sfxVar('slam', 0.4)
          if (dist < 2.8) damagePlayer(8, e.pos, 9, e)
          e.attackCd = 1.6
        } else {
          const start = _t.copy(e.pos).addScaledVector(up, 1.5).addScaledVector(e.facing, 0.6).clone()
          // lead the target slightly
          const lead = G.player.vel.clone().multiplyScalar(Math.min(0.5, dist / 9) * 0.6)
          const aim = G.player.pos.clone().add(lead).sub(start)
          projectTangent(aim, up).normalize()
          G.projectiles.push({
            id: uid(),
            kind: 'spore',
            owner: 'enemy',
            pos: start,
            prev: start.clone(),
            vel: aim.multiplyScalar(9.5),
            alt: 1.2,
            dmg: e.def.dmg,
            life: 2.6,
            radius: 0.3,
          })
          sfxVar('spore', 0.5)
          e.attackCd = 2.2 + Math.random() * 0.8
        }
        e.state = 'idle'
        e.recoil = 0.3
      }
      break
  }
  e.recoil = Math.max(0, (e.recoil || 0) - dt)
}
