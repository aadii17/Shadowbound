// Player combat (brief §11, §12): frame-timed attacks from attacks.config,
// light / heavy chains, launcher → aerial juggle, ground slam, charged attacks,
// cancel windows with an input buffer, guard + posture, parry, perfect dodge,
// melee / ranged weapon slots with swap and swap-cancel.
import * as THREE from 'three'
import { G } from '../world'
import { useGame } from '../store'
import { input } from '../input'
import { actions } from '../input/actions'
import { sfx, sfxVar } from '../audio'
import { burst, ring } from '../fx'
import { projectTangent } from '../math'
import { cameraFx } from '../camera/cameraFx'
import { lock } from '../camera/lockOn'
import { timeFx } from './timeScale'
import { vfx } from '../render/vfx'
import { ATTACKS, WEAPONS, LOADOUT, COMBAT, type AttackDef, type CancelInto, type WeaponDef } from './attacks.config'
import { testHitbox, hitboxDebug, type AttackFrame } from './hitbox'
import { hittables, resolveHit, combatMessage, enemyHittable, updateComboCounter, type Hittable, type HitContext } from './targets'
import { fireBolt, updateBolts, clearBolts } from './projectiles'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any
type Press = 'light' | 'heavy'

const FPS = 60

/** recent player attacks (bosses read this to punish repeated patterns) */
export const combatLog: { id: string; kind: string; t: number }[] = []

const cs = {
  def: null as AttackDef | null,
  t: 0,
  landed: false,
  diveT: 0,
  hitIds: new Map<string, number>(),
  connected: false,
  fired: false,
  lunged: false,
  sideFx: false,
  /** last attack of the current chain (for chain progression) */
  chainId: '',
  comboWindow: 0,
  buffer: null as null | { press: Press; t: number },
  swapBonus: false,
  counter: false,
  charging: false,
  chargeBy: '' as '' | 'mouse' | 'key',
  /** attack that was cancelled into a charge, so the released heavy continues the chain */
  chargeFrom: '',
}

const _c = new THREE.Vector3()
const _contact = new THREE.Vector3()
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const _from = new THREE.Vector3()
const _list: Hittable[] = []
const frame: AttackFrame = { origin: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3() }

function weapon(): WeaponDef {
  const p = G.player as Any
  return WEAPONS[LOADOUT[(p.weaponSlot as 'melee' | 'ranged') || 'melee']]
}
const total = (d: AttackDef) => d.startup + d.active + d.recovery

function inCancel(into: CancelInto) {
  const d = cs.def
  if (!d) return true
  if (d.dive && !cs.landed) return false
  const f = cs.t * FPS
  if (f >= d.cancel.from && d.cancel.into.includes(into)) return true
  if (cs.connected && d.onHitCancel && f >= d.onHitCancel.from && d.onHitCancel.into.includes(into)) return true
  return false
}

/** can the player do `what` right now (used by movement for jump / dodge) */
export function combatAllows(what: CancelInto) {
  const p = G.player as Any
  if (p.action === 'guardBreak') return false
  if (p.action === 'charge') return what === 'dodge' || what === 'jump'
  return inCancel(what)
}

function endAttack() {
  const p = G.player as Any
  cs.def = null
  if (p.action === 'attack') p.action = 'none'
  p.gravityScale = 1
  p.attackMove = undefined
}

/** another system (dodge / jump) cancelled the current attack */
export function cancelAttackFor(reason: CancelInto) {
  const p = G.player as Any
  const d = cs.def
  if (reason === 'jump' && d && d.jumpFollow && cs.connected) p.pendingJumpBoost = d.jumpFollow
  if (cs.charging) {
    cs.charging = false
    if (p.action === 'charge') p.action = 'none'
  }
  if (d) endAttack()
  p.guarding = false
}

function airborne() {
  const p = G.player as Any
  return p.mode === 'flight' || !p.grounded
}

