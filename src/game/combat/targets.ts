// Everything the player can hit, behind one interface, plus the shared hit
// resolution: damage, posture, hit reactions (flinch / stagger / launch /
// knockdown / slam), juggle gravity scaling, hit-stop, shake and sparks.
import * as THREE from 'three'
import { G } from '../world'
import { damageEnemy } from '../combat'
import { burst, ring } from '../fx'
import { sfx, sfxVar } from '../audio'
import { projectTangent } from '../math'
import { cameraFx } from '../camera/cameraFx'
import { timeFx } from './timeScale'
import { vfx } from '../render/vfx'
import { getUp } from '../space'
import { COMBAT, type AttackDef, type Reaction } from './attacks.config'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

/** physical combat state shared by enemies and the training dummy */
export interface CombatBody {
  /** height above the ground and vertical speed (launch / juggle) */
  air: number
  vUp: number
  juggle: number
  slamming: boolean
  staggerT: number
  downT: number
  posture: number
  maxPosture: number
  postureCd: number
  brokenT: number
  /** tangential knockback velocity (decays in the owner's update) */
  knock: THREE.Vector3
  /** rooted targets can't be launched or pushed */
  rooted: boolean
}

export function makeBody(maxPosture: number, knock = new THREE.Vector3(), rooted = false): CombatBody {
  return { air: 0, vUp: 0, juggle: 0, slamming: false, staggerT: 0, downT: 0, posture: 0, maxPosture, postureCd: 0, brokenT: 0, knock, rooted }
}

const TARGET_GRAVITY = 24

/** integrate air time and timers; returns true while the target can't act */
export function updateBody(b: CombatBody, dt: number, groundPos?: THREE.Vector3) {
  b.staggerT = Math.max(0, b.staggerT - dt)
  b.brokenT = Math.max(0, b.brokenT - dt)
  b.postureCd = Math.max(0, b.postureCd - dt)
  if (b.postureCd <= 0) b.posture = Math.max(0, b.posture - COMBAT.targetPostureRegen * dt)
  if (b.air > 0 || b.vUp > 0) {
    const g = TARGET_GRAVITY * (1 + b.juggle * COMBAT.juggleGravityStep)
    b.vUp -= g * dt
    b.air += b.vUp * dt
    if (b.air <= 0) {
      b.air = 0
      if (b.slamming && b.vUp < -8) {
        // ground bounce
        b.vUp = 3.5
        b.air = 0.01
        b.slamming = false
        b.downT = Math.max(b.downT, 0.9)
        if (groundPos) {
          const up = getUp(groundPos, _u)
          ring(_w.copy(groundPos).addScaledVector(up, 0.05), up, { radius: 2.2, dur: 0.35, color: '#efe4c8', width: 0.4 })
          burst(_w, { count: 14, color: '#d9ccb0', kind: 'solid', speed: 4, life: 0.6, size: 0.2, grav: 8, upBias: 0.6 })
          sfxVar('slam', 0.45, 0.2)
        }
      } else {
        b.vUp = 0
        b.juggle = 0
        b.slamming = false
      }
    }
  } else if (b.downT > 0) b.downT = Math.max(0, b.downT - dt)
  return b.air > 0 || b.staggerT > 0 || b.downT > 0 || b.brokenT > 0
}

export interface Hittable {
  id: string
  kind: 'enemy' | 'boss' | 'dummy'
  radius: number
  center(out: THREE.Vector3): THREE.Vector3
  alive(): boolean
  body?: CombatBody
  /** apply damage; returns damage dealt, or -1 if the hit was absorbed (shield / armour) */
  takeDamage(amount: number, element: string, contact: THREE.Vector3, from: THREE.Vector3): number
  /** optional: a parry staggers the attacker */
  onParried?(): void
  /** optional: rooted in place (Wisteria Bind) */
  root?(seconds: number): void
}

const extra: Hittable[] = []
export function registerHittable(h: Hittable) {
  extra.push(h)
  return () => {
    const i = extra.indexOf(h)
    if (i >= 0) extra.splice(i, 1)
  }
}

