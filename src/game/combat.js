import * as THREE from 'three'
import { G, addDamageNumber, shake, uid } from './world'
import { ENEMY_DEFS } from './data'
import { burst, ring } from './fx'
import { sfx, sfxVar } from './audio'
import { useGame } from './store'
import { projectTangent } from './math'
import { resolveIncoming } from './combat/CombatController'

const _v = new THREE.Vector3()
const _up = new THREE.Vector3()

export function damageEnemy(e, base, element, fromPos, knock = 4) {
  if (e.dead || e.spawnT < 0.6) return 0
  const def = ENEMY_DEFS[e.type]
  const mult = def.weak[element] ?? 1
  const dmg = Math.max(1, Math.round(base * mult * (0.9 + Math.random() * 0.2)))
  e.hp -= dmg
  e.flash = 0.18
  e.hitT = e.type === 'spitter' ? (element === 'tk' ? 1.2 : 0.15) : 0.35
  e.aggro = true
  _up.copy(e.pos).normalize()
  if (fromPos && e.type !== 'spitter') {
    _v.copy(e.pos).sub(fromPos)
    projectTangent(_v, _up).normalize()
    e.knock.copy(_v).multiplyScalar(knock * (mult > 1.2 ? 1.25 : 1))
  }
  if (element === 'fire' && e.type === 'thornling') e.burnT = useGame.getState().upgrades.fire >= 3 ? 3.5 : 2.2
  const kind = mult > 1.2 ? 'weak' : mult < 0.8 ? 'resist' : 'normal'
  _v.copy(e.pos).addScaledVector(_up, 1.3 + e.radius)
  addDamageNumber(_v, dmg, kind)
  burst(_v.copy(e.pos).addScaledVector(_up, 0.6), {
    count: kind === 'weak' ? 16 : 9,
    color: element === 'fire' ? '#ffb347' : kind === 'resist' ? '#d8d2c0' : '#e88cff',
    color2: '#ffffff',
    speed: 5,
    life: 0.45,
    size: 0.16,
  })
  if (kind === 'resist') sfxVar('hitWeak', 0.7)
  else sfxVar('enemyHit', 0.75)
  const p = G.player
  p.echo = Math.min(100, p.echo + dmg * 0.55)
  if (e.hp <= 0) killEnemy(e)
  return dmg
}

export function killEnemy(e) {
  e.dead = true
  e.deathT = 0
  e.hp = 0
  _up.copy(e.pos).normalize()
  const def = ENEMY_DEFS[e.type]
  burst(_v.copy(e.pos).addScaledVector(_up, 0.5), { count: 28, color: '#b46bff', color2: '#7affc8', speed: 6, life: 0.9, size: 0.22 })
  burst(_v, { count: 10, color: '#4a3a3a', kind: 'solid', speed: 4, life: 0.8, size: 0.2, grav: 12 })
  sfxVar('enemyDie', 0.7)
  const st = useGame.getState()
  st.addXp(def.xp)
  useGame.setState({ kills: st.kills + 1 })
  addDamageNumber(_v.copy(e.pos).addScaledVector(_up, 2.2), `+${def.xp} XP`, 'xp')
  if (Math.random() < (e.type === 'spitter' ? 0.55 : 0.35)) spawnPickup('heal', e.pos)
  else if (Math.random() < 0.3) spawnPickup('energy', e.pos)
}

export function spawnPickup(kind, pos) {
  _up.copy(pos).normalize()
  G.pickups.push({ id: uid(), kind, pos: pos.clone().addScaledVector(_up, 0.6), t: 0, vel: new THREE.Vector3() })
}

