// Data-driven attacks (brief §11) and weapons (§12).
//
// Timing is in frames at 60 fps (startup → active → recovery); the controller
// converts to seconds, so attacks behave the same at any frame rate.
// Hitbox offsets are in the attacker's frame: [right, up, forward] metres from
// the capsule centre.

export type WeaponId = 'katana' | 'bow'
export type Slot = 'melee' | 'ranged'
export type Reaction = 'none' | 'flinch' | 'stagger' | 'launch' | 'knockdown' | 'slam'
export type CancelInto = 'light' | 'heavy' | 'dodge' | 'jump' | 'guard' | 'swap'
export type Pose = 'slashR' | 'slashL' | 'overhead' | 'thrust' | 'rising' | 'slam' | 'spin' | 'bow' | 'bowPower'

export interface HitboxDef {
  shape: 'arc' | 'sphere' | 'capsule'
  /** arc: reach, full angle (deg), vertical half-height of the band */
  range?: number
  arc?: number
  height?: number
  /** sphere centre / arc band centre */
  offset?: [number, number, number]
  radius?: number
  /** capsule end points */
  from?: [number, number, number]
  to?: [number, number, number]
}

export interface ProjectileDef {
  speed: number
  /** downward acceleration (m/s²) */
  gravity: number
  range: number
  radius: number
  pierce: boolean
  color: string
  /** visual length of the bolt */
  length: number
}

export interface AttackDef {
  id: string
  weapon: WeaponId
  kind: 'light' | 'heavy' | 'launcher' | 'aerial' | 'slam' | 'spin' | 'ranged'
  pose: Pose
  startup: number
  active: number
  recovery: number
  hitbox?: HitboxDef
  /** re-hit the same target every N frames while active (0 = once per swing) */
  multiHit?: number
  damage: number
  posture: number
  /** speed pushed along the ground away from the attacker, and upward (negative = spike down) */
  knockback: number
  lift: number
  reaction: Reaction
  /** seconds */
  hitstop: number
  shake: number
  fovPunch?: number
  /** cancels open from this frame (counted from the start) to the end */
  cancel: { from: number; into: CancelInto[] }
  /** extra, earlier cancels that open only if the attack connected */
  onHitCancel?: { from: number; into: CancelInto[] }
  /** forward speed added at the start of the active window */
  lunge?: number
  /** player upward speed at startup (aerials hang in the air) */
  selfLift?: number
  /** gravity multiplier on the player while the attack plays */
  selfGravity?: number
  /** jump-cancelling this attack (on hit) launches the player this high: follow a launched enemy */
  jumpFollow?: number
  /** dive speed for slams: startup ends when the player lands */
  dive?: number
  projectile?: ProjectileDef
  /** player movement speed cap while the attack plays */
  moveSpeed?: number
  vfx: string
  sfx: string
  hitSfx: string
}

const ALL: CancelInto[] = ['light', 'heavy', 'dodge', 'jump', 'guard', 'swap']
const DEF_ONLY: CancelInto[] = ['dodge', 'jump', 'guard', 'swap']