const _u = new THREE.Vector3()
const _w = new THREE.Vector3()
const _dir = new THREE.Vector3()

const ENEMY_POSTURE: Record<string, number> = { thornling: 30, spitter: 45 }
const enemyAdapters = new WeakMap<object, Hittable>()
export function enemyHittable(e: Any): Hittable {
  let h = enemyAdapters.get(e)
  if (!h) {
    if (!e.cb) e.cb = makeBody(ENEMY_POSTURE[e.type] ?? 35, e.knock, e.type === 'spitter')
    h = {
      id: 'enemy-' + e.id,
      kind: 'enemy',
      radius: e.radius || 0.8,
      body: e.cb,
      center: (out) => out.copy(e.pos).addScaledVector(getUp(e.pos, _u), 0.5 + (e.cb.air || 0)),
      alive: () => !e.dead && e.spawnT >= 0.6,
      takeDamage: (amount, element, _contact, from) => damageEnemy(e, amount, element, from, 0),
      onParried: () => {
        e.cb.staggerT = Math.max(e.cb.staggerT, 1.2)
        e.hitT = Math.max(e.hitT, 1.2)
      },
      root: (s) => {
        e.cb.staggerT = Math.max(e.cb.staggerT, s)
        e.hitT = Math.max(e.hitT, s)
      },
    }
    enemyAdapters.set(e, h)
  }
  return h
}

const bossAdapters = new WeakMap<object, Hittable>()
function bossHittable(b: Any): Hittable {
  let h = bossAdapters.get(b)
  if (!h) {
    h = {
      id: 'boss',
      kind: 'boss',
      radius: 2.2,
      center: (out) => b.frame.toWorld(0, 2.6, 0, out),
      alive: () => b.active && b.state !== 'dying' && b.state !== 'dead' && b.state !== 'intro',
      takeDamage: (amount, element, contact) => (b.hurt(amount, element, contact.clone()) ? amount : -1),
    }
    bossAdapters.set(b, h)
  }
  return h
}

export function hittables(out: Hittable[] = []): Hittable[] {
  out.length = 0
  for (const e of G.enemies as Any[]) {
    const h = enemyHittable(e)
    if (h.alive()) out.push(h)
  }
  if (G.boss) {
    const h = bossHittable(G.boss)
    if (h.alive()) out.push(h)
  }
  for (const h of extra) if (h.alive()) out.push(h)
  return out
}

/** live combo counter for the HUD */
export const combo = { count: 0, damage: 0, t: 0, lastMsg: '', msgT: 0 }
export function combatMessage(text: string) {
  combo.lastMsg = text
  combo.msgT = 1.1
}

function applyReaction(b: CombatBody, def: AttackDef, reaction: Reaction, away: THREE.Vector3, scale: number) {
  const airborne = b.air > 0.05 || b.vUp > 0.5
  if (b.rooted) {
    if (reaction === 'launch' || reaction === 'knockdown' || reaction === 'slam') reaction = 'stagger'
  } else {
    b.knock.copy(away).multiplyScalar(def.knockback * scale)
  }
  const falloff = 1 / (1 + b.juggle * COMBAT.juggleLiftFalloff)
  const capped = b.juggle >= COMBAT.juggleCap
  switch (reaction) {
    case 'flinch':
      b.staggerT = Math.max(b.staggerT, 0.3)
      if (airborne && !capped) {
        b.vUp = Math.max(b.vUp, 3 * falloff)
        b.juggle++
      }
      break
    case 'stagger':
      b.staggerT = Math.max(b.staggerT, 0.8)
      if (airborne && !capped) {
        b.vUp = Math.max(b.vUp, 3.5 * falloff)
        b.juggle++
      }
      break
    case 'launch':
      if (!airborne) b.juggle = 0
      b.staggerT = Math.max(b.staggerT, 0.6)
      if (!capped && def.lift > 0) {
        b.vUp = Math.max(airborne ? b.vUp * 0.3 : 0, def.lift * falloff)
        b.air = Math.max(b.air, 0.02)
      }
      b.juggle++
      break
    case 'knockdown':
      b.downT = Math.max(b.downT, 1.0)
      b.staggerT = Math.max(b.staggerT, 1.0)
      if (def.lift > 0) {
        b.vUp = Math.max(b.vUp, def.lift * falloff)
        b.air = Math.max(b.air, 0.02)
      }
      break
    case 'slam':
      b.slamming = true
      b.downT = Math.max(b.downT, 1.2)
      b.staggerT = Math.max(b.staggerT, 1.2)
      b.vUp = Math.min(b.vUp, def.lift)
      break
  }
}

