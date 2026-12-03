// Player appearance (brief §6): cosmetic only, never affects combat stats.
// Saved as JSON (inside the save file, exportable on its own) and applied to
// the shared skeleton through components/actors/appearanceRig.js.

export const APPEARANCE_VERSION = 1

export type HairStyle = 'tousled' | 'swept' | 'spiky' | 'long' | 'bob' | 'tied'
export type EyeShape = 'sharp' | 'round' | 'narrow'
export type Brows = 'angled' | 'straight' | 'soft'
export type Mark = 'none' | 'mole' | 'markings' | 'scar'
export type Highlight = 'double' | 'single' | 'star'
export type OutfitStyle = 'tactical' | 'haori' | 'armored'
export type Build = 'slim' | 'standard' | 'broad'
export type BackItem = 'none' | 'scabbard' | 'gourd'
export type AuraFx = 'motes' | 'embers' | 'none'

export interface Appearance {
  version: number
  name: string
  body: { build: Build; height: number }
  face: { skin: string; brows: Brows; mark: Mark }
  hair: { style: HairStyle; base: string; highlight: string }
  eyes: { shape: EyeShape; iris: string; highlight: Highlight; glow: boolean }
  /** overlay = colour of the haori / armour layer (defaults to the coat) */
  outfit: { style: OutfitStyle; coat: string; overlay?: string; trim: string; pants: string; boots: string; gloves: string }
  accessories: { earCuff: boolean; mask: boolean; ornament: boolean; foxEars: boolean; tail?: boolean; charm: boolean; back: BackItem }
  aura: { color: string; fx: AuraFx }
}

export const DEFAULT_APPEARANCE: Appearance = {
  version: APPEARANCE_VERSION,
  name: 'Traveller',
  body: { build: 'standard', height: 1 },
  face: { skin: '#ecd8c6', brows: 'angled', mark: 'none' },
  hair: { style: 'tousled', base: '#2a1f1c', highlight: '#7a4a2e' },
  eyes: { shape: 'sharp', iris: '#5fb8c0', highlight: 'double', glow: false },
  outfit: { style: 'tactical', coat: '#2b303a', trim: '#2fb8c9', pants: '#2c3038', boots: '#1d1f26', gloves: '#2a2622' },
  accessories: { earCuff: true, mask: false, ornament: false, foxEars: false, charm: true, back: 'none' },
  aura: { color: '#4fe0ff', fx: 'motes' },
}

