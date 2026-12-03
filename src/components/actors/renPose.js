// Named poses for Ren rigs driven by AI (the boss and its shades). Same driver
// conventions as Player.jsx: "arm R" is the sword arm (Ren's left bones).
import { poseBone } from './renRig'

const D = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))

export function makePoseState() {
  return { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: 0.12, armRz: -0.12, foreR: -0.25, torsoX: 0, torsoY: 0, headX: 0, knee: 0.05, drop: 0, tilt: 0, spin: 0, phase: 0 }
}

/** target driver values for a named pose; t is 0..1 progress (or seconds for looping states) */
export function poseTargets(name, t, time, speed = 0) {
  const g = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: 0.12, armRz: -0.12, foreR: -0.25, torsoX: Math.sin(time * 2) * 0.02, torsoY: 0, headX: 0, knee: 0.08, drop: 0, tilt: 0, spin: 0 }
  const e = 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
  switch (name) {
    case 'stance':
      // guarded stance: sword low and forward, weight on the back foot
      Object.assign(g, { armRx: -0.55, armRz: 0.25, foreR: -0.6, armLx: -0.25, armLz: 0.35, torsoY: 0.25, knee: 0.3, legL: -0.2, legR: 0.25, drop: 0.06 })
      break
    case 'run': {
      const ph = time * 9
      const amp = 0.8
      Object.assign(g, { legL: Math.sin(ph) * amp, legR: -Math.sin(ph) * amp, armLx: -Math.sin(ph) * 0.6, armRx: -0.4, armRz: 0.2, foreR: -0.5, torsoX: 0.22, knee: 0.35 })
      break
    }
    case 'intro':
      // draws the blade slowly, then settles into stance
      Object.assign(g, { armRx: -0.55 - Math.sin(Math.min(1, t / 2) * Math.PI) * 1.2, armRz: 0.25, foreR: -0.6, torsoY: 0.25, knee: 0.25, headX: -0.08 })
      break
    case 'slashR':
      Object.assign(g, { armRx: -1.3, armRz: -1.3 + e * 2.4, torsoY: 0.7 - e * 1.3, knee: 0.35, legL: -0.3, legR: 0.35, drop: 0.05 })
      break
    case 'slashL':
      Object.assign(g, { armRx: -1.3, armRz: 1.1 - e * 2.4, torsoY: -0.6 + e * 1.2, knee: 0.35, legL: 0.3, legR: -0.3, drop: 0.05 })
      break
    case 'crouch':
      Object.assign(g, { armRx: -0.3, armRz: -0.9, foreR: -0.4, armLx: 0.4, armLz: 0.6, torsoX: 0.45 * e, knee: 0.4 + e * 0.9, legL: -0.5 * e, legR: 0.5 * e, drop: 0.32 * e, headX: -0.2 * e })
      break
    case 'dash':
      Object.assign(g, { armRx: 0.6, armRz: -1.0, foreR: -0.1, armLx: 0.7, armLz: 0.5, torsoX: 0.65, knee: 0.6, legL: -0.9, legR: 0.6, drop: 0.2, tilt: 0.25 })
      break
    case 'cast':
      Object.assign(g, { armLx: -2.4 * e, armLz: 0.2, armRx: -0.5, armRz: 0.3, foreR: -0.6, torsoX: -0.1, headX: -0.15, knee: 0.2 })
      break
    case 'aerial':
      Object.assign(g, { armRx: -2.6, armRz: -0.2, armLx: -0.4, armLz: 0.8, legL: -0.9, legR: -0.5, knee: 1.0, torsoX: 0.2 })
      break
    case 'slam':
      Object.assign(g, { armRx: -2.9, armRz: -0.1, legL: -0.7, legR: -0.4, knee: 0.9, torsoX: 0.35, tilt: 0.4 })
      break
    case 'guard':
      Object.assign(g, { armRx: -0.75, armRz: 0.45, foreR: -1.35, armLx: -0.6, armLz: 0.45, torsoX: 0.12, knee: 0.4, drop: 0.05 })
      break
    case 'recover':
      // winded after a committed move: the punish window reads in the body
      Object.assign(g, { armRx: -0.1, armRz: -0.5, armLx: 0.2, armLz: 0.5, torsoX: 0.45, headX: 0.25, knee: 0.45, drop: 0.12 })
      break
    case 'stagger':
      Object.assign(g, { torsoX: -0.4 + Math.sin(time * 18) * 0.04, headX: -0.35, armLz: 1.0, armRz: -1.0, armRx: 0.3, knee: 0.5, drop: 0.1 })
      break
    case 'phase':
      Object.assign(g, { armLx: -0.9, armLz: 1.1, armRx: -0.9, armRz: -1.1, torsoX: -0.3, headX: -0.4, knee: 0.3 })
      break
    case 'ultimate':
      Object.assign(g, { armRx: -2.9 * e, armRz: -0.15, armLx: -2.6 * e, armLz: 0.25, headX: -0.5 * e, torsoX: -0.25 * e, legL: -0.3, legR: 0.2, knee: 0.4 })
      break
    case 'defeat': {
      const k = Math.min(1, t / 1.2)
      Object.assign(g, { knee: 0.2 + k * 1.6, legL: -k * 1.3, legR: k * 0.2, drop: k * 0.55, torsoX: k * 0.55, headX: k * 0.4, armRx: -0.2, armRz: -0.9 * k, armLz: 0.5 })
      break
    }
    default:
      break
  }
  return g
}

/** damp the pose state toward the targets and retarget onto the skeleton */
export function applyPose(rig, c, target, dt, fast = false) {
  const k = fast ? 30 : 12
  for (const key of Object.keys(target)) c[key] = D(c[key] ?? 0, target[key], key === 'armRz' || key === 'torsoY' ? (fast ? 40 : 14) : k, dt)
  poseBone(rig, 'thigh_R', c.legL, 0, 0)
  poseBone(rig, 'thigh_L', c.legR, 0, 0)
  poseBone(rig, 'shin_R', Math.max(0, c.legL) * 1.1 + c.knee, 0, 0)
  poseBone(rig, 'shin_L', Math.max(0, c.legR) * 1.1 + c.knee, 0, 0)
  poseBone(rig, 'foot_R', -Math.max(0, c.legL) * 0.4 - c.knee * 0.3, 0, 0)
  poseBone(rig, 'foot_L', -Math.max(0, c.legR) * 0.4 - c.knee * 0.3, 0, 0)
  poseBone(rig, 'upper_arm_R', c.armLx, 0, c.armLz - 0.12)
  poseBone(rig, 'upper_arm_L', c.armRx, 0, c.armRz + 0.12)
  poseBone(rig, 'forearm_L', c.foreR, 0, 0)
  poseBone(rig, 'forearm_R', -0.15, 0, 0)
  poseBone(rig, 'spine', c.torsoX * 0.5, c.torsoY * 0.5, 0)
  poseBone(rig, 'chest', c.torsoX * 0.5, c.torsoY * 0.5, 0)
  poseBone(rig, 'neck', c.headX * 0.3, 0, 0)
  poseBone(rig, 'head', c.headX * 0.7, 0, 0)
}
