// Spiritwood grey-box (brief §8): misty forest, spirit lanterns, torii gates,
// raised roots, clear flight corridors and hidden paths. Local coords (m) from
// the arena origin, y up; the player enters from +Z along the torii path.
// Lantern pools of light are safe from Kiriko's Hundred-Tail Illusion.
import type { Block, Column, Vec3, ArenaLayout } from './shrine.layout'

const blocks: Block[] = []
const columns: Column[] = []

// ---------------------------------------------------------------- old trees: clumps with clear corridors between them
export const TREES: { pos: Vec3; r: number; h: number }[] = []
const clumps: [number, number][] = [
  [-20, -14],
  [19, -16],
  [-24, 10],
  [23, 12],
  [-6, -27],
  [8, 27],
]
let s = 77
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
for (const [cx, cz] of clumps) {
  for (let i = 0; i < 3; i++) {
    const a = rnd() * Math.PI * 2
    const d = 1.5 + rnd() * 3.5
    const x = cx + Math.cos(a) * d
    const z = cz + Math.sin(a) * d
    if (Math.hypot(x, z) > 31) continue
    const r = 0.7 + rnd() * 0.45
    const h = 16 + rnd() * 6
    TREES.push({ pos: [x, 0, z], r, h })
    columns.push({ pos: [x, 0, z], r, h, mat: 'trunk', collide: true, cover: true })
  }
}

// ---------------------------------------------------------------- raised roots: low arches you can vault, or slip under the high ones
export const ROOTS: Block[] = []
const roots: { x: number; z: number; rot: number; len: number; h: number }[] = [
  { x: -9, z: -6, rot: 0.6, len: 7, h: 1.0 },
  { x: 10, z: -4, rot: -0.9, len: 8, h: 2.6 },
  { x: -12, z: 15, rot: 1.9, len: 6, h: 0.9 },
  { x: 14, z: 6, rot: 0.2, len: 6.5, h: 1.1 },
  { x: 0, z: -15, rot: 1.5, len: 9, h: 2.8 },
]
for (const r of roots) {
  // a low root is a solid hump; a high root is an arch (two feet + a beam) with a gap beneath
  if (r.h < 2) {
    const b: Block = { pos: [r.x, r.h / 2, r.z], size: [r.len, r.h, 1.1], rot: [0, r.rot, 0], mat: 'trunk', collide: true, cover: true }
    blocks.push(b)
    ROOTS.push(b)
  } else {
    const c = Math.cos(r.rot)
    const sn = Math.sin(r.rot)
    for (const e of [-1, 1]) blocks.push({ pos: [r.x + (e * r.len) / 2.4 * c, r.h / 2, r.z - (e * r.len) / 2.4 * sn], size: [1.2, r.h, 1.2], rot: [0, r.rot, 0], mat: 'trunk', collide: true })
    const beam: Block = { pos: [r.x, r.h, r.z], size: [r.len, 0.8, 1.2], rot: [0, r.rot, 0], mat: 'trunk', collide: true, cover: true }
    blocks.push(beam)
    ROOTS.push(beam)
  }
}

// ---------------------------------------------------------------- torii path (south entrance → clearing)
export const TORII: { z: number; broken: boolean }[] = [
  { z: 27, broken: false },
  { z: 21, broken: false },
  { z: 15, broken: true },
]
for (const t of TORII) {
  for (const sx of [-1, 1]) columns.push({ pos: [sx * 2.4, 0, t.z], r: 0.26, h: t.broken && sx > 0 ? 2.8 : 5, mat: 'torii', collide: true })
  if (!t.broken) {
    blocks.push({ pos: [0, 5.2, t.z], size: [6.6, 0.35, 0.5], mat: 'dark' })
    blocks.push({ pos: [0, 4.5, t.z], size: [5.6, 0.22, 0.35], mat: 'torii' })
  }
}

// ---------------------------------------------------------------- hidden path: a rock wall on the west with a gap you can slip through
for (let i = 0; i < 6; i++) {
  if (i === 3) continue // the gap
  const z = -6 + i * 3.2
  blocks.push({ pos: [-28.5, 1.6, z], size: [1.6, 3.2, 3.0], rot: [0, 0.15 * (i % 2 ? 1 : -1), 0], mat: 'stone', collide: true, cover: true })
}

// ---------------------------------------------------------------- spirit lanterns: pools of light (safe from the ultimate)
export const LANTERNS: Vec3[] = [
  [0, 0, 8],
  [-11, 0, -1],
  [11, 0, -9],
  [-4, 0, -21],
  [17, 0, 19],
  [-18, 0, 21],
]
for (const p of LANTERNS) columns.push({ pos: p, r: 0.32, h: 1.8, mat: 'stone', collide: true })

export const SPIRITWOOD: ArenaLayout & { trees: typeof TREES; lanterns: Vec3[]; torii: typeof TORII } = {
  blocks,
  columns,
  safe: LANTERNS,
  safeRadius: 3.3,
  radius: 33,
  wallHeight: 60,
  footprints: [],
  cover: columns.filter((c) => c.cover),
  trees: TREES,
  lanterns: LANTERNS,
  torii: TORII,
}
