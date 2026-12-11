// Ability registry (brief §14). Every ability carries the full schema; the
// AbilityManager runs implemented ones frame-timed (startup → active → recovery).
// Starters fill all four slots before the first boss; each boss unlocks one.

export type DamageType = 'shadow' | 'spirit' | 'none' | 'wisteria' | 'fox' | 'umbral' | 'space'
export type Targeting = 'self' | 'direction' | 'target' | 'area'

export interface AbilityDef {
  id: string
  displayName: string
  description: string
  /** icon / preview key (ui/AbilityPreview.jsx) */
  icon: string
  damage: number
  damageType: DamageType
  posture: number
  /** metres */
  range: number
  targeting: Targeting
  /** seconds */
  cooldown: number
  energyCost: number
  animation: string
  vfx: string[]
  sfx: string
  /** frames at 60 fps */
  startup: number
  active: number
  recovery: number
  unlockCondition: { type: 'starter' } | { type: 'boss'; boss: string; bossName: string }
  /** colour used by the HUD slot and previews */
  color: string
  /** extra per-ability parameters */
  params?: Record<string, number>
  upgrades?: { level: number; description: string; changes: Partial<Pick<AbilityDef, 'damage' | 'cooldown' | 'energyCost' | 'range'>> }[]
  /** false = defined for later phases, shown locked in the loadout */
  implemented: boolean
}

