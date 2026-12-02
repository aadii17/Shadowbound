import * as THREE from 'three'

export const R = 68 // planet radius (metres)
export const GRAVITY = 26
export const WATER_H = -0.35 // water surface height relative to R

const DEG = Math.PI / 180

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v)
export const lerp = (a, b, t) => a + (b - a) * t
export const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt))

export function dirFromLatLon(lat, lon, out = new THREE.Vector3()) {
  const la = lat * DEG
  const lo = lon * DEG
  return out.set(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo))
}

export function latLonFromDir(d) {
  return { lat: Math.asin(clamp(d.y, -1, 1)) / DEG, lon: Math.atan2(d.z, d.x) / DEG }
}

/** remove the component of v along unit vector up */
export function projectTangent(v, up, out = v) {
  const d = v.dot(up)
  return out.copy(v).addScaledVector(up, -d)
}

const _x = new THREE.Vector3()
const _z = new THREE.Vector3()
const _m = new THREE.Matrix4()
/** quaternion whose local +Y = up and local +Z = forward (projected onto tangent plane) */
export function quatFromUpForward(up, fwd, out = new THREE.Quaternion()) {
  _z.copy(fwd).addScaledVector(up, -fwd.dot(up))
  if (_z.lengthSq() < 1e-8) {
    _z.set(1, 0, 0).addScaledVector(up, -up.x)
    if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1).addScaledVector(up, -up.z)
  }
  _z.normalize()
  _x.crossVectors(up, _z).normalize()
  _m.makeBasis(_x, up, _z)
  return out.setFromRotationMatrix(_m)
}

/** a stable "north" tangent at a given up */
export function northAt(up, out = new THREE.Vector3()) {
  out.set(0, 1, 0)
  if (Math.abs(up.y) > 0.97) out.set(1, 0, 0)
  return projectTangent(out, up).normalize()
}

export function makeFrame(lat, lon, yawDeg, h) {
  const dir = dirFromLatLon(lat, lon)
  const fwd = northAt(dir).applyAxisAngle(dir, (yawDeg || 0) * DEG)
  const q = quatFromUpForward(dir, fwd)
  const qInv = q.clone().invert()
  const origin = dir.clone().multiplyScalar(R + h)
  const euler = new THREE.Euler().setFromQuaternion(q)
  return {
    dir,
    q,
    qInv,
    origin,
    euler: [euler.x, euler.y, euler.z],
    toWorld(x, y, z, out = new THREE.Vector3()) {
      return out.set(x, y, z).applyQuaternion(q).add(origin)
    },
    toLocal(world, out = new THREE.Vector3()) {
      return out.copy(world).sub(origin).applyQuaternion(qInv)
    },
    dirToWorld(x, y, z, out = new THREE.Vector3()) {
      return out.set(x, y, z).applyQuaternion(q)
    },
  }
}

export function mulberry32(seed) {
  let a = seed >>> 0
  return function () {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function randomDir(rng, out = new THREE.Vector3()) {
  const u = rng() * 2 - 1
  const th = rng() * Math.PI * 2
  const s = Math.sqrt(1 - u * u)
  return out.set(s * Math.cos(th), u, s * Math.sin(th))
}

/** angular-distance on the planet surface (metres) between two unit dirs */
export function surfDist(a, b) {
  return Math.acos(clamp(a.dot(b), -1, 1)) * R
}

/** slerp between two unit vectors */
export function slerpDir(a, b, t, out = new THREE.Vector3()) {
  const d = clamp(a.dot(b), -1, 1)
  const th = Math.acos(d)
  if (th < 1e-5) return out.copy(a)
  const s = Math.sin(th)
  const wa = Math.sin((1 - t) * th) / s
  const wb = Math.sin(t * th) / s
  return out.set(a.x * wa + b.x * wb, a.y * wa + b.y * wb, a.z * wa + b.z * wb)
}
