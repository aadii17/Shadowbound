// Shared locomotion (brief §9). Ground: walk / run / sprint, jump + double jump
// with coyote time and an input buffer. Flight is delegated to FlightController.
// The Rapier kinematic character controller moves the capsule in both modes.
import * as THREE from 'three'
import { G } from '../world'
import { R, WATER_H, projectTangent, quatFromUpForward } from '../math'
import { heightAt, surfacePoint } from '../terrain'
import { sfxVar } from '../audio'
import { burst, ring } from '../fx'
import { getUp, space } from '../space'
import { MOVEMENT, DEFAULT_CHARACTER, type MovementTuning } from './movement.config'
import { enterFlight, exitFlight, updateFlight } from './FlightController'

export interface MoveIntent {
  /** desired direction on the tangent plane (unit, or zero) and its strength 0..1 */
  wish: THREE.Vector3
  wishLen: number
  /** sprint key held past the tap threshold */
  sprintHeld: boolean
  /** sprint key tapped this frame (dodge on the ground, aerial dash in flight) */
  tap: boolean
  jumpPressed: boolean
  ascend: boolean
  descend: boolean
  flightToggle: boolean
  blocked: boolean
}

const _tmp = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _q = new THREE.Quaternion()

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type P = any

export function movementTuning(): MovementTuning {
  return MOVEMENT[(G.player as P).character || DEFAULT_CHARACTER]
}

function groundVelocity(p: P, dt: number, intent: MoveIntent, t: MovementTuning) {
  let target = intent.sprintHeld && intent.wishLen > 0.1 ? t.sprint : t.walk
  if (p.inWater) target *= t.waterMul
  let accel = p.grounded ? t.groundAccel : t.airAccel
  if (p.action === 'attack') target = p.attackMove ?? 1.2
  if (p.action === 'charge') target = 2.0
  if (p.guarding) target = Math.min(target, 2)
  if (p.action === 'guardBreak') target = 0
  if (p.snaredT > 0) target = 0
  if (p.slowT > 0) target *= 0.65
  if (p.holding) target = Math.min(target, 4.2)
  if (p.hurtT > 0) {
    target = 0
    accel = 3
  }
  if (p.action === 'dodge') {
    const k = 1 - p.actionT / 0.42
    p.vel.copy(p.dodgeDir).multiplyScalar(5 + 10 * k)
  } else {
    _tmp.copy(intent.wish).multiplyScalar(target * intent.wishLen)
    p.vel.lerp(_tmp, 1 - Math.exp(-accel * dt))
  }

  // ---- jump, coyote time, input buffer, double jump ----
  if (!intent.blocked && intent.jumpPressed) p.jumpBuf = t.jumpBuffer
  const canAct = p.action !== 'dodge' && p.hurtT <= 0 && p.action !== 'guardBreak' && !(p.snaredT > 0)
  if (p.jumpBuf > 0 && canAct) {
    const onGround = p.grounded || p.airT < t.coyoteTime
    if (onGround && p.jumpsUsed === 0) {
      p.vUp = p.inWater ? t.jumpSpeed * 0.8 : t.jumpSpeed
      p.jumpsUsed = 1
      p.jumpBuf = 0
      p.grounded = false
      p.airT = t.coyoteTime + 0.01
      sfxVar('jump', 0.5)
    } else if (!onGround && p.jumpsUsed < t.maxJumps) {
      // walking off a ledge spends the ground jump, leaving one air jump
      p.jumpsUsed = Math.max(p.jumpsUsed, 1) + 1
      p.vUp = t.doubleJumpSpeed
      p.jumpBuf = 0
      sfxVar('jump', 0.55, 0.15)
      const feet = _tmp.copy(p.pos).addScaledVector(p.up, -0.8)
      ring(feet, p.up, { radius: 1.6, dur: 0.35, color: '#b9a8ff', width: 0.3 })
      burst(feet, { count: 10, color: '#d8ccff', speed: 3, life: 0.4, size: 0.12, upBias: -0.3, grav: 0 })
    }
  }
  if (!p.grounded) p.vUp -= t.gravity * (p.gravityScale ?? 1) * dt
  p.vUp = Math.max(p.vUp, -t.maxFall)
}

function updateFacing(p: P, dt: number, t: MovementTuning, aimDir: THREE.Vector3) {
  if (p.castT > 0 || p.holding) {
    p.facing.lerp(aimDir, 1 - Math.exp(-14 * dt))
  } else if (p.action === 'attack' || p.action === 'charge' || p.guarding) {
    /* facing set by melee lock */
  } else if (p.vel.lengthSq() > 0.5 && !p.dead) {
    _tmp.copy(p.vel).normalize()
    p.facing.lerp(_tmp, 1 - Math.exp(-(p.mode === 'flight' ? t.turnRate * 0.6 : t.turnRate) * dt))
  } else if (p.mode === 'flight') {
    _tmp.copy(G.cam.viewF)
    p.facing.lerp(_tmp, 1 - Math.exp(-2 * dt))
  }
  projectTangent(p.facing, p.up)
  if (p.facing.lengthSq() < 1e-4) p.facing.copy(G.cam.viewF)
  p.facing.normalize()
}