function chooseAttack(press: Press, charged: boolean): AttackDef | null {
  const p = G.player as Any
  const w = weapon()
  if (charged) return ATTACKS[w.charged]
  const prev = cs.def ? cs.def.id : cs.chargeFrom || (cs.comboWindow > 0 ? cs.chainId : '')
  if (airborne()) {
    if (press === 'heavy' && w.slam) return ATTACKS[w.slam]
    if (p.airAttacks >= COMBAT.maxAirAttacks) return null
    const i = w.aerial.indexOf(prev)
    const next = i >= 0 ? i + 1 : 0
    if (next >= w.aerial.length) return null
    return ATTACKS[w.aerial[next]]
  }
  if (press === 'light') {
    const i = w.light.indexOf(prev)
    const next = i >= 0 && i + 1 < w.light.length ? i + 1 : 0
    return ATTACKS[w.light[next]]
  }
  // heavy: after the 2nd+ light hit it becomes the launcher, heavy → heavy chains
  const li = w.light.indexOf(prev)
  if (w.launcher && li >= 1) return ATTACKS[w.launcher]
  const hi = w.heavy.indexOf(prev)
  return ATTACKS[w.heavy[hi >= 0 && hi + 1 < w.heavy.length ? hi + 1 : 0]]
}

/** horizontal direction to attack in: locked target, else a nearby target in front, else intent */
function attackFacing(out: THREE.Vector3, wish: THREE.Vector3, wishLen: number) {
  const p = G.player as Any
  const ref = wishLen > 0.1 ? _v.copy(wish) : _v.copy(G.cam.viewF)
  projectTangent(ref, p.up).normalize()
  if (lock.target) {
    out.copy(lock.point).sub(p.pos)
    projectTangent(out, p.up)
    if (out.lengthSq() > 1e-4) return out.normalize()
  }
  let best: Hittable | null = null
  let bd = 4.5
  for (const h of hittables(_list)) {
    h.center(_c)
    _w.copy(_c).sub(p.pos)
    projectTangent(_w, p.up)
    const d = _w.length() - h.radius
    if (d > bd) continue
    if (d > 0.6 && _w.dot(ref) / Math.max(0.01, _w.length()) < 0.2) continue
    bd = d
    best = h
  }
  if (best) {
    best.center(out).sub(p.pos)
    projectTangent(out, p.up)
    if (out.lengthSq() > 1e-4) return out.normalize()
  }
  return out.copy(ref)
}

function startAttack(def: AttackDef, wish: THREE.Vector3, wishLen: number, swapBonus = false) {
  const p = G.player as Any
  const air = airborne()
  cs.def = def
  cs.t = 0
  cs.landed = false
  cs.diveT = 0
  cs.hitIds.clear()
  cs.connected = false
  cs.fired = false
  cs.lunged = false
  cs.sideFx = false
  cs.chainId = def.id
  cs.comboWindow = 0
  cs.swapBonus = swapBonus
  cs.counter = p.counterT > 0
  p.guarding = false
  p.action = 'attack'
  p.actionT = 0
  p.attackId = def.id
  p.attackPose = def.pose
  p.attackDur = total(def) / FPS
  p.attackActive = def.startup / FPS
  p.attackMove = def.moveSpeed
  if (def.kind !== 'ranged') attackFacing(p.facing, wish, wishLen)
  if (def.dive && p.mode === 'flight') p.mode = 'ground' // slam out of flight
  if (air && p.mode !== 'flight') {
    if (def.selfLift) {
      const k = Math.max(0, 1 - p.airAttacks * 0.15)
      p.vUp = Math.max(p.vUp, def.selfLift * k)
    }
    p.airAttacks++
  }
  p.gravityScale = air && p.mode !== 'flight' ? def.selfGravity ?? 1 : 1
  sfxVar(def.sfx, def.kind === 'heavy' || def.kind === 'spin' ? 0.75 : 0.55, 0.12)
  combatLog.push({ id: def.id, kind: def.kind, t: G.time })
  if (combatLog.length > 16) combatLog.shift()
}

function swapWeapon() {
  const p = G.player as Any
  p.weaponSlot = p.weaponSlot === 'ranged' ? 'melee' : 'ranged'
  sfx('tkGrab', 0.35, 2.2)
  burst(_v.copy(p.pos).addScaledVector(p.up, 0.3).addScaledVector(p.facing, 0.4), { count: 8, color: p.weaponSlot === 'ranged' ? '#8ff7ff' : '#b9a8ff', speed: 2.5, life: 0.3, size: 0.09 })
}

function hitContext(): HitContext {
  const p = G.player as Any
  const st = useGame.getState() as Any
  const w = weapon()
  let mul = 1 + (st.upgrades?.blade || 0) * w.upgradeScale
  if (cs.swapBonus) mul *= COMBAT.swapCancelBonus
  if (cs.counter) mul *= COMBAT.counterDamage
  return { origin: p.pos, up: p.up, damageMul: mul, postureMul: cs.counter ? COMBAT.counterPosture : 1, counter: cs.counter }
}

