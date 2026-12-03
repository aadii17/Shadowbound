// Third-person camera (brief §10): mouse/stick orbit with damping and zoom,
// sphere-cast collision, lock-on framing that blends in and out, overhead-safe
// orientation, shake and FOV punch. Also drives the lock-on HUD indicator.
import * as THREE from 'three'
import { G } from '../world'
import { useGame } from '../store'
import { input } from '../input'
import { actions } from '../input/actions'
import { projectTangent, clamp } from '../math'
import { CAMERA } from './camera.config'
import { getUp } from '../space'
import { lock, updateLockOn } from './lockOn'
import { sampleCameraFx, type ShakeSample } from './cameraFx'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

const _camPos = new THREE.Vector3()
const _head = new THREE.Vector3()
const _pivot = new THREE.Vector3()
const _desired = new THREE.Vector3()
const _freeLook = new THREE.Vector3()
const _lockLook = new THREE.Vector3()
const _look = new THREE.Vector3()
const _menuPos = new THREE.Vector3()
const _menuTarget = new THREE.Vector3()
const _up = new THREE.Vector3()
const _camUp = new THREE.Vector3()
const _seg = new THREE.Vector3()
const _tmp = new THREE.Vector3()
const _h = new THREE.Vector3()
const _x = new THREE.Vector3()
const _y = new THREE.Vector3()
const _z = new THREE.Vector3()
const _m = new THREE.Matrix4()
const _qRoll = new THREE.Quaternion()
const _camDir = new THREE.Vector3()
const _proj = new THREE.Vector3()
const _fx: ShakeSample = { x: 0, y: 0, roll: 0, fov: 0 }
const IDENT = { x: 0, y: 0, z: 0, w: 1 }
let probe: Any = null

/** DOM nodes for the lock-on reticle / off-screen arrow (set by ui/LockIndicator) */
export const lockHud: { root: HTMLElement | null; reticle: HTMLElement | null; arrow: HTMLElement | null } = { root: null, reticle: null, arrow: null }

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2
  while (a < -Math.PI) a += Math.PI * 2
  return a
}

/**
 * Sweep a sphere from `from` along `dir` (unit). Returns the free distance.
 * Static and kinematic geometry only; dynamic props and sensors are ignored.
 */
function sphereCast(from: THREE.Vector3, dir: THREE.Vector3, maxDist: number) {
  const phys = G.phys as Any
  if (!phys.world || !phys.rapier) return maxDist
  const C = CAMERA.collision
  if (!probe) probe = new phys.rapier.Ball(C.probeRadius)
  const flags = phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS | phys.rapier.QueryFilterFlags.EXCLUDE_DYNAMIC
  const hit = phys.world.castShape(from, IDENT, dir, probe, 0, maxDist, true, flags, undefined, undefined, phys.body || undefined)
  if (!hit) return maxDist
  return Math.max(0, hit.time_of_impact - C.skin)
}

/** camera orientation from a look direction and a stable horizontal right vector (no flips overhead) */
function orient(camera: THREE.PerspectiveCamera, forward: THREE.Vector3, right: THREE.Vector3, up: THREE.Vector3, roll: number) {
  _z.copy(forward).negate()
  _x.copy(right).addScaledVector(_z, -right.dot(_z))
  if (_x.lengthSq() < 1e-6) _x.crossVectors(up, _z)
  _x.normalize()
  _y.crossVectors(_z, _x).normalize()
  _m.makeBasis(_x, _y, _z)
  camera.quaternion.setFromRotationMatrix(_m)
  if (roll) camera.quaternion.multiply(_qRoll.setFromAxisAngle(_tmp.set(0, 0, 1), roll))
}

