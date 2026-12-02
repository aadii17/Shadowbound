// Deterministic layout of the modern town that wraps the planet:
// roads along the PATHS, buildings lining them, utility poles + wires, street props.
import * as THREE from 'three'
import { R, mulberry32, quatFromUpForward, projectTangent, dirFromLatLon, clamp, randomDir } from './math'
import { heightAt, parkAt } from './terrain'
import { SITES, PATHS, CAMPS, LANDMARKS, LAKES, polyline, pathPts, riverPts, distToPts, RIVERS } from './layout'

export const ROAD_HALF = 3.0
export const WALK_HALF = 4.8

const _v = new THREE.Vector3()

function angDist(a, b) {
  return Math.acos(clamp(a.dot(b), -1, 1)) * R
}

/** move from dir along a tangent vector by metres, return new unit dir */
function offsetDir(dir, tangent, metres, out = new THREE.Vector3()) {
  return out.copy(dir).multiplyScalar(R).addScaledVector(tangent, metres).normalize()
}

// ------------------------------------------------------------------ roads
export const ROADS = PATHS.map((p) => {
  const pts = polyline(p, 1.0)
  const tans = pts.map((d, i) => {
    const a = pts[Math.max(0, i - 1)]
    const b = pts[Math.min(pts.length - 1, i + 1)]
    return projectTangent(b.clone().sub(a), d).normalize()
  })
  return { pts, tans }
})

export function insideSite(dir, margin = 0) {
  for (const s of Object.values(SITES)) if (angDist(dir, s.dir) < s.r + margin) return s
  return null
}

// ------------------------------------------------------------------ blockers
const blockers = []
for (const s of Object.values(SITES)) blockers.push({ dir: s.dir, r: s.r + s.blend * 0.5 + 2 })
for (const c of CAMPS) blockers.push({ dir: dirFromLatLon(c.lat, c.lon), r: 7.5 })
for (const k of Object.keys(LANDMARKS)) blockers.push({ dir: dirFromLatLon(LANDMARKS[k].lat, LANDMARKS[k].lon), r: 6 })
for (const l of LAKES) blockers.push({ dir: l.dir, r: l.r + 6 })
blockers.push({ dir: dirFromLatLon(46, 16), r: 6 }) // stone face statue

// ------------------------------------------------------------------ overpass
function pickOverpass() {
  const road = ROADS[1]
  let best = null
  for (let i = Math.floor(road.pts.length * 0.3); i < Math.floor(road.pts.length * 0.7); i += 2) {
    const d = road.pts[i]
    if (insideSite(d, 14)) continue
    if (blockers.some((b) => angDist(d, b.dir) < b.r + 8)) continue
    const side = new THREE.Vector3().crossVectors(d, road.tans[i]).normalize()
    let mn = 1e9
    let mx = -1e9
    for (const o of [-9, -5, 0, 5, 9]) {
      for (const a of [-4, 0, 5, 8]) {
        const q = offsetDir(d, side, o).multiplyScalar(R).addScaledVector(road.tans[i], a).normalize()
        const h = heightAt(q)
        mn = Math.min(mn, h)
        mx = Math.max(mx, h)
      }
    }
    const score = mx - mn
    if (!best || score < best.score) best = { i, score, d, t: road.tans[i], h: heightAt(d) }
  }
  if (!best) return null
  const q = quatFromUpForward(best.d, best.t)
  const origin = best.d.clone().multiplyScalar(R + best.h)
  blockers.push({ dir: best.d, r: 11 })
  return { origin, q, dir: best.d }
}
export const OVERPASS = pickOverpass()

// ------------------------------------------------------------------ buildings
const PAL = {
  apt: ['#d9d2c0', '#c8c6b8', '#b9c4bd', '#e2dccb', '#c9bfae', '#aeb9b6'],
  shop: ['#cfc8b6', '#bfc7c3', '#d8cfbd', '#c4bba8'],
  house: ['#e8e2d2', '#d7d0bf', '#cfd6cf', '#e0d4c0'],
  roof: ['#4d5a6b', '#3f6a73', '#7a4f45', '#5a5f66'],
  accent: ['#e0962f', '#2f8ea8', '#d6503c', '#3aa277', '#e8c34a', '#5a7ac9'],
}
export const BUILDINGS = []

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)]
}