function consumeCounter() {
  const p = G.player as Any
  if (cs.counter) {
    cs.counter = false
    p.counterT = 0
    combatMessage('COUNTER')
  }
}

/** old meleeSweep side effects: nudge physics props, wake lanterns that react to melee */
function meleeSideEffects(def: AttackDef) {
  const p = G.player as Any
  const reach = (def.hitbox?.range ?? 2.5) + 0.4
  for (const t of G.fireTargets as Any[]) {
    if (!t.meleeHint || !t.alive()) continue
    if (t.pos.distanceTo(p.pos) < reach + t.radius) t.meleeHint()
  }
  for (const o of G.tk as Any[]) {
    if (!o.body || o.held) continue
    const bp = o.body.translation()
    _v.set(bp.x, bp.y, bp.z).sub(p.pos)
    if (_v.length() < reach + o.radius) {
      const dir = projectTangent(_v, p.up).normalize()
      o.body.applyImpulse({ x: dir.x * 3 * o.mass, y: dir.y * 3 * o.mass, z: dir.z * 3 * o.mass }, true)
    }
  }
}

/** soft aim for the bow: the hittable closest to the crosshair within ~22° and range */
function rangedAssist(from: THREE.Vector3): Hittable | null {
  const cam = G.camera as Any
  const look = (G.cam as Any).lookDir as THREE.Vector3 | undefined
  if (!cam || !look) return null
  let best: Hittable | null = null
  let bestAng = 0.38
  for (const h of hittables(_list)) {
    h.center(_c)
    if (_c.distanceTo(from) > 40) continue
    const ang = _w.copy(_c).sub(cam.position).normalize().angleTo(look)
    if (ang < bestAng) {
      bestAng = ang
      best = h
    }
  }
  return best
}

function fireProjectile(def: AttackDef) {
  const p = G.player as Any
  const from = _from.copy(p.pos).addScaledVector(p.up, 0.55).addScaledVector(p.facing, 0.55)
  const dir = _v
  const aim = G.aim as Any
  const camState = G.cam as Any
  const assist = lock.target ? null : rangedAssist(from)
  if (lock.target) dir.copy(lock.raw).sub(from)
  else if (assist) assist.center(dir).sub(from)
  else if (aim.target) dir.copy(aim.target.pos).addScaledVector(p.up, 0.6).sub(from)
  else {
    const cam = G.camera as Any
    if (cam && camState.lookDir) dir.copy(cam.position).addScaledVector(camState.lookDir, 60).sub(from)
    else dir.copy(p.facing)
  }
  dir.normalize()
  // face the shot
  _c.copy(dir)
  projectTangent(_c, p.up)
  if (_c.lengthSq() > 1e-4) p.facing.copy(_c.normalize())
  fireBolt(def, from, dir, hitContext())
  if (cs.counter) consumeCounter()
  if (def.fovPunch) cameraFx.fovPunch(def.fovPunch, 0.25)
  cameraFx.shake(def.shake * 0.5)
}