/** boss-inspired starting points (brief §6: parts inspired by the five boss designs) */
export const PRESETS: Record<string, { label: string; patch: Partial<Appearance> }> = {
  shadow: {
    label: 'Shadow (Ren-inspired)',
    patch: {
      hair: { style: 'tousled', base: '#14172c', highlight: '#352c78' },
      eyes: { shape: 'sharp', iris: '#8f88c0', highlight: 'double', glow: false },
      face: { skin: '#e7d5c6', brows: 'angled', mark: 'mole' },
      outfit: { style: 'tactical', coat: '#1c1f2e', trim: '#6a4cff', pants: '#22253a', boots: '#15161f', gloves: '#1c1c24' },
      aura: { color: '#8f7bff', fx: 'motes' },
    },
  },
  wisteria: {
    label: 'Wisteria',
    patch: {
      hair: { style: 'long', base: '#1a1428', highlight: '#b89cff' },
      eyes: { shape: 'round', iris: '#b89cff', highlight: 'star', glow: false },
      outfit: { style: 'haori', coat: '#3a2f55', trim: '#b89cff', pants: '#241f33', boots: '#1a1622', gloves: '#2a2236' },
      accessories: { earCuff: false, mask: false, ornament: true, foxEars: false, charm: false, back: 'none' },
      aura: { color: '#c8a8ff', fx: 'motes' },
    },
  },
  foxfire: {
    label: 'Foxfire',
    patch: {
      hair: { style: 'bob', base: '#d9d2c8', highlight: '#ff6b4a' },
      eyes: { shape: 'round', iris: '#ff9a4a', highlight: 'single', glow: true },
      face: { skin: '#f0dccb', brows: 'soft', mark: 'markings' },
      outfit: { style: 'haori', coat: '#e8e2d8', trim: '#d6455a', pants: '#2a2430', boots: '#1d1a20', gloves: '#3a2a2a' },
      accessories: { earCuff: false, mask: true, ornament: false, foxEars: true, charm: false, back: 'none' },
      aura: { color: '#ff6b4a', fx: 'embers' },
    },
  },
  umbral: {
    label: 'Umbral',
    patch: {
      hair: { style: 'swept', base: '#c9ccd6', highlight: '#8e95a8' },
      eyes: { shape: 'narrow', iris: '#d6455a', highlight: 'single', glow: true },
      outfit: { style: 'armored', coat: '#1a1a22', trim: '#a93c4a', pants: '#16161c', boots: '#121216', gloves: '#1a1a20' },
      accessories: { earCuff: true, mask: false, ornament: false, foxEars: false, charm: false, back: 'scabbard' },
      aura: { color: '#d6455a', fx: 'embers' },
    },
  },
  wanderer: {
    label: 'Wanderer',
    patch: {
      hair: { style: 'long', base: '#bdb6cf', highlight: '#6a3ff7' },
      eyes: { shape: 'narrow', iris: '#6a3ff7', highlight: 'double', glow: false },
      face: { skin: '#e2cdb9', brows: 'straight', mark: 'scar' },
      outfit: { style: 'haori', coat: '#ede7da', trim: '#6a3ff7', pants: '#1b1426', boots: '#2a2220', gloves: '#2a2220' },
      accessories: { earCuff: true, mask: false, ornament: false, foxEars: false, charm: true, back: 'gourd' },
      aura: { color: '#b89cff', fx: 'motes' },
    },
  },
}

export const OPTIONS = {
  build: ['slim', 'standard', 'broad'] as Build[],
  hairStyle: ['tousled', 'swept', 'spiky', 'long', 'bob', 'tied'] as HairStyle[],
  eyeShape: ['sharp', 'round', 'narrow'] as EyeShape[],
  brows: ['angled', 'straight', 'soft'] as Brows[],
  mark: ['none', 'mole', 'markings', 'scar'] as Mark[],
  highlight: ['double', 'single', 'star'] as Highlight[],
  outfit: ['tactical', 'haori', 'armored'] as OutfitStyle[],
  back: ['none', 'scabbard', 'gourd'] as BackItem[],
  auraFx: ['motes', 'embers', 'none'] as AuraFx[],
}

export const SWATCHES = {
  skin: ['#f5e3d3', '#ecd8c6', '#e2cdb9', '#d4b49a', '#b98e6e', '#8d6248', '#5e3f2e'],
  hair: ['#14172c', '#2a1f1c', '#0b0b0f', '#4a2a1a', '#7a5a3a', '#c9ccd6', '#d9d2c8', '#bdb6cf', '#5a1f2e', '#1f3a4a'],
  accent: ['#6a4cff', '#b89cff', '#2fb8c9', '#4fe0ff', '#ff6b4a', '#d6455a', '#d4b96b', '#7dffb0', '#ffffff'],
  cloth: ['#1c1f2e', '#2b303a', '#1a1a22', '#3a2f55', '#e8e2d8', '#ede7da', '#2a3a32', '#4a2a2a'],
  iris: ['#8f88c0', '#5fb8c0', '#b89cff', '#ff9a4a', '#d6455a', '#6a3ff7', '#7dbf6a', '#c9a24a'],
}

const HEX = /^#[0-9a-f]{6}$/i
const pick = <T extends string>(v: unknown, list: T[], d: T): T => (list.includes(v as T) ? (v as T) : d)
const col = (v: unknown, d: string) => (typeof v === 'string' && HEX.test(v) ? v : d)

