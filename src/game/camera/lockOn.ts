// Lock-on targeting (brief §10): acquire, switch, keep through brief occlusion
// or teleports, release smoothly, and re-acquire a target that was lost.
//
// Anything lockable implements LockTarget. Enemies and the boss are adapted
// automatically; other things (the test dummy, future arena bosses) call
// registerLockTarget().
import * as THREE from 'three'
import { G } from '../world'
import { useGame } from '../store'
import { actions } from '../input/actions'
import { input } from '../input'
import { sfx } from '../audio'
import { CAMERA } from './camera.config'
import { getUp } from '../space'

export interface LockTarget {
  id: string
  name?: string
  /** rough size; used for occlusion tolerance and the reticle */
  radius: number
  /** world-space aim point (centre of mass) */
  point(out: THREE.Vector3): THREE.Vector3
  alive(): boolean
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

const extra: LockTarget[] = []
export function registerLockTarget(t: LockTarget) {
  extra.push(t)
  return () => {
    const i = extra.indexOf(t)
    if (i >= 0) extra.splice(i, 1)
    if (lock.target === t) release(false)
    if (lock.lastTarget === t) lock.lastTarget = null
  }
}

const enemyAdapters = new WeakMap<object, LockTarget>()
function enemyTarget(e: Any): LockTarget {
  let t = enemyAdapters.get(e)
  if (!t) {
    t = {
      id: 'enemy-' + e.id,
      name: e.name,
      radius: e.radius || 0.8,
      point: (out) => out.copy(e.pos).addScaledVector(getUp(e.pos, _up), 0.3),
      alive: () => !e.dead && (e.spawnT === undefined || e.spawnT >= 1),
    }
    enemyAdapters.set(e, t)
  }
  return t
}
const bossAdapters = new WeakMap<object, LockTarget>()
function bossTarget(b: Any): LockTarget {
  let t = bossAdapters.get(b)
  if (!t) {
    t = {
      id: 'boss',
      name: b.name,
      radius: 3,
      point: (out) => b.frame.toWorld(0, 3.4, 0, out),
      alive: () => b.active && b.state !== 'dying' && b.state !== 'dead',
    }
    bossAdapters.set(b, t)
  }
  return t
}

export function lockCandidates(out: LockTarget[] = []): LockTarget[] {
  out.length = 0
  for (const e of G.enemies as Any[]) {
    const t = enemyTarget(e)
    if (t.alive()) out.push(t)
  }
  if (G.boss) {
    const t = bossTarget(G.boss)
    if (t.alive()) out.push(t)
  }
  for (const t of extra) if (t.alive()) out.push(t)
  return out
}

export const lock = {
  target: null as LockTarget | null,
  /** 0..1 blend between free camera and lock framing */
  w: 0,
  /** damped aim point the camera frames */
  point: new THREE.Vector3(),
  raw: new THREE.Vector3(),
  visible: true,
  hiddenT: 0,
  /** set after an automatic release so the target can be re-acquired */
  lastTarget: null as LockTarget | null,
  lastT: 0,
  switchCd: 0,
  stickArmed: true,
  /** distance player → target, for framing */
  sep: 0,
  /** increments whenever the target jumps far in one frame */
  teleports: 0,
}
if (import.meta.env && import.meta.env.DEV) (window as Any).__lock = lock

const _up = new THREE.Vector3()
const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _list: LockTarget[] = []

function headPos(out: THREE.Vector3) {
  const p = G.player as Any
  return out.copy(p.pos).addScaledVector(getUp(p.pos, _up), 0.6)
}

/** line of sight from the player's head to the target, ignoring dynamic props */
function canSee(t: LockTarget) {
  const phys = G.phys as Any
  if (!phys.world || !phys.rapier) return true
  const from = headPos(_a)
  const to = t.point(_b)
  const d = _c.copy(to).sub(from)
  const len = d.length()
  if (len < 0.5) return true
  d.divideScalar(len)
  const ray = new phys.rapier.Ray(from, d)
  const flags = phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS | phys.rapier.QueryFilterFlags.EXCLUDE_DYNAMIC
  const hit = phys.world.castRay(ray, len, true, flags, undefined, undefined, phys.body || undefined)
  return !hit || hit.timeOfImpact > len - t.radius - 0.6
}

function distTo(t: LockTarget) {
  return t.point(_b).distanceTo((G.player as Any).pos)
}

/** angle between the camera's view direction and the direction to the target */
function viewAngle(t: LockTarget, camPos: THREE.Vector3, camDir: THREE.Vector3) {
  const d = t.point(_b).sub(camPos).normalize()
  return Math.acos(THREE.MathUtils.clamp(d.dot(camDir), -1, 1))
}

function pickBest(camPos: THREE.Vector3, camDir: THREE.Vector3, exclude: LockTarget | null) {
  const L = CAMERA.lock
  let best: LockTarget | null = null
  let bestScore = Infinity
  for (const t of lockCandidates(_list)) {
    if (t === exclude) continue
    const d = distTo(t)
    if (d > L.range) continue
    const ang = viewAngle(t, camPos, camDir)
    if (ang > 1.6 && d > 8) continue // behind the camera and not close
    let score = ang * L.angleWeight + d / L.range
    if (!canSee(t)) score += 1.2
    if (score < bestScore) {
      bestScore = score
      best = t
    }
  }
  return best
}

/** next target to the left (dir = -1) or right (+1) of the current one, in screen terms */
function pickSide(dir: number, camPos: THREE.Vector3, right: THREE.Vector3) {
  const L = CAMERA.lock
  const cur = lock.target
  if (!cur) return null
  const curX = cur.point(_a).sub(camPos).normalize().dot(right)
  let best: LockTarget | null = null
  let bestDx = Infinity
  for (const t of lockCandidates(_list)) {
    if (t === cur || distTo(t) > L.range) continue
    const x = t.point(_a).sub(camPos).normalize().dot(right)
    const dx = (x - curX) * dir
    if (dx > 0.02 && dx < bestDx) {
      bestDx = dx
      best = t
    }
  }
  return best
}

function acquire(t: LockTarget, announce = true) {
  const fresh = lock.target === null
  lock.target = t
  lock.hiddenT = 0
  lock.lastTarget = null
  t.point(lock.raw)
  if (fresh && lock.w < 0.05) lock.point.copy(lock.raw)
  if (announce) sfx('ui', 0.5, 1.4)
}

export function release(auto: boolean) {
  if (auto && lock.target) {
    lock.lastTarget = lock.target
    lock.lastT = 0
  } else lock.lastTarget = null
  if (lock.target && !auto) sfx('uiBack', 0.35, 1.2)
  lock.target = null
}

/**
 * Per frame, before the camera is placed. camPos/camDir are last frame's camera,
 * `right` the camera's horizontal right vector.
 */
export function updateLockOn(dt: number, camPos: THREE.Vector3, camDir: THREE.Vector3, right: THREE.Vector3, active: boolean) {
  const L = CAMERA.lock
  const p = G.player as Any
  lock.switchCd = Math.max(0, lock.switchCd - dt)
  lock.lastT += dt

  if (!active || p.dead || G.mode !== 'play') {
    if (p.dead && lock.target) release(false)
  } else {
    // ---- toggle ----
    if (actions.pressed('lockOn')) {
      if (lock.target) release(false)
      else {
        const t = pickBest(camPos, camDir, null)
        if (t) acquire(t)
        else useGame.getState().toast('No target in range', undefined, 'locked')
      }
    }

    // ---- switching: keys, mouse flick, right-stick flick ----
    if (lock.target && lock.switchCd <= 0) {
      let dir = 0
      if (actions.pressed('targetPrev')) dir = -1
      if (actions.pressed('targetNext')) dir = 1
      if (Math.abs(input.mouse.dragX) > L.flickPixels) dir = Math.sign(input.mouse.dragX)
      const sx = actions.look().x
      if (lock.stickArmed && Math.abs(sx) > L.stickFlick) {
        dir = Math.sign(sx)
        lock.stickArmed = false
      }
      if (dir) {
        const t = pickSide(dir, camPos, right)
        if (t) {
          acquire(t)
          lock.switchCd = L.switchCooldown
        }
      }
    }
    if (Math.abs(actions.look().x) < 0.3) lock.stickArmed = true

    // ---- target validity ----
    const t = lock.target
    if (t) {
      if (!t.alive()) {
        // defeated: hop to the next sensible target, else release smoothly
        lock.target = null
        const next = pickBest(camPos, camDir, t)
        if (next && distTo(next) < L.range * 0.6) acquire(next, false)
      } else if (distTo(t) > L.breakRange) {
        release(true)
      } else {
        lock.visible = canSee(t)
        lock.hiddenT = lock.visible ? 0 : lock.hiddenT + dt
        if (lock.hiddenT > L.occlusionGrace) release(true)
      }
    }

    // ---- reacquire a target lost to occlusion / range ----
    const lt = lock.lastTarget
    if (!lock.target && lt) {
      if (lock.lastT > L.reacquireWindow || !lt.alive()) lock.lastTarget = null
      else if (distTo(lt) < L.range && canSee(lt)) acquire(lt, true)
    }
  }

  // ---- tracked point and blend weight ----
  const t = lock.target
  if (t) {
    t.point(_c)
    if (_c.distanceToSquared(lock.raw) > 36) lock.teleports++
    lock.raw.copy(_c)
    lock.point.lerp(lock.raw, 1 - Math.exp(-L.pointRate * dt))
    lock.sep = lock.point.distanceTo(p.pos)
    lock.w = Math.min(1, lock.w + (1 - lock.w) * (1 - Math.exp(-L.blendIn * dt)) + dt * 0.05)
  } else {
    lock.w = Math.max(0, lock.w - lock.w * (1 - Math.exp(-L.blendOut * dt)) - dt * 0.05)
  }
}

export function resetLockOn() {
  lock.target = null
  lock.lastTarget = null
  lock.w = 0
}