export interface HitContext {
  origin: THREE.Vector3
  up: THREE.Vector3
  damageMul: number
  postureMul: number
  /** counter hits always stagger */
  counter: boolean
}

/** apply one attack hit to a target; returns damage dealt (0 = nothing, -1 = absorbed) */
export function resolveHit(h: Hittable, def: AttackDef, ctx: HitContext, contact: THREE.Vector3) {
  const b = h.body
  let dmg = def.damage * ctx.damageMul
  if (b && b.brokenT > 0) dmg *= COMBAT.postureBreakDamage
  dmg = Math.round(dmg)
  const dealt = h.takeDamage(dmg, 'melee', contact, ctx.origin)
  if (dealt === 0) return 0
  const absorbed = dealt < 0

  // ---- feel: hit-stop, shake, FOV punch, sparks ----
  timeFx.hitstop(absorbed ? def.hitstop * 0.5 : def.hitstop)
  cameraFx.shake(def.shake)
  if (def.fovPunch) cameraFx.fovPunch(def.fovPunch, 0.22)
  sfxVar(absorbed ? 'hitWeak' : def.hitSfx, 0.7, 0.15)
  getUp(contact, _u)
  burst(contact, { count: absorbed ? 6 : def.hitstop > 0.08 ? 22 : 12, color: absorbed ? '#d8d2c0' : '#fff2b3', color2: '#ffffff', speed: def.hitstop > 0.08 ? 9 : 6, life: 0.28, size: 0.11, upBias: 0.1, grav: 6 })
  vfx.spark(contact, absorbed ? 0.6 : def.hitstop >= 0.08 ? 1.6 : 1, absorbed ? '#d8d2c0' : '#fff2b3')
  if (!absorbed && def.hitstop >= 0.08) ring(contact, _dir.copy(contact).sub(ctx.origin).normalize(), { radius: 1.1, dur: 0.18, color: '#fff2b3', width: 0.25 })
  if (!absorbed && def.hitstop >= 0.1) cameraFx.impact(0.6)
  if (absorbed) return -1

  combo.count++
  combo.damage += dealt
  combo.t = 0

  if (!b) return dealt
  // ---- posture ----
  b.posture += def.posture * ctx.postureMul
  b.postureCd = COMBAT.targetPostureDelay
  let reaction = def.reaction
  if (ctx.counter && (reaction === 'flinch' || reaction === 'none')) reaction = 'stagger'
  if (b.posture >= b.maxPosture && b.brokenT <= 0) {
    b.posture = 0
    b.brokenT = COMBAT.postureBreakStun
    b.staggerT = Math.max(b.staggerT, COMBAT.postureBreakStun)
    if (reaction === 'flinch') reaction = 'stagger'
    combatMessage('POSTURE BREAK')
    cameraFx.impact(1)
    vfx.shockwave(_w.copy(contact), getUp(contact, _u), 2.6, '#ffd24a', 0.35)
    sfx('shieldBreak', 0.6, 1.2)
    timeFx.hitstop(0.12)
    cameraFx.shake(0.4)
  }
  // ---- reaction ----
  h.center(_w)
  _dir.copy(_w).sub(ctx.origin)
  projectTangent(_dir, getUp(_w, _u))
  if (_dir.lengthSq() < 1e-4) _dir.set(1, 0, 0)
  _dir.normalize()
  applyReaction(b, def, reaction, _dir, 1)
  return dealt
}

export function updateComboCounter(dt: number) {
  combo.t += dt
  if (combo.t > 1.6) {
    combo.count = 0
    combo.damage = 0
  }
  combo.msgT = Math.max(0, combo.msgT - dt)
}