/** fill gaps / reject bad values so imported JSON can't break the rig */
export function sanitizeAppearance(raw: unknown): Appearance {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const r = (raw && typeof raw === 'object' ? raw : {}) as any
  const d = DEFAULT_APPEARANCE
  return {
    version: APPEARANCE_VERSION,
    name: typeof r.name === 'string' && r.name.trim() ? r.name.trim().slice(0, 20) : d.name,
    body: { build: pick(r.body?.build, OPTIONS.build, d.body.build), height: Math.min(1.06, Math.max(0.94, Number(r.body?.height) || 1)) },
    face: { skin: col(r.face?.skin, d.face.skin), brows: pick(r.face?.brows, OPTIONS.brows, d.face.brows), mark: pick(r.face?.mark, OPTIONS.mark, d.face.mark) },
    hair: { style: pick(r.hair?.style, OPTIONS.hairStyle, d.hair.style), base: col(r.hair?.base, d.hair.base), highlight: col(r.hair?.highlight, d.hair.highlight) },
    eyes: { shape: pick(r.eyes?.shape, OPTIONS.eyeShape, d.eyes.shape), iris: col(r.eyes?.iris, d.eyes.iris), highlight: pick(r.eyes?.highlight, OPTIONS.highlight, d.eyes.highlight), glow: !!r.eyes?.glow },
    outfit: {
      style: pick(r.outfit?.style, OPTIONS.outfit, d.outfit.style),
      coat: col(r.outfit?.coat, d.outfit.coat),
      overlay: col(r.outfit?.overlay, col(r.outfit?.coat, d.outfit.coat)),
      trim: col(r.outfit?.trim, d.outfit.trim),
      pants: col(r.outfit?.pants, d.outfit.pants),
      boots: col(r.outfit?.boots, d.outfit.boots),
      gloves: col(r.outfit?.gloves, d.outfit.gloves),
    },
    accessories: {
      earCuff: r.accessories?.earCuff ?? d.accessories.earCuff,
      mask: !!r.accessories?.mask,
      ornament: !!r.accessories?.ornament,
      foxEars: !!r.accessories?.foxEars,
      tail: !!r.accessories?.tail,
      charm: r.accessories?.charm ?? d.accessories.charm,
      back: pick(r.accessories?.back, OPTIONS.back, d.accessories.back),
    },
    aura: { color: col(r.aura?.color, d.aura.color), fx: pick(r.aura?.fx, OPTIONS.auraFx, d.aura.fx) },
  }
}

export function applyPreset(base: Appearance, key: string): Appearance {
  const p = PRESETS[key]
  if (!p) return base
  const out = structuredClone(base) as Appearance
  for (const [k, v] of Object.entries(p.patch)) (out as unknown as Record<string, unknown>)[k] = { ...(out as unknown as Record<string, object>)[k], ...(v as object) }
  return sanitizeAppearance(out)
}

export function randomAppearance(name = 'Traveller'): Appearance {
  const r = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]
  return sanitizeAppearance({
    name,
    body: { build: r(OPTIONS.build), height: 0.96 + Math.random() * 0.08 },
    face: { skin: r(SWATCHES.skin), brows: r(OPTIONS.brows), mark: r(OPTIONS.mark) },
    hair: { style: r(OPTIONS.hairStyle), base: r(SWATCHES.hair), highlight: r(SWATCHES.accent) },
    eyes: { shape: r(OPTIONS.eyeShape), iris: r(SWATCHES.iris), highlight: r(OPTIONS.highlight), glow: Math.random() < 0.25 },
    outfit: { style: r(OPTIONS.outfit), coat: r(SWATCHES.cloth), trim: r(SWATCHES.accent), pants: r(SWATCHES.cloth), boots: '#1d1f26', gloves: '#2a2622' },
    accessories: { earCuff: Math.random() < 0.5, mask: Math.random() < 0.2, ornament: Math.random() < 0.2, foxEars: Math.random() < 0.15, charm: Math.random() < 0.5, back: r(OPTIONS.back) },
    aura: { color: r(SWATCHES.accent), fx: r(OPTIONS.auraFx) },
  })
}