function stepAttack(dt: number) {
  const p = G.player as Any
  const def = cs.def!
  // slams: hover through startup, then dive until the ground
  if (def.dive && !cs.landed) {
    if (cs.t < def.startup / FPS) {
      cs.t += dt
      p.gravityScale = 0.1
    } else {
      cs.diveT += dt
      p.gravityScale = 1
      p.vUp = -def.dive
      if (p.grounded || cs.diveT > 2.5) {
        cs.landed = true
        const feet = _v.copy(p.pos).addScaledVector(p.up, -0.8)
        ring(feet, p.up, { radius: 4.2, dur: 0.45, color: '#fff2b3', width: 0.7 })
        ring(feet, p.up, { radius: 2.4, dur: 0.3, color: '#ffffff', width: 0.4 })
        burst(feet, { count: 26, color: '#efe4c8', kind: 'solid', speed: 7, life: 0.7, size: 0.22, grav: 10, upBias: 0.5 })
        sfx('slam', 0.8)
        vfx.shockwave(feet, p.up, 5.5, '#b9a8ff', 0.5)
        cameraFx.impact(0.8)
        cameraFx.shake(def.shake)
        if (def.fovPunch) cameraFx.fovPunch(def.fovPunch, 0.3)
      }
      p.actionT = def.startup / FPS
      return
    }
  } else cs.t += dt
  p.actionT = cs.t
  const f = cs.t * FPS
  // the span this frame covered: a short active window can't be stepped over at low frame rates
  const fPrev = cs.landed && def.dive ? Math.min(f, def.startup) : Math.max(0, f - dt * FPS)
  const activeStart = def.startup
  const activeEnd = def.startup + def.active
  if (!cs.lunged && f >= activeStart && def.lunge) {
    cs.lunged = true
    p.vel.addScaledVector(p.facing, def.lunge)
  }

  frame.origin.copy(p.pos)
  frame.up.copy(p.up)
  frame.fwd.copy(p.facing)
  frame.right.crossVectors(p.facing, p.up).normalize()

  const active = f >= activeStart && fPrev < activeEnd
  if (def.hitbox) hitboxDebug.add(def.hitbox, frame, active ? 'active' : f < activeStart ? 'startup' : 'recovery')
  if (active) {
    if (def.projectile) {
      if (!cs.fired) {
        cs.fired = true
        fireProjectile(def)
      }
    } else if (def.hitbox) {
      if (!cs.sideFx) {
        cs.sideFx = true
        meleeSideEffects(def)
      }
      const ctx = hitContext()
      for (const h of hittables(_list)) {
        const last = cs.hitIds.get(h.id)
        if (last !== undefined && (!def.multiHit || f - last < def.multiHit)) continue
        h.center(_c)
        if (!testHitbox(def.hitbox, frame, _c, h.radius, _contact)) continue
        cs.hitIds.set(h.id, f)
        const dealt = resolveHit(h, def, ctx, _contact.clone())
        if (dealt !== 0) {
          cs.connected = true
          if (cs.counter && dealt > 0) consumeCounter()
          // aerial hits keep the player up with the target
          if (def.kind === 'aerial' && p.vUp < 1.5 && p.mode !== 'flight') p.vUp = 1.5
        }
      }
    }
  }
  if (f >= total(def)) {
    endAttack()
    cs.comboWindow = def.cancel.into.includes('light') ? COMBAT.comboWindow : 0
  }
}

/** called from damagePlayer: perfect dodge, parry and guard */
export function resolveIncoming(amount: number, fromPos: THREE.Vector3 | null, source: Any): { result: 'avoided' | 'blocked' | 'hit' | 'broken'; amount: number } {
  const p = G.player as Any
  // perfect dodge: the hit lands within the first moments of a dodge
  if (p.action === 'dodge' && p.actionT <= COMBAT.perfectDodgeWindow && !p.perfectUsed) {
    p.perfectUsed = true
    p.counterT = COMBAT.counterWindow
    p.iframes = Math.max(p.iframes, 0.5)
    timeFx.slowmo(COMBAT.perfectDodgeSlowmo, COMBAT.perfectDodgeSlowTime)
    cameraFx.fovPunch(-5, 0.5)
    ring(_v.copy(p.pos).addScaledVector(p.up, -0.6), p.up, { radius: 3.2, dur: 0.5, color: '#8ff7ff', width: 0.4 })
    burst(_v.copy(p.pos), { count: 18, color: '#8ff7ff', color2: '#ffffff', speed: 5, life: 0.5, size: 0.12, grav: 0 })
    sfx('echo', 0.45, 1.7)
    vfx.shockwave(_v.copy(p.pos).addScaledVector(p.up, -0.8), p.up, 4, '#8ff7ff', 0.6)
    cameraFx.impact(0.5)
    combatMessage('PERFECT DODGE')
    return { result: 'avoided', amount: 0 }
  }
  if (p.iframes > 0) return { result: 'avoided', amount: 0 }
  if (p.guarding && fromPos) {
    _v.copy(fromPos).sub(p.pos)
    projectTangent(_v, p.up)
    const facingOk = _v.lengthSq() < 1e-4 || _v.normalize().dot(p.facing) >= Math.cos(THREE.MathUtils.degToRad(COMBAT.guardArcDeg / 2))
    if (facingOk) {
      const spark = _w.copy(p.pos).addScaledVector(p.up, 0.4).addScaledVector(p.facing, 0.6)
      if (p.guardT <= COMBAT.parryWindow) {
        // ---- parry ----
        p.counterT = COMBAT.counterWindow
        p.parryT = 0.25
        timeFx.hitstop(0.14)
        cameraFx.shake(0.3)
        cameraFx.fovPunch(-3, 0.3)
        burst(spark, { count: 24, color: '#ffe066', color2: '#ffffff', speed: 9, life: 0.35, size: 0.12, grav: 4 })
        ring(spark, p.facing, { radius: 1.3, dur: 0.25, color: '#ffe066', width: 0.3 })
        sfx('hit', 0.9, 1.9)
        vfx.spark(spark, 2.2, '#ffe066')
        cameraFx.impact(0.9)
        sfx('shieldBreak', 0.4, 2)
        combatMessage('PARRY')
        if (source && source.onParried && !source.def) source.onParried()
        else if (source && source.pos && source.def) {
          const h = enemyHittable(source)
          if (h.body) {
            h.body.posture += COMBAT.parryPosture
            h.body.postureCd = COMBAT.targetPostureDelay
          }
          h.onParried?.()
        }
        return { result: 'avoided', amount: 0 }
      }
      // ---- block ----
      p.posture += amount * COMBAT.guardPosturePerDamage
      p.postureCd = COMBAT.postureRegenDelay
      burst(spark, { count: 10, color: '#d8e6ff', color2: '#ffffff', speed: 5, life: 0.25, size: 0.1, grav: 4 })
      sfxVar('hitWeak', 0.7, 0.1)
      cameraFx.shake(0.12)
      timeFx.hitstop(0.04)
      if (p.posture >= p.postureMax) {
        p.posture = 0
        p.guarding = false
        p.action = 'guardBreak'
        p.actionT = 0
        sfx('shieldBreak', 0.7)
        cameraFx.shake(0.5)
        combatMessage('GUARD BREAK')
        return { result: 'broken', amount: Math.round(amount * 0.5) }
      }
      return { result: 'blocked', amount: Math.max(0, Math.round(amount * COMBAT.guardChip)) }
    }
  }
  // Guard Ward ability: flat damage reduction while the barrier is up
  if (p.wardT > 0) {
    burst(_w.copy(p.pos).addScaledVector(p.up, 0.4), { count: 10, color: '#a6ffcf', color2: '#ffffff', speed: 4, life: 0.3, size: 0.1 })
    return { result: 'hit', amount: Math.max(1, Math.round(amount * (1 - (p.wardReduction ?? 0.6)))) }
  }
  return { result: 'hit', amount }
}

