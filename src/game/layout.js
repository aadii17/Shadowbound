// World layout for Verdant Hollow: sites (flattened plazas), paths, rivers, camps.
import * as THREE from 'three'
import { dirFromLatLon, makeFrame, northAt, projectTangent, quatFromUpForward, slerpDir, R } from './math'

function frameFacing(lat, lon, h, opts = {}) {
  const dir = dirFromLatLon(lat, lon)
  let fwd
  if (opts.away) {
    const from = dirFromLatLon(opts.away[0], opts.away[1])
    fwd = projectTangent(dir.clone().sub(from), dir).normalize()
  } else if (opts.toward) {
    const to = dirFromLatLon(opts.toward[0], opts.toward[1])
    fwd = projectTangent(to.clone().sub(dir), dir).normalize()
  } else fwd = northAt(dir)
  const q = quatFromUpForward(dir, fwd)
  const f = makeFrame(lat, lon, 0, h)
  // overwrite orientation
  f.q.copy(q)
  f.qInv.copy(q).invert()
  const e = new THREE.Euler().setFromQuaternion(q)
  f.euler = [e.x, e.y, e.z]
  return f
}

export const SITES = {
  glade: { name: 'Old Shrine Park', lat: 62, lon: -20, r: 8, blend: 6, h: 0.6, face: { toward: [50, 2] } },
  gate: { name: 'Sunken Warehouse', lat: 36, lon: 28, r: 12.5, blend: 6, h: 0.6, face: { away: [50, 2] } },
  cave: { name: 'Thorn Alley', lat: 12, lon: 66, r: 4.5, blend: 4, h: 0.7, face: { away: [24, 55] } },
  torches: { name: 'Lantern Court', lat: 6, lon: 86, r: 10, blend: 6, h: 0.6, face: { away: [24, 55] } },
  mirrors: { name: 'Mirror Crossing', lat: -18, lon: 135, r: 10.5, blend: 6, h: 0.6, face: { away: [-4, 110] } },
  arena: { name: 'Heartroot Shrine', lat: -52, lon: 190, r: 13.5, blend: 7, h: 0.4, face: { away: [-36, 162] } },
  falls: { name: 'Canal Falls', lat: 24, lon: -62, r: 6, blend: 5, h: 0.6, face: { away: [42, -45] } },
}

for (const key of Object.keys(SITES)) {
  const s = SITES[key]
  s.key = key
  s.frame = frameFacing(s.lat, s.lon, s.h, s.face)
  s.dir = s.frame.dir
}

// ---------- polylines ----------
export function polyline(points, step = 0.9) {
  const dirs = points.map(([la, lo]) => dirFromLatLon(la, lo))
  const out = []
  for (let i = 0; i < dirs.length - 1; i++) {
    const a = dirs[i]
    const b = dirs[i + 1]
    const ang = Math.acos(Math.min(1, a.dot(b)))
    const n = Math.max(2, Math.ceil((ang * R) / step))
    for (let k = 0; k < n; k++) out.push(slerpDir(a, b, k / n))
  }
  out.push(dirs[dirs.length - 1].clone())
  return out
}

function packDirs(list) {
  const arr = new Float32Array(list.length * 3)
  list.forEach((d, i) => {
    arr[i * 3] = d.x
    arr[i * 3 + 1] = d.y
    arr[i * 3 + 2] = d.z
  })
  return arr
}

