// Readable attack telegraphs (brief §15): ground decals that fill up until the
// hit lands, plus an audio cue. Rendered by components/arena/ForgottenShrine.jsx.
import * as THREE from 'three'
import { sfx } from '../audio'

export type TelegraphKind = 'circle' | 'line' | 'ring' | 'dome'

export interface Telegraph {
  id: number
  kind: TelegraphKind
  pos: THREE.Vector3
  /** for lines: unit direction on the ground */
  dir: THREE.Vector3
  radius: number
  length: number
  width: number
  t: number
  dur: number
  color: THREE.Color
  /** follow this point while charging (e.g. snares tracking the player) */
  follow?: () => THREE.Vector3 | null
  /** stop following this long before it fires, so it stays dodgeable */
  lockBefore: number
  done: boolean
}

export interface TelegraphOpts {
  dir?: THREE.Vector3
  radius?: number
  length?: number
  width?: number
  dur?: number
  color?: THREE.ColorRepresentation
  follow?: () => THREE.Vector3 | null
  lockBefore?: number
  /** play the audio cue (default true) */
  cue?: boolean
}

let nextId = 1
export const telegraphs: Telegraph[] = []

export function telegraph(kind: TelegraphKind, pos: THREE.Vector3, opts: TelegraphOpts = {}) {
  const t: Telegraph = {
    id: nextId++,
    kind,
    pos: pos.clone(),
    dir: (opts.dir || new THREE.Vector3(0, 0, 1)).clone().normalize(),
    radius: opts.radius ?? 2,
    length: opts.length ?? 6,
    width: opts.width ?? 1.6,
    t: 0,
    dur: opts.dur ?? 0.8,
    color: new THREE.Color(opts.color ?? '#b65cff'),
    follow: opts.follow,
    lockBefore: opts.lockBefore ?? 0.35,
    done: false,
  }
  telegraphs.push(t)
  // audio cue placeholder: rising ping (low and long for the ultimate)
  if (opts.cue !== false) sfx('tkGrab', 0.35, kind === 'dome' ? 0.6 : 1.8)
  return t
}

export function updateTelegraphs(dt: number) {
  for (const t of telegraphs) {
    t.t += dt
    if (t.follow && t.dur - t.t > t.lockBefore) {
      const p = t.follow()
      if (p) t.pos.lerp(p, 1 - Math.exp(-8 * dt))
    }
    if (t.t >= t.dur + 0.12) t.done = true
  }
  for (let i = telegraphs.length - 1; i >= 0; i--) if (telegraphs[i].done) telegraphs.splice(i, 1)
}

export function clearTelegraphs() {
  telegraphs.length = 0
}

/** is a ground point inside a telegraph's shape (xz test in a flat arena) */
export function insideTelegraph(t: Telegraph, p: THREE.Vector3, margin = 0) {
  const dx = p.x - t.pos.x
  const dz = p.z - t.pos.z
  if (t.kind === 'line') {
    const along = dx * t.dir.x + dz * t.dir.z
    const side = Math.abs(dx * t.dir.z - dz * t.dir.x)
    return along >= -margin && along <= t.length + margin && side <= t.width / 2 + margin
  }
  const d = Math.hypot(dx, dz)
  if (t.kind === 'ring') return Math.abs(d - t.radius) < t.width / 2 + margin
  return d <= t.radius + margin
}