export const ATTACKS: Record<string, AttackDef> = {
  // ---------------- katana: light chain ----------------
  k_l1: {
    id: 'k_l1', weapon: 'katana', kind: 'light', pose: 'slashR',
    startup: 6, active: 4, recovery: 14,
    hitbox: { shape: 'arc', range: 2.5, arc: 140, height: 1.1, offset: [0, 0.1, 0] },
    damage: 10, posture: 6, knockback: 3.5, lift: 0, reaction: 'flinch',
    hitstop: 0.05, shake: 0.12, cancel: { from: 12, into: ALL }, lunge: 3, moveSpeed: 1.2,
    vfx: 'slash', sfx: 'swing', hitSfx: 'hit',
  },
  k_l2: {
    id: 'k_l2', weapon: 'katana', kind: 'light', pose: 'slashL',
    startup: 6, active: 4, recovery: 14,
    hitbox: { shape: 'arc', range: 2.5, arc: 140, height: 1.1, offset: [0, 0.1, 0] },
    damage: 11, posture: 7, knockback: 3.5, lift: 0, reaction: 'flinch',
    hitstop: 0.05, shake: 0.12, cancel: { from: 12, into: ALL }, lunge: 3, moveSpeed: 1.2,
    vfx: 'slash', sfx: 'swing', hitSfx: 'hit',
  },
  k_l3: {
    id: 'k_l3', weapon: 'katana', kind: 'light', pose: 'thrust',
    startup: 7, active: 4, recovery: 16,
    hitbox: { shape: 'capsule', from: [0, 0.2, 0.3], to: [0, 0.2, 2.9], radius: 0.6 },
    damage: 13, posture: 9, knockback: 5, lift: 0, reaction: 'flinch',
    hitstop: 0.06, shake: 0.15, cancel: { from: 14, into: ALL }, lunge: 6, moveSpeed: 1.2,
    vfx: 'thrust', sfx: 'swing', hitSfx: 'hit',
  },
  k_l4: {
    id: 'k_l4', weapon: 'katana', kind: 'light', pose: 'overhead',
    startup: 10, active: 5, recovery: 24,
    hitbox: { shape: 'arc', range: 2.9, arc: 120, height: 1.3, offset: [0, 0.1, 0] },
    damage: 22, posture: 16, knockback: 8, lift: 2, reaction: 'knockdown',
    hitstop: 0.09, shake: 0.3, fovPunch: 3, cancel: { from: 30, into: DEF_ONLY }, lunge: 5, moveSpeed: 1,
    vfx: 'slashHeavy', sfx: 'swingHeavy', hitSfx: 'hit',
  },
  // ---------------- katana: heavy ----------------
  k_h1: {
    id: 'k_h1', weapon: 'katana', kind: 'heavy', pose: 'overhead',
    startup: 16, active: 5, recovery: 22,
    hitbox: { shape: 'arc', range: 3.0, arc: 100, height: 1.4, offset: [0, 0.1, 0] },
    damage: 24, posture: 22, knockback: 7, lift: 0, reaction: 'stagger',
    hitstop: 0.1, shake: 0.35, fovPunch: 4,
    cancel: { from: 34, into: ALL }, onHitCancel: { from: 24, into: ['heavy', 'dodge', 'jump'] },
    lunge: 4, moveSpeed: 0.6, vfx: 'slashHeavy', sfx: 'swingHeavy', hitSfx: 'hit',
  },
  k_h2: {
    id: 'k_h2', weapon: 'katana', kind: 'heavy', pose: 'slashR',
    startup: 14, active: 6, recovery: 26,
    hitbox: { shape: 'arc', range: 3.2, arc: 210, height: 1.4, offset: [0, 0.1, 0] },
    damage: 30, posture: 30, knockback: 10, lift: 3, reaction: 'knockdown',
    hitstop: 0.12, shake: 0.45, fovPunch: 5, cancel: { from: 38, into: DEF_ONLY },
    lunge: 5, moveSpeed: 0.6, vfx: 'slashHeavy', sfx: 'swingHeavy', hitSfx: 'hit',
  },
  k_spin: {
    id: 'k_spin', weapon: 'katana', kind: 'spin', pose: 'spin',
    startup: 6, active: 18, recovery: 12, multiHit: 6,
    hitbox: { shape: 'arc', range: 3.3, arc: 360, height: 1.3, offset: [0, 0.1, 0] },
    damage: 12, posture: 9, knockback: 6, lift: 0, reaction: 'stagger',
    hitstop: 0.06, shake: 0.25, fovPunch: 3, cancel: { from: 30, into: ALL }, moveSpeed: 3,
    vfx: 'spin', sfx: 'swingHeavy', hitSfx: 'hit',
  },
  // ---------------- katana: launcher, aerials, slam ----------------
  k_launch: {
    id: 'k_launch', weapon: 'katana', kind: 'launcher', pose: 'rising',
    startup: 9, active: 5, recovery: 20,
    hitbox: { shape: 'arc', range: 2.6, arc: 110, height: 1.3, offset: [0, 0.2, 0] },
    damage: 12, posture: 10, knockback: 1, lift: 12.5, reaction: 'launch',
    hitstop: 0.08, shake: 0.22, fovPunch: 2,
    cancel: { from: 24, into: ['jump', 'dodge', 'guard', 'swap'] }, onHitCancel: { from: 13, into: ['jump'] },
    jumpFollow: 12.5, lunge: 3, moveSpeed: 0.8, vfx: 'rising', sfx: 'swingHeavy', hitSfx: 'hit',
  },
  k_a1: {
    id: 'k_a1', weapon: 'katana', kind: 'aerial', pose: 'slashR',
    startup: 5, active: 4, recovery: 12,
    hitbox: { shape: 'arc', range: 2.6, arc: 160, height: 1.8, offset: [0, 0, 0] },
    damage: 9, posture: 6, knockback: 0.8, lift: 5, reaction: 'launch',
    hitstop: 0.05, shake: 0.12, cancel: { from: 10, into: ['light', 'heavy', 'jump', 'swap'] },
    selfLift: 3.6, selfGravity: 0.2, moveSpeed: 1.5, vfx: 'slash', sfx: 'swing', hitSfx: 'hit',
  },
  k_a2: {
    id: 'k_a2', weapon: 'katana', kind: 'aerial', pose: 'slashL',
    startup: 5, active: 4, recovery: 12,
    hitbox: { shape: 'arc', range: 2.6, arc: 160, height: 1.8, offset: [0, 0, 0] },
    damage: 10, posture: 7, knockback: 0.8, lift: 5, reaction: 'launch',
    hitstop: 0.05, shake: 0.12, cancel: { from: 10, into: ['light', 'heavy', 'jump', 'swap'] },
    selfLift: 3.4, selfGravity: 0.2, moveSpeed: 1.5, vfx: 'slash', sfx: 'swing', hitSfx: 'hit',
  },
  k_a3: {
    id: 'k_a3', weapon: 'katana', kind: 'aerial', pose: 'overhead',
    startup: 8, active: 5, recovery: 16,
    hitbox: { shape: 'arc', range: 2.8, arc: 140, height: 1.9, offset: [0, -0.2, 0] },
    damage: 16, posture: 12, knockback: 3, lift: -16, reaction: 'slam',
    hitstop: 0.09, shake: 0.3, fovPunch: 3, cancel: { from: 20, into: ['heavy', 'jump', 'swap'] },
    selfLift: 2, selfGravity: 0.35, moveSpeed: 1.2, vfx: 'slashHeavy', sfx: 'swingHeavy', hitSfx: 'hit',
  },
  k_slam: {
    id: 'k_slam', weapon: 'katana', kind: 'slam', pose: 'slam',
    // startup = hover before the dive; the dive lasts until landing, then the shockwave is active
    startup: 8, active: 4, recovery: 22, dive: 30,
    hitbox: { shape: 'arc', range: 3.8, arc: 360, height: 1.2, offset: [0, -0.3, 0] },
    damage: 20, posture: 20, knockback: 8, lift: 6, reaction: 'knockdown',
    hitstop: 0.12, shake: 0.6, fovPunch: 6, cancel: { from: 26, into: ALL }, selfLift: 4, moveSpeed: 0.5,
    vfx: 'shockwave', sfx: 'slam', hitSfx: 'hit',
  },
  // ---------------- energy bow ----------------
  b_shot: {
    id: 'b_shot', weapon: 'bow', kind: 'ranged', pose: 'bow',
    startup: 7, active: 1, recovery: 12,
    projectile: { speed: 46, gravity: 4, range: 45, radius: 0.28, pierce: false, color: '#8ff7ff', length: 1.1 },
    damage: 8, posture: 4, knockback: 2, lift: 0, reaction: 'flinch',
    hitstop: 0.03, shake: 0.06, cancel: { from: 9, into: ALL }, moveSpeed: 2.5,
    vfx: 'bolt', sfx: 'tkThrow', hitSfx: 'hitWeak',
  },
  b_air: {
    id: 'b_air', weapon: 'bow', kind: 'ranged', pose: 'bow',
    startup: 6, active: 1, recovery: 12,
    projectile: { speed: 46, gravity: 4, range: 45, radius: 0.28, pierce: false, color: '#8ff7ff', length: 1.1 },
    damage: 8, posture: 4, knockback: 2, lift: 0, reaction: 'flinch',
    hitstop: 0.03, shake: 0.06, cancel: { from: 8, into: ALL }, selfLift: 2.6, selfGravity: 0.25, moveSpeed: 2,
    vfx: 'bolt', sfx: 'tkThrow', hitSfx: 'hitWeak',
  },
  b_power: {
    id: 'b_power', weapon: 'bow', kind: 'ranged', pose: 'bowPower',
    startup: 4, active: 1, recovery: 22,
    projectile: { speed: 72, gravity: 0, range: 60, radius: 0.5, pierce: true, color: '#e0b3ff', length: 2.2 },
    damage: 26, posture: 24, knockback: 7, lift: 1, reaction: 'stagger',
    hitstop: 0.08, shake: 0.25, fovPunch: -4, cancel: { from: 16, into: ALL }, moveSpeed: 1,
    vfx: 'boltPower', sfx: 'tkThrow', hitSfx: 'hit',
  },
}