/** source (optional) is the attacking enemy, so a parry can stagger it */
export function damagePlayer(amount, fromPos, knock = 6, source = null) {
  const p = G.player
  if (p.dead || G.mode !== 'play' || p.victoryT > 0) return false
  if (useGame.getState().dialog) return false
  // perfect dodge, parry and guard (combat/CombatController.ts)
  const r = resolveIncoming(amount, fromPos, source)
  if (r.result === 'avoided') return false
  if (r.result === 'blocked') {
    p.hp -= r.amount
    if (fromPos) {
      _v.copy(p.pos).sub(fromPos)
      projectTangent(_v, p.up)
      if (_v.lengthSq() > 1e-4) p.vel.addScaledVector(_v.normalize(), knock * 0.3)
    }
    if (r.amount > 0) addDamageNumber(_v.copy(p.pos).addScaledVector(p.up, 1.4), r.amount, 'resist')
    if (p.hp <= 0) {
      p.hp = 0
      p.dead = true
      p.deadT = 0
      p.action = 'none'
    }
    return true
  }
  amount = r.amount
  p.hp -= amount
  p.iframes = 0.75
  p.hurtT = 0.35
  if (p.action === 'attack' || p.action === 'charge' || p.action === 'cast') p.action = 'none'
  p.guarding = false
  if (fromPos) {
    _v.copy(p.pos).sub(fromPos)
    projectTangent(_v, p.up)
    if (_v.lengthSq() < 1e-4) _v.copy(p.facing).negate()
    _v.normalize()
    p.vel.copy(_v).multiplyScalar(knock)
    p.vUp = Math.max(p.vUp, 3.5)
  }
  shake(0.35)
  G.hurtFlash = 1
  sfx('hurt', 0.7)
  addDamageNumber(_v.copy(p.pos).addScaledVector(p.up, 1.4), amount, 'player')
  burst(_v.copy(p.pos).addScaledVector(p.up, 0.3), { count: 10, color: '#ff6b6b', speed: 4, life: 0.4, size: 0.14 })
  if (p.hp <= 0) {
    p.hp = 0
    p.dead = true
    p.deadT = 0
    p.action = 'none'
    if (p.holding) p.holding.held = false
    p.holding = null
  }
  return true
}

if (import.meta.env && import.meta.env.DEV) window.__dmgPlayer = damagePlayer

/** melee sweep in front of the player */
export function meleeSweep(range, cosArc, dmg, element, knock, radial = false) {
  const p = G.player
  let hits = 0
  for (const e of G.enemies) {
    if (e.dead) continue
    _v.copy(e.pos).sub(p.pos)
    projectTangent(_v, p.up)
    const d = _v.length()
    if (d > range + e.radius) continue
    if (!radial && d > 0.7) {
      _v.multiplyScalar(1 / d)
      if (_v.dot(p.facing) < cosArc) continue
    }
    if (damageEnemy(e, dmg, element, p.pos, knock) > 0) hits++
  }
  if (G.boss && G.boss.meleeHit) hits += G.boss.meleeHit(p.pos, p.facing, range, cosArc, dmg, element, radial) ? 1 : 0
  for (const t of G.fireTargets) {
    if (!t.meleeHint || !t.alive()) continue
    if (t.pos.distanceTo(p.pos) < range + t.radius + 0.4) t.meleeHint()
  }
  for (const o of G.tk) {
    if (!o.body || o.held) continue
    const bp = o.body.translation()
    _v.set(bp.x, bp.y, bp.z).sub(p.pos)
    if (_v.length() < range + o.radius) {
      const dir = projectTangent(_v, p.up).normalize()
      o.body.applyImpulse({ x: dir.x * 3 * o.mass, y: dir.y * 3 * o.mass, z: dir.z * 3 * o.mass }, true)
    }
  }
  if (hits) {
    G.hitstop = 0.055
    shake(0.12)
    sfxVar('hit', 0.6)
  }
  return hits
}

export function echoBurst() {
  const p = G.player
  p.echo = 0
  const pos = p.pos.clone()
  ring(pos.clone().addScaledVector(p.up, -0.7), p.up, { radius: 7, dur: 0.6, color: '#9ff7ff', width: 0.6 })
  ring(pos.clone().addScaledVector(p.up, -0.6), p.up, { radius: 4.5, dur: 0.45, color: '#ffffff', width: 0.4 })
  burst(pos, { count: 60, color: '#9ff7ff', color2: '#e0b3ff', speed: 11, life: 0.8, size: 0.25, upBias: 0.1, grav: 2 })
  sfx('echo', 0.9)
  shake(0.6)
  for (const e of G.enemies) {
    if (e.dead) continue
    const d = e.pos.distanceTo(pos)
    if (d < 7) {
      damageEnemy(e, 40, 'echo', pos, 11)
      if (e.type === 'spitter') e.hitT = 2.0
    }
  }
  if (G.boss && G.boss.echoHit) G.boss.echoHit(pos)
  if (G.arenaBoss && G.arenaBoss.echoHit) G.arenaBoss.echoHit(pos)
  for (const o of G.tk) {
    if (!o.body || o.held) continue
    const bp = o.body.translation()
    _v.set(bp.x, bp.y, bp.z).sub(pos)
    const d = _v.length()
    if (d < 7) {
      _v.normalize().multiplyScalar(6 * o.mass)
      o.body.applyImpulse(_v, true)
    }
  }
}
