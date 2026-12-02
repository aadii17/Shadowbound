// Hitbox shapes in the attacker's local frame, tested against target hurt spheres.
// Every tested hitbox is also recorded for the debug view (toggle with `).
import * as THREE from 'three'
import type { HitboxDef } from './attacks.config'

export interface AttackFrame {
  origin: THREE.Vector3
  up: THREE.Vector3
  fwd: THREE.Vector3
  right: THREE.Vector3
}

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _c = new THREE.Vector3()
const _d = new THREE.Vector3()

export function localToWorld(f: AttackFrame, o: [number, number, number] | undefined, out: THREE.Vector3) {
  out.copy(f.origin)
  if (!o) return out
  return out.addScaledVector(f.right, o[0]).addScaledVector(f.up, o[1]).addScaledVector(f.fwd, o[2])
}

/** does the hitbox touch a sphere (centre c, radius r)? writes the contact point */
export function testHitbox(h: HitboxDef, f: AttackFrame, c: THREE.Vector3, r: number, contact: THREE.Vector3): boolean {
  if (h.shape === 'sphere') {
    const p = localToWorld(f, h.offset, _a)
    const rad = h.radius ?? 1
    if (p.distanceTo(c) > rad + r) return false
    contact.copy(c).sub(p).setLength(Math.max(0, p.distanceTo(c) - r)).add(p)
    return true
  }
  if (h.shape === 'capsule') {
    const a = localToWorld(f, h.from, _a)
    const b = localToWorld(f, h.to, _b)
    const ab = _c.copy(b).sub(a)
    const t = THREE.MathUtils.clamp(_d.copy(c).sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1)
    const q = _d.copy(a).addScaledVector(ab, t)
    if (q.distanceTo(c) > (h.radius ?? 0.5) + r) return false
    contact.copy(q).lerp(c, 0.5)
    return true
  }
  // arc: a horizontal sector (in the attacker's tangent plane) with a vertical band
  const base = localToWorld(f, h.offset, _a)
  const rel = _b.copy(c).sub(base)
  const vert = rel.dot(f.up)
  if (Math.abs(vert) > (h.height ?? 1) + r) return false
  rel.addScaledVector(f.up, -vert)
  const d = rel.length()
  const range = h.range ?? 2.5
  if (d > range + r) return false
  const arc = h.arc ?? 120
  if (arc < 360 && d > r * 0.6 + 0.35) {
    const cosHalf = Math.cos(THREE.MathUtils.degToRad(arc / 2))
    const slack = Math.min(0.5, r / d) // wide targets can be clipped at the edge
    if (rel.dot(f.fwd) / d < cosHalf - slack) return false
  }
  contact.copy(c).addScaledVector(rel, d > 1e-4 ? -Math.min(r, d) / d : 0)
  return true
}

// ---------------- debug view ----------------
export type DebugPhase = 'startup' | 'active' | 'recovery' | 'hurt' | 'player'
export interface DebugShape {
  h: HitboxDef
  origin: THREE.Vector3
  up: THREE.Vector3
  fwd: THREE.Vector3
  right: THREE.Vector3
  phase: DebugPhase
}

const pool: DebugShape[] = []
export const hitboxDebug = {
  enabled: typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('hitboxes'),
  shapes: [] as DebugShape[],
  toggle() {
    this.enabled = !this.enabled
  },
  /** called once per frame before anything records */
  begin() {
    for (const s of this.shapes) pool.push(s)
    this.shapes.length = 0
  },
  add(h: HitboxDef, f: AttackFrame, phase: DebugPhase) {
    if (!this.enabled) return
    const s = pool.pop() || { h, origin: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), phase }
    s.h = h
    s.phase = phase
    s.origin.copy(f.origin)
    s.up.copy(f.up)
    s.fwd.copy(f.fwd)
    s.right.copy(f.right)
    this.shapes.push(s)
  },
  /** hurt sphere of a target */
  sphere(center: THREE.Vector3, radius: number, phase: DebugPhase) {
    if (!this.enabled) return
    const s = pool.pop() || { h: { shape: 'sphere' }, origin: new THREE.Vector3(), up: new THREE.Vector3(), fwd: new THREE.Vector3(), right: new THREE.Vector3(), phase }
    s.h = { shape: 'sphere', radius }
    s.phase = phase
    s.origin.copy(center)
    s.up.set(0, 1, 0)
    s.fwd.set(0, 0, 1)
    s.right.set(1, 0, 0)
    this.shapes.push(s)
  },
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (import.meta.env && import.meta.env.DEV) (window as any).__hbx = hitboxDebug