function pickType(rng, state) {
  const roll = rng()
  let type = roll < 0.36 ? 'apt' : roll < 0.62 ? 'shop' : roll < 0.92 ? 'house' : 'konbini'
  if (type === 'konbini' && state.konbini >= 4) type = 'shop'
  const W = type === 'konbini' ? 11 : type === 'apt' ? 8 + rng() * 4 : type === 'house' ? 7 + rng() * 2.5 : 6 + rng() * 3
  const D = type === 'konbini' ? 8 : type === 'apt' ? 7 + rng() * 2.5 : 6.5 + rng() * 2
  const yard = type === 'house' ? 2.2 : type === 'apt' ? 1.4 : 0.6
  return { type, W, D, yard }
}

/** try to place a building centred at unit dir c, front facing fwd (tangent) */
function tryPlace(c, fwd, spec, rng, state, extraRoadClear = 0) {
  const { type, W, D, yard } = spec
  const rad = Math.max(W, D) / 2
  if (insideSite(c, rad + 3)) return false
  if (blockers.some((b) => angDist(c, b.dir) < b.r + rad)) return false
  if (distToPts(c, riverPts) < 5.5 + rad) return false
  for (const b of BUILDINGS) if (angDist(c, b.dir) < rad + b.rad - 0.6) return false
  const up = c
  projectTangent(fwd, up).normalize()
  const rightV = new THREE.Vector3().crossVectors(up, fwd).normalize()
  let mn = 1e9
  let mx = -1e9
  for (const [ax, az] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, 1]]) {
    const q = c.clone().multiplyScalar(R).addScaledVector(rightV, (ax * W) / 2).addScaledVector(fwd, (az * D) / 2 + (az > 0 ? extraRoadClear : 0)).normalize()
    if (distToPts(q, pathPts) < WALK_HALF + 0.15) return false
    const h = heightAt(q)
    mn = Math.min(mn, h)
    mx = Math.max(mx, h)
  }
  if (mx - mn > 2.8 || mn < -0.1) return false
  const floors = type === 'apt' ? 3 + Math.floor(rng() * 3) : type === 'shop' ? 2 : type === 'house' ? 2 : 1
  const H = type === 'konbini' ? 4.2 : floors * 3.0 + 0.2
  const q = quatFromUpForward(up, fwd)
  const b = {
    id: BUILDINGS.length,
    type,
    W,
    D,
    H,
    yard,
    floors,
    rise: mx - mn,
    dir: c.clone(),
    rad,
    q,
    qInv: q.clone().invert(),
    origin: up.clone().multiplyScalar(R + mn - 0.15),
    seed: Math.floor(rng() * 1e9),
    body: pick(rng, PAL[type === 'konbini' ? 'house' : type]),
    roof: pick(rng, PAL.roof),
    accent: pick(rng, PAL.accent),
    accent2: pick(rng, PAL.accent),
  }
  if (type === 'konbini') {
    b.body = '#f2f0ea'
    state.konbini++
  }
  BUILDINGS.push(b)
  return true
}