export const PATHS = [
  [[62, -20], [56, -8], [50, 2], [43, 16], [36, 28]],
  [[36, 28], [30, 42], [24, 55], [15, 70], [6, 86]],
  [[24, 55], [17, 61], [12, 66]],
  [[6, 86], [1, 98], [-4, 110], [-11, 123], [-18, 135]],
  [[-18, 135], [-27, 148], [-36, 162], [-45, 176], [-52, 190]],
  [[62, -20], [52, -34], [42, -45], [33, -55], [24, -62]],
  // secondary streets that wrap the whole planet so the town feels continuous
  [[3, -178], [9, -150], [1, -122], [-5, -98], [-3, -40], [5, -14], [3, 14], [9, 42], [6, 70], [6, 86], [2, 110], [8, 140], [4, 170], [3, 182]],
  [[43, -178], [47, -138], [41, -100], [46, -60], [49, -20], [47, 10], [43, 50], [40, 90], [46, 130], [43, 182]],
  [[-31, -178], [-37, -138], [-29, -98], [-35, -58], [-29, -18], [-35, 22], [-28, 62], [-33, 100], [-30, 140], [-31, 182]],
  [[75, -180], [77, -120], [74, -60], [77, 0], [74, 60], [77, 120], [75, 180]],
  [[-70, -180], [-72, -120], [-69, -60], [-72, 0], [-69, 60], [-72, 120], [-70, 180]],
  [[47, 125], [20, 122], [-5, 118], [-30, 122]],
  [[46, -112], [20, -110], [-4, -114], [-30, -108]],
  [[75, -30], [62, -20]],
  [[-31, 62], [-52, 70], [-70, 75]],
]
export const RIVERS = [
  [[16, -68], [8, -60], [-2, -50], [-12, -38], [-20, -28], [-26, -12], [-24, 6], [-16, 20], [-10, 32]],
]
export const LAKES = [
  { lat: 16, lon: -68, r: 6.5 },
  { lat: -10, lon: 32, r: 5.5 },
]
LAKES.forEach((l) => (l.dir = dirFromLatLon(l.lat, l.lon)))

export const pathPts = packDirs(PATHS.flatMap((p) => polyline(p)))
export const riverPts = packDirs(RIVERS.flatMap((p) => polyline(p)))

/** min surface distance (m, chord approx) from dir to a packed point list */
export function distToPts(d, pts) {
  let best = 1e9
  for (let i = 0; i < pts.length; i += 3) {
    const dx = d.x - pts[i]
    const dy = d.y - pts[i + 1]
    const dz = d.z - pts[i + 2]
    const s = dx * dx + dy * dy + dz * dz
    if (s < best) best = s
  }
  return Math.sqrt(best) * R
}

// ---------- enemy camps ----------
export const CAMPS = [
  { id: 'A', lat: 51, lon: 0, t: 2, s: 0 },
  { id: 'B', lat: 27, lon: 50, t: 2, s: 1 },
  { id: 'C', lat: -1, lon: 106, t: 3, s: 1 },
  { id: 'D', lat: -31, lon: 154, t: 2, s: 1 },
  { id: 'E', lat: -41, lon: 172, t: 1, s: 2 },
  { id: 'F', lat: 32, lon: -50, t: 2, s: 1 },
  { id: 'G', lat: -16, lon: -22, t: 2, s: 0 },
  { id: 'H', lat: 8, lon: 140, t: 2, s: 1 },
]

// free-standing landmarks
export const LANDMARKS = {
  riverArch: { lat: -21, lon: -30 },
  gladeChest: { lat: 67, lon: -42 },
}

export function regionLabel(dir) {
  let best = null
  let bd = 1e9
  for (const s of Object.values(SITES)) {
    const d = Math.acos(Math.min(1, dir.dot(s.dir))) * R
    if (d < bd) {
      bd = d
      best = s
    }
  }
  return bd < best.r + 8 ? best.name : null
}

// ---------- checkpoints (waystones) ----------
export const CHECKPOINTS = {
  glade: { site: 'glade', x: 0, z: -3, title: 'Old Shrine Park' },
  gate: { site: 'gate', x: 0, z: 3, title: 'Warehouse Yard' },
  torches: { site: 'torches', x: -1.5, z: -7.6, title: 'Lantern Court' },
  mirrors: { site: 'mirrors', x: 0, z: -9, title: 'Mirror Crossing' },
  arena: { site: 'arena', x: 0, z: -17.5, title: "Warden's Door" },
  falls: { site: 'falls', x: 0, z: -3.5, title: 'Canal Falls' },
}

if (import.meta.env && import.meta.env.DEV) window.__SITES = SITES