export function updateCamera(dt: number, camera: THREE.PerspectiveCamera, realDt = dt) {
  const F = CAMERA.free
  const L = CAMERA.lock
  const c = G.cam as Any
  const p = G.player as Any
  const st = useGame.getState() as Any
  const up = getUp(p.smooth, _up)
  projectTangent(c.fwd, up).normalize()
  if (!c.curDist) c.curDist = c.dist
  const active = !st.paused && (st.screen === 'play' || st.screen === 'dead' || st.screen === 'victory') && !st.dialog
  const sens = st.settings.camSpeed || 1

  // ---- lock-on state (uses last frame's camera) ----
  camera.getWorldDirection(_camDir)
  updateLockOn(dt, camera.position, _camDir, c.right, active && st.screen === 'play')
  const w = lock.w
  const ws = w * w * (3 - 2 * w)
  const locked = !!lock.target

  if (active) {
    // manual look is suppressed while locked; drag / stick flicks switch target instead
    const manual = locked ? 0 : 1 - ws
    c.yaw -= input.mouse.lookX * F.mouseYaw * sens * manual
    c.pitch = clamp(c.pitch + input.mouse.lookY * F.mousePitch * sens * manual, F.pitchMin, F.pitchMax)
    if (!locked) {
      if (actions.held('camLeft')) c.yaw += F.keyYaw * sens * dt
      if (actions.held('camRight')) c.yaw -= F.keyYaw * sens * dt
      const look = actions.look()
      if (look.x || look.y) {
        c.yaw -= look.x * F.stickYaw * sens * dt
        c.pitch = clamp(c.pitch + look.y * F.stickPitch * sens * dt, F.pitchMin, F.pitchMax)
        input.mouse.lastLook = performance.now()
      }
    }
    if (input.mouse.wheel && !p.holding) c.dist = clamp(c.dist + input.mouse.wheel * F.zoomStep, F.distMin, F.distMax)

    // auto-follow: swing gently behind the player while walking (free camera only)
    const idle = performance.now() - input.mouse.lastLook > F.autoFollowDelay * 1000
    const sp = p.vel.length()
    if (!locked && w < 0.05 && idle && sp > 2 && p.action !== 'dodge') {
      const vf = _seg.copy(p.vel).normalize()
      const vfCur = _look.copy(c.fwd).applyAxisAngle(up, c.yaw)
      const ang = Math.atan2(_desired.crossVectors(vfCur, vf).dot(up), vfCur.dot(vf))
      if (Math.abs(ang) < 2.2) c.yaw += ang * Math.min(1, dt * F.autoFollowRate * (sp / 9))
    }
  }

  // ---- lock-on framing: steer yaw / pitch toward the target ----
  _head.copy(p.smooth).addScaledVector(up, F.pivotHeight)
  let lockDist = c.dist
  if (w > 0.001) {
    const d = _tmp.copy(lock.point).sub(_head)
    const vert = d.dot(up)
    _h.copy(d).addScaledVector(up, -vert)
    const hl = _h.length()
    const elev = Math.atan2(vert, Math.max(hl, 0.001))
    if (hl > 1e-3) {
      _h.divideScalar(hl)
      const yawT = Math.atan2(_seg.crossVectors(c.fwd, _h).dot(up), c.fwd.dot(_h))
      // fade yaw tracking as the target goes overhead (or underfoot) so the view never whips round
      const k = 1 - THREE.MathUtils.smoothstep(Math.abs(elev), L.overheadFadeStart, L.overheadFadeEnd)
      const step = wrapAngle(yawT - c.yaw) * (1 - Math.exp(-L.yawRate * k * ws * dt))
      c.yaw += clamp(step, -L.maxYawSpeed * dt, L.maxYawSpeed * dt)
    }
    const pitchT = clamp(L.pitchBase - elev * L.pitchFromElevation, L.pitchMin, L.pitchMax)
    c.pitch += (pitchT - c.pitch) * (1 - Math.exp(-L.pitchRate * ws * dt))
    lockDist = Math.min(L.distMax, L.dist + lock.sep * L.distPerMeter)
  }
  // lock pitch range is wider; settle back into the free range as the lock fades
  c.pitch = clamp(c.pitch, THREE.MathUtils.lerp(F.pitchMin, L.pitchMin, ws), THREE.MathUtils.lerp(F.pitchMax, L.pitchMax, ws))
  c.yaw = wrapAngle(c.yaw)

  c.viewF.copy(c.fwd).applyAxisAngle(up, c.yaw).normalize()
  c.right.crossVectors(c.viewF, up).normalize()

  // ---- collision: shoulder offset, then the boom, both sphere-cast ----
  const playing = G.mode === 'play'
  const shoulder = playing ? Math.min(F.shoulder, sphereCast(_head, c.right, F.shoulder)) : F.shoulder
  _pivot.copy(_head).addScaledVector(c.right, shoulder)
  const cp = Math.cos(c.pitch)
  const sp2 = Math.sin(c.pitch)
  const dist = THREE.MathUtils.lerp(c.dist, lockDist, ws)
  _seg.copy(c.viewF).multiplyScalar(-cp).addScaledVector(up, sp2).normalize()
  let want = dist
  if (playing) want = Math.max(CAMERA.collision.minDist, sphereCast(_pivot, _seg, dist))
  c.curDist = want < c.curDist ? want : c.curDist + (want - c.curDist) * Math.min(1, dt * F.recoverRate)
  _desired.copy(_pivot).addScaledVector(_seg, c.curDist)

  // ---- look point: free = ahead of the player, lock = between player and target ----
  _freeLook.copy(_pivot).addScaledVector(c.viewF, 6).addScaledVector(up, -0.15)
  if (w > 0.001) {
    // aim in angle space: turn from "toward the player" toward "toward the target",
    // but never so far that the player leaves the frame (the edge arrow covers the rest)
    const dP = _lockLook.copy(_pivot).sub(_desired).normalize()
    const dT = _h.copy(lock.point).sub(_desired).normalize()
    const cosA = clamp(dP.dot(dT), -1, 1)
    const halfV = THREE.MathUtils.degToRad(camera.fov) / 2
    const phi = Math.min(Math.acos(cosA) * L.lookBias, halfV * L.keepPlayerInFrame)
    dT.addScaledVector(dP, -cosA)
    if (dT.lengthSq() > 1e-8) dT.normalize()
    dP.multiplyScalar(Math.cos(phi)).addScaledVector(dT, Math.sin(phi))
    const dir = _tmp.copy(_freeLook).sub(_desired).normalize().lerp(dP, ws).normalize()
    _look.copy(_desired).addScaledVector(dir, 8)
  } else _look.copy(_freeLook)
  c.lookDir = _seg.copy(_look).sub(_desired).normalize().clone()

  // ---- menu fly-in blend ----
  if (G.mode === 'menu') c.blend = 0
  else c.blend = Math.min(1, c.blend + Math.min(realDt, 0.1) * 0.5)
  const t = c.blend
  const e = t * t * (3 - 2 * t)
  const ang = G.time * 0.05
  _menuPos.set(Math.cos(ang) * 200, 70, Math.sin(ang) * 200)
  _menuTarget.set(0, 10, 0)
  _camPos.copy(_menuPos).lerp(_desired, e)
  if (e > 0 && e < 1) _camPos.addScaledVector(up, Math.sin(e * Math.PI) * 25)

  // ---- shake + FOV punch (real time, so hit-stop doesn't freeze them) ----
  const intensity = st.settings.shake === false ? 0 : st.settings.shakeIntensity ?? 1
  sampleCameraFx(st.paused ? 0 : realDt, intensity, _fx)
  camera.position.copy(_camPos)
  if (e >= 1) {
    _camPos.addScaledVector(c.right, _fx.x).addScaledVector(up, _fx.y)
    camera.position.copy(_camPos)
    orient(camera, _seg.copy(_look).sub(_camPos).normalize(), c.right, up, _fx.roll)
  } else {
    _camUp.set(0, 1, 0).lerp(up, e).normalize()
    camera.up.copy(_camUp)
    camera.lookAt(_menuTarget.lerp(_look, e))
  }

  // ---- FOV: widen at long lock range, plus punch ----
  const widen = clamp((lock.sep - L.fovFrom) / (L.fovTo - L.fovFrom), 0, 1) * L.fovWiden * ws
  const fov = THREE.MathUtils.lerp(38, F.fov + widen, e) + _fx.fov * e
  if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== 0.2) {
    camera.fov = fov
    camera.near = 0.2
    camera.far = 1200
    camera.updateProjectionMatrix()
  }
  camera.updateMatrixWorld()
  updateLockHud(camera)
  return { up, e }
}

