// Global time scaling for game feel: hit-stop (near-freeze for a few frames)
// and slow-motion (perfect dodge). Durations are in real seconds so the effect
// length doesn't depend on itself. Game.jsx multiplies the frame dt by step().

const s = {
  hitstop: 0,
  slowT: 0,
  slowDur: 0,
  slowScale: 1,
}

/** time scale while hit-stopped (not 0, so particles and springs still breathe) */
const HITSTOP_SCALE = 0.04

export const timeFx = {
  /** freeze for `seconds` (longest request wins) */
  hitstop(seconds: number) {
    s.hitstop = Math.max(s.hitstop, seconds)
  },
  /** slow time to `scale` for `seconds`, easing back to 1 over the last third */
  slowmo(scale: number, seconds: number) {
    s.slowScale = Math.min(s.slowT > 0 ? s.slowScale : 1, scale)
    s.slowT = Math.max(s.slowT, seconds)
    s.slowDur = Math.max(s.slowDur, seconds)
  },
  /** advance by real dt and return this frame's time scale */
  step(realDt: number) {
    let k = 1
    if (s.hitstop > 0) {
      s.hitstop -= realDt
      k = HITSTOP_SCALE
    }
    if (s.slowT > 0) {
      s.slowT -= realDt
      const tail = Math.min(1, Math.max(0, s.slowT / (s.slowDur / 3)))
      k = Math.min(k, 1 + (s.slowScale - 1) * tail)
      if (s.slowT <= 0) {
        s.slowDur = 0
        s.slowScale = 1
      }
    }
    return k
  },
  get slowed() {
    return s.slowT > 0
  },
  clear() {
    s.hitstop = 0
    s.slowT = 0
    s.slowDur = 0
    s.slowScale = 1
  },
}