export function resetCombat() {
  cs.def = null
  cs.buffer = null
  cs.charging = false
  cs.comboWindow = 0
  clearBolts()
  timeFx.clear()
}

/**
 * One frame of player combat. Runs before locomotion. Inputs come from the
 * action map (keys / gamepad) and the mouse tap / hold model in input.js.
 */
export function updateCombat(dt: number, blocked: boolean, wish: THREE.Vector3, wishLen: number) {
  const p = G.player as Any
  const st = useGame.getState() as Any
  hitboxDebug.begin()
  updateComboCounter(dt)
  updateBolts(dt)

  p.counterT = Math.max(0, (p.counterT || 0) - dt)
  p.parryT = Math.max(0, (p.parryT || 0) - dt)
  p.swapT = Math.max(0, (p.swapT || 0) - dt)
  p.guardT = (p.guardT || 0) + dt
  cs.comboWindow = Math.max(0, cs.comboWindow - dt)
  p.postureCd = Math.max(0, (p.postureCd || 0) - dt)
  if (!p.guarding && p.postureCd <= 0) p.posture = Math.max(0, p.posture - COMBAT.postureRegen * dt)
  if (p.grounded && !cs.def) p.airAttacks = 0

  // something else (taking damage) interrupted the attack
  if (cs.def && p.action !== 'attack') {
    cs.def = null
    p.gravityScale = 1
    p.attackMove = undefined
  }
  if (cs.charging && p.action !== 'charge') cs.charging = false

  if (hitboxDebug.enabled) {
    for (const h of hittables(_list)) hitboxDebug.sphere(h.center(_c), h.radius, 'hurt')
    hitboxDebug.sphere(_c.copy(p.pos), 0.5, 'player')
  }
  if (actions.pressed('debugHitboxes')) {
    hitboxDebug.toggle()
    st.toast(hitboxDebug.enabled ? 'Hitbox view on' : 'Hitbox view off', 'Toggle with the ` key', 'boss')
  }

  if (blocked) {
    if (cs.def) endAttack()
    cs.charging = false
    if (p.action === 'charge') p.action = 'none'
    p.guarding = false
    return
  }

  if (p.action === 'guardBreak') {
    p.actionT += dt
    if (p.actionT >= COMBAT.guardBreakStun) p.action = 'none'
    return
  }

  const holdingTk = !!p.holding
  const lightPressed = !holdingTk && (input.mouse.tap[0] || actions.pressed('attack'))
  const heavyKey = actions.held('heavy')
  const heavyKeyPressed = actions.pressed('heavy')
  const mouseHold = !holdingTk && input.holdingStill(0, COMBAT.holdToCharge * 1000)
  const swapPressed = actions.pressed('swapWeapon')
  const guardHeld = actions.held('guard')
  if (actions.pressed('guard')) p.guardT = 0

  const busy = p.action === 'dodge' || p.hurtT > 0 || p.dead || p.swapT > 0
  const can = (press: Press | 'guard' | 'swap') => !busy && !cs.charging && (cs.def ? inCancel(press) : p.action === 'none')

  // ---- weapon swap / swap-cancel ----
  if (swapPressed && !cs.charging) {
    if (cs.def && inCancel('swap')) {
      swapWeapon()
      const opener = chooseAttackFresh('light')
      if (opener) startAttack(opener, wish, wishLen, true)
    } else if (!cs.def && p.action === 'none' && !busy) {
      swapWeapon()
      p.swapT = COMBAT.swapTime
    }
  }

  // ---- guard ----
  if (guardHeld && p.grounded && p.mode !== 'flight' && (p.guarding || can('guard'))) {
    if (cs.def) endAttack()
    p.guarding = true
  } else if (!guardHeld || p.mode === 'flight' || busy) p.guarding = false

  // ---- charge (hold heavy / hold the mouse still) ----
  const chargeStart = (heavyKeyPressed && !holdingTk) || (mouseHold && !cs.charging && cs.chargeBy !== 'mouse')
  if (chargeStart && !cs.charging && !p.guarding) {
    if (can('heavy')) {
      cs.chargeFrom = cs.def ? cs.def.id : cs.comboWindow > 0 ? cs.chainId : ''
      if (cs.def) endAttack()
      cs.charging = true
      cs.chargeBy = heavyKeyPressed ? 'key' : 'mouse'
      p.action = 'charge'
      p.chargeT = 0
      p.chargeMax = weapon().chargeTime
    } else if (heavyKeyPressed) cs.buffer = { press: 'heavy', t: COMBAT.inputBuffer }
  }
  if (!input.mouse.buttons[0] && cs.chargeBy === 'mouse' && !cs.charging) cs.chargeBy = ''
  if (cs.charging) {
    p.chargeT += dt
    attackFacing(_v, wish, wishLen)
    p.facing.lerp(_v, 1 - Math.exp(-10 * dt)).normalize()
    if (p.chargeT > p.chargeMax && Math.random() < dt * 30) burst(_v.copy(p.pos).addScaledVector(p.up, 0.2), { count: 1, color: '#bff8ff', speed: 1.5, life: 0.4, size: 0.12, grav: -2 })
    const released = cs.chargeBy === 'key' ? !heavyKey : !input.mouse.buttons[0]
    const dragged = cs.chargeBy === 'mouse' && input.mouse.drag[0] >= 7
    if (dragged) {
      cs.chargeFrom = ''
      cs.charging = false
      p.action = 'none'
    } else if (released) {
      cs.charging = false
      p.action = 'none'
      const def = chooseAttack('heavy', p.chargeT >= p.chargeMax)
      cs.chargeFrom = ''
      if (def) startAttack(def, wish, wishLen)
    }
  }

  // ---- light ----
  if (lightPressed && !cs.charging) {
    if (can('light') && !p.guarding) {
      const def = chooseAttack('light', false)
      if (def) startAttack(def, wish, wishLen)
    } else if (p.guarding && !busy) {
      p.guarding = false
      const def = chooseAttack('light', false)
      if (def) startAttack(def, wish, wishLen)
    } else cs.buffer = { press: 'light', t: COMBAT.inputBuffer }
  }

  // ---- buffered input ----
  if (cs.buffer) {
    cs.buffer.t -= dt
    if (cs.buffer.t <= 0) cs.buffer = null
    else if (can(cs.buffer.press) && !p.guarding) {
      const def = chooseAttack(cs.buffer.press, false)
      cs.buffer = null
      if (def) startAttack(def, wish, wishLen)
    }
  }

  if (cs.def) stepAttack(dt)
}

/** first attack of the current weapon, ignoring the chain (swap-cancel opener) */
function chooseAttackFresh(press: Press) {
  cs.chainId = ''
  cs.comboWindow = 0
  const keep = cs.def
  cs.def = null
  const d = chooseAttack(press, false)
  cs.def = keep
  return d
}

export function currentWeapon() {
  return weapon()
}