function makeBuildings() {
  const rng = mulberry32(777)
  const state = { konbini: 0 }
  // 1) frontage along every street
  ROADS.forEach((road) => {
    const n = road.pts.length
    for (const side of [-1, 1]) {
      let i = 3
      while (i < n - 3) {
        const spec = pickType(rng, state)
        const ci = Math.min(n - 1, i + Math.ceil(spec.W / 2))
        const d = road.pts[ci]
        const sv = new THREE.Vector3().crossVectors(d, road.tans[ci]).normalize().multiplyScalar(side)
        const c = offsetDir(d, sv, WALK_HALF + spec.yard + spec.D / 2)
        if (tryPlace(c, sv.clone().negate(), spec, rng, state)) i += Math.ceil(spec.W) + 1 + Math.floor(rng() * 3)
        else i += 2
      }
    }
  })
  // 2) back-street infill between the streets (skipping parks)
  const rngI = mulberry32(31337)
  const dir = new THREE.Vector3()
  for (let tries = 0, added = 0; tries < 4000 && added < 170; tries++) {
    randomDir(rngI, dir)
    if (parkAt(dir) > 0.1) continue
    let best = 1e9
    let bi = 0
    for (let k = 0; k < pathPts.length; k += 3) {
      const dx = dir.x - pathPts[k]
      const dy = dir.y - pathPts[k + 1]
      const dz = dir.z - pathPts[k + 2]
      const s = dx * dx + dy * dy + dz * dz
      if (s < best) {
        best = s
        bi = k
      }
    }
    const dist = Math.sqrt(best) * R
    const spec = pickType(rngI, state)
    if (spec.type === 'konbini') spec.type = 'house'
    if (dist < WALK_HALF + spec.D / 2 + spec.yard + 2.5 || dist > 60) continue
    const toward = new THREE.Vector3(pathPts[bi], pathPts[bi + 1], pathPts[bi + 2]).sub(dir)
    const c = dir.clone()
    // snap orientation to face the nearest street
    if (tryPlace(c, toward, spec, rngI, state, 1)) added++
  }
}
makeBuildings()
/** is a world position inside (or within margin of) a building footprint? returns push-out vector or null */
const _l = new THREE.Vector3()
export function buildingPush(pos, margin = 0.5) {
  const d = _v.copy(pos).normalize()
  for (const b of BUILDINGS) {
    if (angDist(d, b.dir) > b.rad + 3) continue
    _l.copy(pos).sub(b.origin).applyQuaternion(b.qInv)
    const hx = b.W / 2 + margin
    const hz = b.D / 2 + margin
    if (Math.abs(_l.x) < hx && Math.abs(_l.z) < hz && _l.y < b.H + 1) {
      const px = hx - Math.abs(_l.x)
      const pz = hz - Math.abs(_l.z)
      const push = new THREE.Vector3()
      if (px < pz) push.set(Math.sign(_l.x) * px, 0, 0)
      else push.set(0, 0, Math.sign(_l.z) * pz)
      return push.applyQuaternion(b.q)
    }
  }
  return null
}
export function blockedByCity(dir, margin = 1) {
  for (const b of BUILDINGS) {
    if (angDist(dir, b.dir) > b.rad + margin + 4) continue
    _l.copy(dir).multiplyScalar(R + heightAt(dir)).sub(b.origin).applyQuaternion(b.qInv)
    if (Math.abs(_l.x) < b.W / 2 + margin && Math.abs(_l.z) < b.D / 2 + b.yard + margin) return true
  }
  return false
}

// ------------------------------------------------------------------ utility poles
export const POLES = []
export const WIRES = [] // pairs of [a, b] world points with sag
function makePoles() {
  ROADS.forEach((road) => {
    const n = road.pts.length
    let prev = null
    let side = 1
    for (let i = 5; i < n - 4; i += 11) {
      const d = road.pts[i]
      const t = road.tans[i]
      if (insideSite(d, 3)) {
        prev = null
        continue
      }
      const sv = new THREE.Vector3().crossVectors(d, t).normalize()
      const pd = offsetDir(d, sv, side * 4.25)
      if (distToPts(pd, riverPts) < 3.5) {
        prev = null
        continue
      }
      const h = heightAt(pd)
      const fwd = t.clone()
      const q = quatFromUpForward(pd, fwd)
      const origin = pd.clone().multiplyScalar(R + h - 0.2)
      const pole = { origin, q, up: pd.clone(), side, lamp: i % 3 === 0, transformer: i % 4 === 1, H: 8.6 }
      POLES.push(pole)
      const arm = (x, y) => new THREE.Vector3(x, y, 0).applyQuaternion(q).add(origin)
      if (prev) {
        for (const [x, y] of [[-0.75, 7.75], [0.75, 7.75], [0, 7.0]]) WIRES.push([prev.arm(x, y), arm(x, y)])
      }
      prev = { arm }
      side = -side
    }
  })
}
makePoles()

