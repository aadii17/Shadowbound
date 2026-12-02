// Camera shake + FOV punch API for combat feedback (brief §10, §11).
//
//   cameraFx.shake(0.4)            // add trauma 0..1 (shake grows with trauma²)
//   cameraFx.fovPunch(6, 0.25)     // +6° FOV kick that eases back over 0.25 s
//
// Intensity follows settings.shakeIntensity (0 disables both effects).
import { CAMERA } from './camera.config'

const state = {
  trauma: 0,
  t: 0,
  kick: 0,
  kickT: 0,
  kickDur: 0,
  ca: 0,
}

export const cameraFx = {
  /** add trauma (0..1). Several small hits stack up to 1. */
  shake(amount: number) {
    state.trauma = Math.min(1, state.trauma + Math.max(0, amount))
  },
  /** big-hit impact: drives chromatic aberration in the High post stack (0..1) */
  impact(amount: number) {
    state.ca = Math.min(1, Math.max(state.ca, amount))
  },
  /** current chromatic-aberration strength 0..1 */
  caAmount() {
    return state.ca
  },
  /** temporary field-of-view kick in degrees (negative narrows) */
  fovPunch(degrees: number, duration = 0.25) {
    if (Math.abs(degrees) < Math.abs(state.kick * this.kickFactor())) return
    state.kick = degrees
    state.kickT = 0
    state.kickDur = Math.max(0.05, duration)
  },
  kickFactor() {
    return state.kickDur > 0 ? Math.pow(1 - Math.min(1, state.kickT / state.kickDur), 2) : 0
  },
  get trauma() {
    return state.trauma
  },
  reset() {
    state.trauma = 0
    state.kick = 0
    state.kickDur = 0
    state.ca = 0
  },
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (import.meta.env && import.meta.env.DEV) (window as any).__camFx = cameraFx

// smooth pseudo-noise: three incommensurate sines per channel
function noise(t: number, seed: number) {
  return (Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 4.13 + seed * 2.9) * 0.2)
}

export interface ShakeSample {
  x: number
  y: number
  roll: number
  fov: number
}

/** advance the effects by real (unscaled) time and return this frame's offsets */
export function sampleCameraFx(realDt: number, intensity: number, out: ShakeSample): ShakeSample {
  const s = CAMERA.shake
  // cap the step so a long frame doesn't swallow the whole effect
  realDt = Math.min(realDt, 1 / 20)
  state.t += realDt
  state.trauma = Math.max(0, state.trauma - s.decay * realDt)
  state.kickT += realDt
  state.ca = Math.max(0, state.ca - realDt * 4)
  const k = state.trauma * state.trauma * intensity
  const ph = state.t * s.freq
  out.x = noise(ph, 1.3) * s.maxOffset * k
  out.y = noise(ph, 7.1) * s.maxOffset * k
  out.roll = noise(ph, 4.7) * s.maxRoll * k
  out.fov = state.kick * cameraFx.kickFactor() * Math.min(1, intensity)
  return out
}
