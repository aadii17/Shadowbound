// Forgotten Shrine grey-box (brief §8): broken torii gates, temple rooftops,
// old cedars, pillars, a hidden covered passage, shadow cover and vertical
// routes (ramps onto every roof). Local coordinates: metres from the arena
// origin, y up, the player enters from +Z (south) facing the main hall (−Z).
// One table drives rendering, colliders and the boss AI (obstacles, cover, light pools).

export type Vec3 = [number, number, number]

export interface Block {
  pos: Vec3 // centre
  size: Vec3
  rot?: Vec3
  mat: 'stone' | 'wood' | 'roof' | 'plaster' | 'torii' | 'dark' | 'trunk'
  collide?: boolean
  /** blocks the boss's line of sight / counts as cover */
  cover?: boolean
}
export interface Column {
  pos: Vec3 // base centre
  r: number
  h: number
  mat: Block['mat'] | 'trunk'
  collide?: boolean
  cover?: boolean
}

const blocks: Block[] = []
const columns: Column[] = []

// ---------------------------------------------------------------- main hall (north)
function hall(cx: number, cz: number, w: number, d: number, h: number, rampSide: 1 | -1) {
  // body
  blocks.push({ pos: [cx, h / 2, cz], size: [w, h, d], mat: 'plaster', collide: true, cover: true })
  // stone plinth
  blocks.push({ pos: [cx, 0.3, cz], size: [w + 1.2, 0.6, d + 1.2], mat: 'stone', collide: true })
  // walkable flat roof + sloped eaves (eaves are visual only)
  blocks.push({ pos: [cx, h + 0.2, cz], size: [w + 0.6, 0.4, d + 0.6], mat: 'roof', collide: true })
  blocks.push({ pos: [cx, h + 0.55, cz + d / 2 + 0.9], size: [w + 2.4, 0.18, 2.4], rot: [0.35, 0, 0], mat: 'roof' })
  blocks.push({ pos: [cx, h + 0.55, cz - d / 2 - 0.9], size: [w + 2.4, 0.18, 2.4], rot: [-0.35, 0, 0], mat: 'roof' })
  blocks.push({ pos: [cx, h + 1.1, cz], size: [w * 0.7, 0.9, d * 0.35], mat: 'dark', collide: true }) // ridge
  // posts along the front
  for (let i = 0; i < 5; i++) columns.push({ pos: [cx - w / 2 + 0.4 + (i * (w - 0.8)) / 4, 0, cz + d / 2 + 0.35], r: 0.22, h, mat: 'wood', collide: true })
  // ramp up to the roof (vertical route): slope along x on one side
  const len = h * 2
  const ang = Math.atan2(h, len)
  const rx = cx + rampSide * (w / 2 + len / 2 - 0.2)
  blocks.push({ pos: [rx, h / 2 - 0.15, cz], size: [Math.hypot(len, h), 0.4, 2.6], rot: [0, 0, -rampSide * ang], mat: 'wood', collide: true })
}
hall(0, -22, 16, 8, 6, 1) // main hall, ramp east
hall(-22, 2, 7, 11, 4.5, 1) // west hall, ramp east (toward the centre)
hall(22, 2, 7, 11, 4.5, -1) // east hall, ramp west

// ---------------------------------------------------------------- hidden covered passage (south-west)
for (let i = 0; i < 4; i++) {
  columns.push({ pos: [-13, 0, 12 + i * 4], r: 0.2, h: 3, mat: 'wood', collide: true })
  columns.push({ pos: [-10, 0, 12 + i * 4], r: 0.2, h: 3, mat: 'wood', collide: true })
}
blocks.push({ pos: [-11.5, 3.1, 18], size: [4, 0.25, 14.5], mat: 'roof', collide: true, cover: true })
blocks.push({ pos: [-13.3, 1.2, 18], size: [0.25, 2.4, 14], mat: 'wood', collide: true, cover: true }) // outer screen wall

