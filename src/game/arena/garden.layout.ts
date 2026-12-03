// Wisteria Garden grey-box (brief §8): wisteria trees, blossom paths, narrow
// bridges, vine-covered structures, floating platforms, koi pond. Local
// coordinates (m) from the arena origin, y up; the player enters from +Z.
// Blossom pads are safe from Kurohana's ultimate (Hanging Garden).
import type { Block, Column, Vec3, ArenaLayout } from './shrine.layout'

const blocks: Block[] = []
const columns: Column[] = []

// ---------------------------------------------------------------- koi pond + arched bridge
export const POND = { x: 0, z: -4, rx: 8, rz: 6 }
for (let i = 0; i < 20; i++) {
  const a = (i / 20) * Math.PI * 2
  const x = POND.x + Math.cos(a) * (POND.rx + 0.4)
  const z = POND.z + Math.sin(a) * (POND.rz + 0.4)
  // the rim leaves gaps where the bridge lands (north and south)
  if (Math.abs(Math.cos(a)) < 0.2) continue
  blocks.push({ pos: [x, 0.18, z], size: [1.5, 0.36, 0.7], rot: [0, -a + Math.PI / 2, 0], mat: 'stone', collide: true })
}
// arched bridge across the pond, north–south (narrow)
const BW = 1.8
blocks.push({ pos: [0, 0.6, POND.z + 4.6], size: [BW, 0.3, 4.2], rot: [-0.28, 0, 0], mat: 'wood', collide: true })
blocks.push({ pos: [0, 1.17, POND.z], size: [BW, 0.3, 5.2], mat: 'wood', collide: true })
blocks.push({ pos: [0, 0.6, POND.z - 4.6], size: [BW, 0.3, 4.2], rot: [0.28, 0, 0], mat: 'wood', collide: true })
for (const s of [-1, 1]) blocks.push({ pos: [s * (BW / 2 + 0.05), 1.6, POND.z], size: [0.1, 0.6, 5.2], mat: 'torii' })

// ---------------------------------------------------------------- vine-covered pavilion (west) with a walkable roof
const PV = { x: -19, z: -8, w: 8, d: 7, h: 4 }
for (const [dx, dz] of [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]) columns.push({ pos: [PV.x + (dx * PV.w) / 2.2, 0, PV.z + (dz * PV.d) / 2.2], r: 0.28, h: PV.h, mat: 'wood', collide: true, cover: true })
blocks.push({ pos: [PV.x, PV.h + 0.2, PV.z], size: [PV.w + 1, 0.4, PV.d + 1], mat: 'roof', collide: true, cover: true })
blocks.push({ pos: [PV.x, 0.15, PV.z], size: [PV.w + 0.6, 0.3, PV.d + 0.6], mat: 'stone', collide: true })
blocks.push({ pos: [PV.x - PV.w / 2 + 0.2, 1.2, PV.z], size: [0.25, 2.4, PV.d - 1], mat: 'plaster', collide: true, cover: true }) // back screen
// ramp up to the roof, facing the centre
{
  const len = PV.h * 2
  const ang = Math.atan2(PV.h, len)
  blocks.push({ pos: [PV.x + PV.w / 2 + len / 2 - 0.2, PV.h / 2 - 0.15, PV.z], size: [Math.hypot(len, PV.h), 0.4, 2.4], rot: [0, 0, -ang], mat: 'wood', collide: true })
}

// ---------------------------------------------------------------- floating platforms (vertical routes) + a narrow plank bridge
export const PLATFORMS: { pos: Vec3; r: number }[] = [
  { pos: [13, 2.4, -14], r: 2.4 },
  { pos: [19, 4.6, -5], r: 2.2 },
  { pos: [14, 7.0, 5], r: 2.6 },
]
for (const pl of PLATFORMS) columns.push({ pos: [pl.pos[0], pl.pos[1] - 0.5, pl.pos[2]], r: pl.r, h: 0.5, mat: 'stone', collide: true })
// plank from the top platform toward the east wall-garden
blocks.push({ pos: [14, 7.12, 10.5], size: [1.1, 0.2, 8], mat: 'wood', collide: true })
columns.push({ pos: [14, 0, 15], r: 1.6, h: 7.0, mat: 'stone', collide: true, cover: true }) // rock spire the plank lands on

// ---------------------------------------------------------------- trellis gate (south entrance)
for (const s of [-1, 1]) columns.push({ pos: [s * 2.8, 0, 27], r: 0.3, h: 5, mat: 'torii', collide: true })
blocks.push({ pos: [0, 5.2, 27], size: [7, 0.35, 1.4], mat: 'dark' })

// ---------------------------------------------------------------- wisteria trees (cover)
export const TREES: Vec3[] = [
  [-10, 0, 14],
  [11, 0, 16],
  [-24, 0, 6],
  [24, 0, 9],
  [-8, 0, -20],
  [9, 0, -24],
  [-26, 0, -18],
  [26, 0, -16],
]
for (const p of TREES) columns.push({ pos: p, r: 0.55, h: 6.5, mat: 'trunk', collide: true, cover: true })

// ---------------------------------------------------------------- stone lanterns (light) and blossom pads (safe from Hanging Garden)
export const LANTERNS: Vec3[] = [
  [-5, 0, 20],
  [5, 0, 20],
  [-12, 0, 2],
  [12, 0, -2],
]
for (const p of LANTERNS) columns.push({ pos: p, r: 0.32, h: 1.6, mat: 'stone', collide: true })
export const PADS: Vec3[] = [
  [-7, 0, 9],
  [7, 0, 9],
  [-15, 0, -16],
  [17, 0, 16],
  [-21, 0, 15],
  [21, 0, -14],
]

const FOOTPRINTS = [{ x: PV.x, z: PV.z, hw: PV.w / 2 + 0.6, hd: PV.d / 2 + 0.6, top: PV.h + 0.4 }]

export const GARDEN: ArenaLayout & { pond: typeof POND; platforms: typeof PLATFORMS; trees: Vec3[]; lanterns: Vec3[]; pads: Vec3[] } = {
  blocks,
  columns,
  safe: PADS,
  safeRadius: 2.6,
  radius: 32,
  wallHeight: 60,
  footprints: FOOTPRINTS,
  cover: columns.filter((c) => c.cover),
  pond: POND,
  platforms: PLATFORMS,
  trees: TREES,
  lanterns: LANTERNS,
  pads: PADS,
}
