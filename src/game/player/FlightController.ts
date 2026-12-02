// Flight mode (brief §9): hover, directional flight with inertia, ascend/descend,
// boost, aerial dash, flight energy, soft ceiling, take-off and landing.
import * as THREE from 'three'
import { useGame } from '../store'
import { sfx, sfxVar } from '../audio'
import { burst, ring, emit } from '../fx'
import { altitude } from '../space'
import type { MovementTuning } from './movement.config'
import type { MoveIntent } from './MovementController'

const _v = new THREE.Vector3()
const _t = new THREE.Vector3()
const _zero = new THREE.Vector3()

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type P = any

export function enterFlight(p: P, t: MovementTuning): boolean {
  if (p.flightEnergy < t.flightMinEnergy) {
    useGame.getState().toast('Not enough flight energy', 'Stand on the ground to recover it.', 'locked')
    sfx('uiBack', 0.5)
    return false
  }
  p.mode = 'flight'
  p.vUp = Math.max(p.vUp, t.flight.takeoffLift)
  p.grounded = false
  p.flightT = 0
  p.flightDashT = 0
  p.groundedFlightT = 0
  sfx('tkGrab', 0.45, 1.5)
  const feet = _v.copy(p.pos).addScaledVector(p.up, -0.8)
  ring(feet, p.up, { radius: 2.6, dur: 0.45, color: '#8f7bff', width: 0.35 })
  burst(feet, { count: 18, color: '#b9a8ff', color2: '#ffffff', speed: 4, life: 0.5, size: 0.14, upBias: 0.2, grav: 0 })
  return true
}

export function exitFlight(p: P, t: MovementTuning, landed: boolean) {
  p.mode = 'ground'
  p.flightDashT = 0
  // leaving flight in mid-air keeps one air jump so the player can recover
  p.jumpsUsed = Math.min(p.jumpsUsed, t.maxJumps - 1)
  p.flightRegenDelay = t.regenDelay
  if (landed) {
    p.landT = 0.2
    sfxVar('land', 0.5)
    burst(_v.copy(p.pos).addScaledVector(p.up, -0.8), { count: 10, color: '#efe4c8', kind: 'solid', speed: 2.5, life: 0.5, size: 0.16, grav: 2, upBias: 0.2 })
  }
}

export function updateFlight(p: P, dt: number, intent: MoveIntent, t: MovementTuning) {
  const f = t.flight
  p.flightT += dt
  p.flightDashCd = Math.max(0, p.flightDashCd - dt)

  // ---- aerial dash: tap the sprint key ----
  if (intent.tap && p.flightDashCd <= 0 && p.flightDashT <= 0) {
    if (p.flightEnergy >= f.dashCost) {
      p.flightDashDir.copy(intent.wishLen > 0.1 ? intent.wish : p.facing)
      p.flightDashUp = intent.ascend ? 0.45 : intent.descend ? -0.45 : 0
      p.flightDashT = f.dashTime
      p.flightDashCd = f.dashCooldown
      p.flightEnergy -= f.dashCost
      p.iframes = Math.max(p.iframes, 0.18)
      sfxVar('dodge', 0.7, 0.2)
      sfx('tkThrow', 0.35, 1.3)
    } else sfx('uiBack', 0.4)
  }

  const boosting = intent.sprintHeld && intent.wishLen > 0.1
  if (p.flightDashT > 0) {
    p.flightDashT -= dt
    const k = Math.max(0, p.flightDashT / f.dashTime)
    const speed = f.speed + (f.dashSpeed - f.speed) * k
    p.vel.copy(p.flightDashDir).multiplyScalar(speed)
    p.vUp = p.flightDashUp * speed
    if (Math.random() < dt * 60) emit(p.pos, _zero, '#b9a8ff', 0.35, 0.22)
  } else {
    // inertia: separate response for speeding up and slowing down
    _t.copy(intent.wish).multiplyScalar((boosting ? f.boostSpeed : f.speed) * intent.wishLen)
    const rate = _t.lengthSq() >= p.vel.lengthSq() ? f.accel : f.decel
    p.vel.lerp(_t, 1 - Math.exp(-rate * dt))
    let vt = 0
    if (intent.ascend) vt += f.climbSpeed
    if (intent.descend) vt -= f.diveSpeed
    if (!intent.ascend && !intent.descend) vt += Math.sin(p.flightT * 2.2) * f.hoverBob
    p.vUp += (vt - p.vUp) * (1 - Math.exp(-f.verticalDamping * dt))
    if (boosting && Math.random() < dt * 30) emit(_v.copy(p.pos).addScaledVector(p.up, -0.4), _zero, '#8f7bff', 0.4, 0.16)
  }

  // ---- soft ceiling ----
  const alt = altitude(p.pos)
  if (alt > f.ceiling) p.vUp = Math.min(p.vUp, -(alt - f.ceiling) * 1.5)

  // ---- energy ----
  p.flightEnergy -= (f.drainHover + (boosting ? f.drainBoost : 0)) * dt
  if (p.flightEnergy <= 0) {
    p.flightEnergy = 0
    exitFlight(p, t, false)
    useGame.getState().toast('Flight energy depleted', 'Land to recover it.', 'locked')
  }
}