// ------------------------------------------------------------------ street props
export const PROPS = [] // { kind, origin, q }
function makeProps() {
  const rng = mulberry32(4040)
  ROADS.forEach((road) => {
    const n = road.pts.length
    for (let i = 4; i < n - 4; i += 5) {
      const d = road.pts[i]
      if (insideSite(d, 2)) continue
      const t = road.tans[i]
      const sv = new THREE.Vector3().crossVectors(d, t).normalize()
      const roll = rng()
      const side = rng() < 0.5 ? -1 : 1
      // manholes on the asphalt
      if (roll < 0.12) {
        const p = offsetDir(d, sv, side * 1.4)
        PROPS.push({ kind: 'manhole', origin: p.clone().multiplyScalar(R + heightAt(p)), q: quatFromUpForward(p, t) })
      } else if (roll < 0.2) {
        const p = offsetDir(d, sv, side * 4.0)
        if (!blockedByCity(p, 0.3)) PROPS.push({ kind: 'mirror', origin: p.clone().multiplyScalar(R + heightAt(p) - 0.1), q: quatFromUpForward(p, sv.clone().multiplyScalar(-side)) })
      } else if (roll < 0.28) {
        const p = offsetDir(d, sv, side * 4.0)
        if (!blockedByCity(p, 0.3)) PROPS.push({ kind: 'sign', origin: p.clone().multiplyScalar(R + heightAt(p) - 0.1), q: quatFromUpForward(p, t.clone().multiplyScalar(side)) })
      } else if (roll < 0.34) {
        const p = offsetDir(d, sv, side * 3.4)
        PROPS.push({ kind: 'cone', origin: p.clone().multiplyScalar(R + heightAt(p)), q: quatFromUpForward(p, t) })
      } else if (roll < 0.42) {
        const p = offsetDir(d, sv, side * 4.2)
        if (!blockedByCity(p, 0.4)) PROPS.push({ kind: 'planter', origin: p.clone().multiplyScalar(R + heightAt(p) - 0.05), q: quatFromUpForward(p, t) })
      }
    }
  })
  // canal guard rails + life rings
  for (const river of RIVERS) {
    const pts = polyline(river, 2.4)
    for (const side of [-1, 1]) {
      let last = null
      pts.forEach((d, i) => {
        const a = pts[Math.max(0, i - 1)]
        const b = pts[Math.min(pts.length - 1, i + 1)]
        const t = projectTangent(b.clone().sub(a), d).normalize()
        const sv = new THREE.Vector3().crossVectors(d, t).normalize()
        const p = offsetDir(d, sv, side * 5.2)
        const bad = insideSite(p, 1) || distToPts(p, pathPts) < WALK_HALF + 0.5 || LAKES.some((l) => angDist(p, l.dir) < l.r + 3) || heightAt(p) < 0
        if (bad) {
          last = null
          return
        }
        const origin = p.clone().multiplyScalar(R + heightAt(p) - 0.05)
        PROPS.push({ kind: 'post', origin, q: quatFromUpForward(p, t) })
        if (last) PROPS.push({ kind: 'rail', a: last, b: origin, up: p.clone() })
        if (i % 9 === 4 && side === 1) PROPS.push({ kind: 'lifering', origin, q: quatFromUpForward(p, sv.clone().multiplyScalar(-side)) })
        last = origin
      })
    }
  }
}
makeProps()

export function cityStats() {
  return { buildings: BUILDINGS.length, poles: POLES.length, props: PROPS.length }
}

if (import.meta.env && import.meta.env.DEV) window.__city = cityStats