export const ABILITIES: Record<string, AbilityDef> = {
  // ---------------------------------------------------------------- starters
  echo_pulse: {
    id: 'echo_pulse',
    displayName: 'Echo Pulse',
    description: 'A ring of force bursts out around you, staggering anything close and popping shades.',
    icon: 'pulse',
    damage: 14,
    damageType: 'spirit',
    posture: 18,
    range: 4.5,
    targeting: 'area',
    cooldown: 7,
    energyCost: 20,
    animation: 'cast_ground',
    vfx: ['shockwave', 'spark'],
    sfx: 'echo',
    startup: 10,
    active: 2,
    recovery: 14,
    unlockCondition: { type: 'starter' },
    color: '#8ff7ff',
    params: { knockback: 9 },
    upgrades: [{ level: 2, description: 'Wider ring', changes: { range: 5.5 } }],
    implemented: true,
  },
  spirit_bolt: {
    id: 'spirit_bolt',
    displayName: 'Spirit Bolt',
    description: 'A fast bolt of spirit light toward your target. Long range, short cooldown.',
    icon: 'bolt',
    damage: 16,
    damageType: 'spirit',
    posture: 10,
    range: 34,
    targeting: 'target',
    cooldown: 4,
    energyCost: 12,
    animation: 'cast_forward',
    vfx: ['bolt'],
    sfx: 'fireCast',
    startup: 8,
    active: 1,
    recovery: 12,
    unlockCondition: { type: 'starter' },
    color: '#b9e8ff',
    params: { speed: 40 },
    upgrades: [{ level: 2, description: 'Faster cooldown', changes: { cooldown: 3 } }],
    implemented: true,
  },
  guard_ward: {
    id: 'guard_ward',
    displayName: 'Guard Ward',
    description: 'A brief barrier: incoming damage is reduced by 60% for 2.5 s.',
    icon: 'ward',
    damage: 0,
    damageType: 'none',
    posture: 0,
    range: 0,
    targeting: 'self',
    cooldown: 12,
    energyCost: 25,
    animation: 'cast_self',
    vfx: ['ward'],
    sfx: 'heal',
    startup: 6,
    active: 1,
    recovery: 8,
    unlockCondition: { type: 'starter' },
    color: '#a6ffcf',
    params: { duration: 2.5, reduction: 0.6 },
    implemented: true,
  },
  // ---------------------------------------------------------------- boss rewards
  shadow_step: {
    id: 'shadow_step',
    displayName: 'Shadow Step',
    description: 'Sink into shadow and reappear about 8 m away in the direction you move. Invulnerable for a moment as you emerge.',
    icon: 'step',
    damage: 0,
    damageType: 'shadow',
    posture: 0,
    range: 8,
    targeting: 'direction',
    cooldown: 6,
    energyCost: 15,
    animation: 'shadow_sink',
    vfx: ['shadow_puff', 'shockwave'],
    sfx: 'dodge',
    startup: 6,
    active: 1,
    recovery: 8,
    unlockCondition: { type: 'boss', boss: 'ren', bossName: 'Ren Arata' },
    color: '#8f7bff',
    params: { exitIframes: 0.35 },
    implemented: true,
  },
  wisteria_bind: {
    id: 'wisteria_bind',
    displayName: 'Wisteria Bind',
    description: 'Vines erupt under your target and root it for 1.2 s (0.6 s on bosses in their final phase).',
    icon: 'bind',
    damage: 8,
    damageType: 'wisteria',
    posture: 10,
    range: 14,
    targeting: 'target',
    cooldown: 10,
    energyCost: 20,
    animation: 'cast_forward',
    vfx: ['vines', 'shockwave'],
    sfx: 'spore',
    startup: 10,
    active: 1,
    recovery: 12,
    unlockCondition: { type: 'boss', boss: 'kurohana', bossName: 'Kurohana Ren' },
    color: '#b89cff',
    params: { root: 1.2 },
    implemented: true,
  },
  foxfire_dash: {
    id: 'foxfire_dash',
    displayName: 'Foxfire Dash',
    description: 'A curved spirit dash of about 10 m that leaves a foxfire orb behind; the orb drifts at the nearest target and bursts.',
    icon: 'fox',
    damage: 14,
    damageType: 'fox',
    posture: 12,
    range: 10,
    targeting: 'direction',
    cooldown: 7,
    energyCost: 18,
    animation: 'dash',
    vfx: ['foxfire', 'trail'],
    sfx: 'dodge',
    startup: 3,
    active: 1,
    recovery: 8,
    unlockCondition: { type: 'boss', boss: 'kiriko', bossName: 'Kiriko' },
    color: '#9fd8ff',
    params: { dashTime: 0.24, bend: 3, iframes: 0.25, orbSpeed: 7 },
    implemented: true,
  },
  umbral_arms: {
    id: 'umbral_arms',
    displayName: 'Umbral Arms',
    description: 'Two shadow arms rise over your shoulders for a 3-hit construct combo: two sweeping swipes, then a slam that staggers.',
    icon: 'arms',
    // per hit; the slam uses damage * slamMul
    damage: 9,
    damageType: 'umbral',
    posture: 12,
    range: 4,
    targeting: 'area',
    cooldown: 12,
    energyCost: 30,
    animation: 'cast_ground',
    vfx: ['shadow_arms', 'shockwave'],
    sfx: 'slam',
    startup: 8,
    active: 48,
    recovery: 10,
    unlockCondition: { type: 'boss', boss: 'kazuki', bossName: 'Kazuki Araya' },
    color: '#d6455a',
    params: { hit2: 0.3, hit3: 0.68, arc: 150, slamMul: 1.8, slamRadius: 3.2, slamReach: 2.2, knockback: 9 },
    implemented: true,
  },
  spatial_drunkenness: {
    id: 'spatial_drunkenness', displayName: 'Spatial Drunkenness', description: 'Limited teleport / reposition.', icon: 'space', damage: 0, damageType: 'space', posture: 0, range: 14, targeting: 'direction', cooldown: 16, energyCost: 25, animation: 'cast_self', vfx: [], sfx: 'echo', startup: 8, active: 1, recovery: 10,
    unlockCondition: { type: 'boss', boss: 'shuzan', bossName: 'Shuzan Kagorō' }, color: '#d4b96b', implemented: false,
  },
}

export const STARTER_LOADOUT: (string | null)[] = ['echo_pulse', 'spirit_bolt', 'guard_ward', null]
export const ABILITY_ORDER = ['echo_pulse', 'spirit_bolt', 'guard_ward', 'shadow_step', 'wisteria_bind', 'foxfire_dash', 'umbral_arms', 'spatial_drunkenness']