export interface WeaponDef {
  id: WeaponId
  name: string
  slot: Slot
  light: string[]
  heavy: string[]
  launcher?: string
  aerial: string[]
  slam?: string
  /** hold heavy this long to get the charged variant */
  chargeTime: number
  charged: string
  /** damage multiplier per blade upgrade level */
  upgradeScale: number
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  katana: {
    id: 'katana', name: 'Katana', slot: 'melee',
    light: ['k_l1', 'k_l2', 'k_l3', 'k_l4'],
    heavy: ['k_h1', 'k_h2'],
    launcher: 'k_launch',
    aerial: ['k_a1', 'k_a2', 'k_a3'],
    slam: 'k_slam',
    chargeTime: 0.55,
    charged: 'k_spin',
    upgradeScale: 0.2,
  },
  bow: {
    id: 'bow', name: 'Energy Bow', slot: 'ranged',
    light: ['b_shot'],
    heavy: ['b_shot'],
    aerial: ['b_air', 'b_air', 'b_air'],
    chargeTime: 0.6,
    charged: 'b_power',
    upgradeScale: 0.1,
  },
}

export const LOADOUT: Record<Slot, WeaponId> = { melee: 'katana', ranged: 'bow' }

export const COMBAT = {
  /** buffered inputs live this long (s) */
  inputBuffer: 0.25,
  /** after a chain ends, the next light press continues it within this window (s) */
  comboWindow: 0.35,
  /** heavy held this long counts as a charge (mouse: hold still) */
  holdToCharge: 0.3,
  /** weapon swap animation when not cancelling (s); swap-cancel bonus */
  swapTime: 0.22,
  swapCancelBonus: 1.2,
  /** perfect dodge: hit arrives within this long after the dodge starts */
  perfectDodgeWindow: 0.15,
  perfectDodgeSlowmo: 0.25,
  perfectDodgeSlowTime: 0.7,
  /** parry: guard pressed within this long before the hit */
  parryWindow: 0.12,
  parryPosture: 40,
  /** counter window after a perfect dodge or parry, and its bonuses */
  counterWindow: 1.2,
  counterDamage: 1.5,
  counterPosture: 2,
  /** guard */
  guardChip: 0.15,
  guardPosturePerDamage: 2.4,
  guardArcDeg: 200,
  guardMoveSpeed: 2,
  playerPostureMax: 100,
  postureRegen: 30,
  postureRegenDelay: 1,
  guardBreakStun: 1.1,
  /** aerial juggles: each air hit raises target gravity and lowers lift */
  juggleGravityStep: 0.22,
  juggleLiftFalloff: 0.12,
  juggleCap: 10,
  /** a player may chain this many aerial attacks before landing */
  maxAirAttacks: 6,
  /** posture regenerates on targets after this delay */
  targetPostureDelay: 2,
  targetPostureRegen: 18,
  postureBreakStun: 1.6,
  postureBreakDamage: 1.5,
}