/** reticle on the target when visible on screen, edge arrow when it isn't */
function updateLockHud(camera: THREE.PerspectiveCamera) {
  const { root, reticle, arrow } = lockHud
  if (!root || !reticle || !arrow) return
  const tgt = lock.target
  if (!tgt || G.mode !== 'play') {
    root.style.opacity = '0'
    return
  }
  root.style.opacity = String(Math.min(1, lock.w * 1.5))
  root.classList.toggle('lost', !lock.visible)
  const W = window.innerWidth
  const H = window.innerHeight
  _proj.copy(lock.raw).project(camera)
  const behind = _camDir.copy(lock.raw).sub(camera.position).dot(camera.getWorldDirection(_tmp)) < 0
  const onScreen = !behind && Math.abs(_proj.x) < 0.95 && Math.abs(_proj.y) < 0.92
  if (onScreen) {
    reticle.style.display = 'block'
    arrow.style.display = 'none'
    reticle.style.transform = `translate(${((_proj.x + 1) / 2) * W}px, ${((1 - _proj.y) / 2) * H}px) translate(-50%, -50%)`
  } else {
    reticle.style.display = 'none'
    arrow.style.display = 'block'
    let x = _proj.x
    let y = _proj.y
    if (behind) {
      x = -x
      y = -y
    }
    const a = Math.atan2(y, x)
    const m = 0.88
    const s = Math.min(m / Math.max(Math.abs(Math.cos(a)), 1e-3), m / Math.max(Math.abs(Math.sin(a)), 1e-3))
    const ex = ((Math.cos(a) * s + 1) / 2) * W
    const ey = ((1 - Math.sin(a) * s) / 2) * H
    arrow.style.transform = `translate(${ex}px, ${ey}px) translate(-50%, -50%) rotate(${-a}rad)`
  }
}