// ---------------------------------------------------------------- broken pillars (cover ring)
for (let i = 0; i < 8; i++) {
  const a = (i / 8) * Math.PI * 2 + Math.PI / 8
  const tall = i % 2 === 0
  columns.push({ pos: [Math.cos(a) * 12, 0, Math.sin(a) * 12 + 2], r: 0.75, h: tall ? 4.6 : 2.1, mat: 'stone', collide: true, cover: true })
}

// ---------------------------------------------------------------- torii gates
function torii(x: number, z: number, rotY: number, broken: boolean) {
  const c = Math.cos(rotY)
  const s = Math.sin(rotY)
  const at = (dx: number, y: number): Vec3 => [x + dx * c, y, z - dx * s]
  columns.push({ pos: at(-2.6, 0), r: 0.32, h: 6, mat: 'torii', collide: true })
  columns.push({ pos: at(2.6, 0), r: 0.32, h: broken ? 3.4 : 6, mat: 'torii', collide: true })
  if (!broken) {
    blocks.push({ pos: at(0, 6.2), size: [7.4, 0.42, 0.55], rot: [0, rotY, 0], mat: 'dark' })
    blocks.push({ pos: at(0, 5.4), size: [6.2, 0.28, 0.4], rot: [0, rotY, 0], mat: 'torii' })
  } else {
    // fallen top beam leaning on the ground
    blocks.push({ pos: at(1.2, 1.1), size: [6.6, 0.42, 0.55], rot: [0, rotY, 0.32], mat: 'dark', collide: true, cover: true })
  }
}
torii(0, 30, 0, false) // entrance
torii(15, 19, -0.7, true)
torii(-19, -14, 0.6, true)

// ---------------------------------------------------------------- old cedars
const cedars: Vec3[] = [
  [-28, 0, -6],
  [27, 0, -10],
  [-25, 0, 20],
  [26, 0, 21],
  [-12, 0, -30],
  [13, 0, -31],
]
for (const p of cedars) columns.push({ pos: p, r: 0.75, h: 16, mat: 'trunk', collide: true, cover: true })

// ---------------------------------------------------------------- stone lanterns = light pools (safe from Eclipse Fall)
const lanterns: Vec3[] = [
  [-6, 0, 10],
  [6, 0, 10],
  [-17, 0, -6],
  [17, 0, -6],
  [0, 0, -12],
  [-5, 0, 25],
]
for (const p of lanterns) columns.push({ pos: p, r: 0.35, h: 1.7, mat: 'stone', collide: true })

export const SHRINE = {
  blocks,
  columns,
  cedars,
  lanterns,
  /** light pool radius around each lantern */
  lightPool: 3.2,
  /** playable radius / boundary wall */
  radius: 34,
  wallHeight: 60,
  /** generic arena-layout fields (see ArenaLayout): ultimate safe zones = lantern pools */
  get safe() {
    return lanterns
  },
  safeRadius: 3.2,
  get footprints() {
    return FOOTPRINTS
  },
  get cover() {
    return COVER_COLUMNS
  },
}

/** shape shared by every arena layout table */
export interface ArenaLayout {
  blocks: Block[]
  columns: Column[]
  safe: Vec3[]
  safeRadius: number
  radius: number
  wallHeight: number
  footprints: { x: number; z: number; hw: number; hd: number; top: number }[]
  cover: Column[]
}

/** 2-D obstacles (x, z, radius) for boss steering */
export const OBSTACLES: { x: number; z: number; r: number }[] = [
  ...columns.filter((c) => c.collide).map((c) => ({ x: c.pos[0], z: c.pos[2], r: c.r + 0.7 })),
]
/** axis-aligned building footprints (x, z, half-w, half-d) */
export const FOOTPRINTS = blocks.filter((b) => b.collide && b.mat === 'plaster').map((b) => ({ x: b.pos[0], z: b.pos[2], hw: b.size[0] / 2 + 0.8, hd: b.size[2] / 2 + 0.8, top: b.pos[1] + b.size[1] / 2 + 0.4 }))
/** pieces that block line of sight (cover) */
export const COVER_COLUMNS = columns.filter((c) => c.cover)
