// Umbral Citadel grey-box (brief §8): ruined fortress, broken walls, dark
// corridors, raised platforms, destructible cover and shadow pockets. Local
// coords (m) from the arena origin, y up; the player enters from +Z through
// the broken gatehouse. Kazuki's heavy attacks smash the cover crates; the
// three shadow pockets are where the dusk seals rise during Silent Dusk.
import type { Block, Column, Vec3, ArenaLayout } from './shrine.layout'

const blocks: Block[] = []
const columns: Column[] = []
const footprints: ArenaLayout['footprints'] = []

// ---------------------------------------------------------------- broken curtain wall: segments with gaps, dark corridor behind
export const WALLS: Block[] = []
const R = 27
const SEGMENTS = 14
for (let i = 0; i < SEGMENTS; i++) {
  if (i === 0 || i === 5 || i === 9) continue // breaches (the south one is the gatehouse)
  const a = (i / SEGMENTS) * Math.PI * 2 + Math.PI / 2
  const h = i % 3 === 0 ? 3.2 : i % 3 === 1 ? 5.5 : 4.2 // broken to different heights
  const len = ((Math.PI * 2 * R) / SEGMENTS) * 0.82
  const b: Block = { pos: [Math.cos(a) * R, h / 2, Math.sin(a) * R], size: [len, h, 1.6], rot: [0, -a + Math.PI / 2, 0], mat: 'stone', collide: true, cover: true }
  blocks.push(b)
  WALLS.push(b)
}

// ---------------------------------------------------------------- raised platforms (east / west keeps) with a step up
export const PLATFORMS: { x: number; z: number; w: number; d: number; h: number; step: 1 | -1 }[] = [
  { x: -15, z: -4, w: 7, d: 8, h: 2.4, step: 1 },
  { x: 15, z: -6, w: 7, d: 7, h: 2.4, step: -1 },
  { x: 0, z: -19, w: 10, d: 5, h: 3.4, step: 1 },
]
for (const p of PLATFORMS) {
  blocks.push({ pos: [p.x, p.h / 2, p.z], size: [p.w, p.h, p.d], mat: 'stone', collide: true, cover: true })
  // one half-height step on the inner side, then the top
  const sx = p.x === 0 ? 0 : p.step * (p.w / 2 + 1)
  const sz = p.x === 0 ? p.d / 2 + 1 : 0
  blocks.push({ pos: [p.x + sx, p.h / 4, p.z + sz], size: [p.x === 0 ? 4 : 2, p.h / 2, p.x === 0 ? 2 : 3.2], mat: 'dark', collide: true })
  footprints.push({ x: p.x, z: p.z, hw: p.w / 2 + 0.4, hd: p.d / 2 + 0.4, top: p.h })
}

// ---------------------------------------------------------------- ruined towers / pillars (permanent cover)
const pillars: [number, number, number][] = [
  [-7, 6, 4.5],
  [8, 9, 3],
  [-21, 12, 6],
  [21, 13, 5],
  [-6, -10, 2.6],
  [7, -13, 4],
]
for (const [x, z, h] of pillars) columns.push({ pos: [x, 0, z], r: 0.85, h, mat: 'stone', collide: true, cover: true })

// gatehouse arch (south)
for (const sx of [-1, 1]) blocks.push({ pos: [sx * 3.2, 3, 26.5], size: [1.6, 6, 2.2], mat: 'stone', collide: true })
blocks.push({ pos: [0, 6.3, 26.5], size: [8, 0.9, 2.4], mat: 'dark' })

// ---------------------------------------------------------------- destructible cover (rebuilt each attempt)
export interface CoverPiece {
  pos: Vec3
  size: Vec3
  rot: number
  hp: number
}
export const DESTRUCTIBLE: CoverPiece[] = [
  { pos: [-4, 0.8, 13], size: [2.4, 1.6, 1.1], rot: 0.2, hp: 2 },
  { pos: [5, 0.8, 15], size: [2.2, 1.6, 1.1], rot: -0.4, hp: 2 },
  { pos: [-11, 0.8, 4], size: [1.2, 1.6, 2.4], rot: 0.1, hp: 2 },
  { pos: [11, 0.8, 3], size: [1.2, 1.6, 2.4], rot: -0.2, hp: 2 },
  { pos: [-2, 0.8, -4], size: [2.4, 1.6, 1.1], rot: 0.6, hp: 2 },
  { pos: [4, 0.8, -1], size: [1.1, 1.6, 2.2], rot: 0.3, hp: 2 },
  { pos: [-13, 0.8, 16], size: [2.2, 1.6, 1.1], rot: 1.1, hp: 2 },
  { pos: [14, 0.8, 18], size: [2.2, 1.6, 1.1], rot: -1.0, hp: 2 },
]

// ---------------------------------------------------------------- shadow pockets (dark pools; dusk seals rise here)
export const POCKETS: Vec3[] = [
  [-9, 0, -14],
  [17, 0, 6],
  [-17, 0, 9],
]

// ember braziers (light sources; low red-violet key)
export const BRAZIERS: Vec3[] = [
  [-4.5, 0, 22],
  [4.5, 0, 22],
  [-15, 2.4, -1],
  [15, 2.4, -9],
  [0, 3.4, -19],
  [0, 0, 2],
]

export const CITADEL: ArenaLayout & { walls: Block[]; platforms: typeof PLATFORMS; pockets: Vec3[]; braziers: Vec3[]; destructible: CoverPiece[] } = {
  blocks,
  columns,
  safe: [],
  safeRadius: 0,
  radius: 33,
  wallHeight: 60,
  footprints,
  cover: columns.filter((c) => c.cover),
  walls: WALLS,
  platforms: PLATFORMS,
  pockets: POCKETS,
  braziers: BRAZIERS,
  destructible: DESTRUCTIBLE,
}