/** one frame of locomotion; call after combat actions have been resolved */
export function updateMovement(dt: number, intent: MoveIntent, aimDir: THREE.Vector3) {
  const p = G.player as P
  const phys = G.phys as P
  const t = movementTuning()

  // ---- flight toggle ----
  if (intent.flightToggle && !intent.blocked) {
    if (p.mode === 'flight') exitFlight(p, t, false)
    else if (p.action !== 'dodge' && p.hurtT <= 0 && !p.dead) enterFlight(p, t)
  }
  if (p.dead && p.mode === 'flight') exitFlight(p, t, false)

  if (p.mode === 'flight') updateFlight(p, dt, intent, t)
  else groundVelocity(p, dt, intent, t)
  projectTangent(p.vel, p.up)
  updateFacing(p, dt, t, aimDir)

  // ---- character controller ----
  const ctl = phys.controller
  ctl.setUp({ x: p.up.x, y: p.up.y, z: p.up.z })
  const wantSnap = p.mode !== 'flight'
  if (wantSnap !== p.snapOn) {
    if (wantSnap) {
      ctl.enableSnapToGround(0.45)
      ctl.enableAutostep(0.38, 0.25, false)
    } else {
      ctl.disableSnapToGround()
      ctl.disableAutostep()
    }
    p.snapOn = wantSnap
  }
  const desired = {
    x: (p.vel.x + p.up.x * p.vUp) * dt,
    y: (p.vel.y + p.up.y * p.vUp) * dt,
    z: (p.vel.z + p.up.z * p.vUp) * dt,
  }
  const held = p.holding && p.holding.body ? p.holding.body.handle : -1
  ctl.computeColliderMovement(phys.collider, desired, phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, (col: P) => {
    const parent = col.parent()
    return !(parent && parent.handle === held)
  })
  const mv = ctl.computedMovement()
  const wasGrounded = p.grounded
  const prevVUp = p.vUp
  p.grounded = ctl.computedGrounded()
  p.pos.x += mv.x
  p.pos.y += mv.y
  p.pos.z += mv.z
  const upMove = mv.x * p.up.x + mv.y * p.up.y + mv.z * p.up.z
  if (p.vUp > 0 && upMove < p.vUp * dt * 0.3) p.vUp = Math.min(p.vUp, 0) // head bump

  if (p.mode === 'flight') {
    // touching down while not climbing lands the player
    if (p.grounded && p.vUp <= 0.5 && !intent.ascend) {
      p.groundedFlightT += dt
      if (p.groundedFlightT >= 0.1) exitFlight(p, t, true)
    } else p.groundedFlightT = 0
    p.airT = 0
  } else if (p.grounded && p.vUp <= 0) {
    if (!wasGrounded && p.airT > 0.3) {
      p.landT = prevVUp < -14 ? 0.28 : 0.16
      sfxVar('land', prevVUp < -14 ? 0.7 : 0.4)
      burst(_tmp.copy(p.pos).addScaledVector(p.up, -0.8), { count: prevVUp < -14 ? 12 : 6, color: '#efe4c8', kind: 'solid', speed: 2.5, life: 0.5, size: 0.16, grav: 2, upBias: 0.2 })
    }
    p.vUp = -1.5
    p.airT = 0
    p.jumpsUsed = 0
  } else {
    p.airT += dt
  }

  // ---- flight energy regenerates on the ground ----
  if (p.mode !== 'flight' && p.grounded) {
    p.flightRegenDelay = Math.max(0, p.flightRegenDelay - dt)
    if (p.flightRegenDelay <= 0) p.flightEnergy = Math.min(t.flightEnergyMax, p.flightEnergy + t.flightRegen * dt)
  }
  p.flightEnergyMax = t.flightEnergyMax

  // ---- safety: fell into the planet / flew off (or out of an arena) ----
  _dir.copy(p.pos).normalize()
  const inArena = space.mode === 'arena'
  const groundH = inArena ? 0 : heightAt(_dir)
  const r = p.pos.length()
  if (inArena) {
    if (p.pos.y < space.arenaGroundY - 15) {
      p.pos.copy(space.arenaSpawn)
      p.vUp = 0
      p.vel.set(0, 0, 0)
      if (p.mode === 'flight') exitFlight(p, t, false)
      phys.body.setTranslation(p.pos, true)
    }
  } else if (r < R + groundH - 2.5 || r > R + 120) {
    surfacePoint(_dir, 2, p.pos)
    p.vUp = 0
    if (p.mode === 'flight') exitFlight(p, t, false)
    phys.body.setTranslation(p.pos, true)
  }
  getUp(p.pos, p.up)
  p.inWater = !inArena && p.mode !== 'flight' && groundH < WATER_H - 0.15 && r - R < WATER_H + 0.9

  phys.body.setNextKinematicTranslation(p.pos)
  quatFromUpForward(p.up, p.facing, _q)
  phys.body.setNextKinematicRotation(_q)

  // ---- footsteps ----
  p.speed = p.vel.length()
  if (p.grounded && p.mode !== 'flight' && p.speed > 1 && p.action !== 'dodge') {
    p.stepPhase += p.speed * dt * 1.15
    p.stepAcc += p.speed * dt
    if (p.stepAcc > (intent.sprintHeld ? 2.1 : 1.6)) {
      p.stepAcc = 0
      if (p.inWater) {
        sfxVar('splash', 0.35, 0.2)
        burst(_tmp.copy(p.pos).addScaledVector(p.up, -0.6), { count: 6, color: '#cdf3ff', speed: 2.5, life: 0.45, size: 0.12, grav: 8, upBias: 1 })
      } else sfxVar('step', 0.22, 0.25)
    }
  } else p.stepPhase += dt * 0.5

  p.smooth.lerp(p.pos, 1 - Math.exp(-18 * dt))
}
