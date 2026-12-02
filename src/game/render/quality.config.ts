// Quality tiers (brief §2.4). Selected in Settings → Graphics quality.

export type Tier = 'high' | 'medium' | 'low'

export interface TierSettings {
  label: string
  /** full: bloom, SMAA, vignette, LUT grade, hit chromatic aberration · lite: bloom + SMAA · none: tone mapping only */
  post: 'full' | 'lite' | 'none'
  shadows: boolean
  shadowMapSize: number
  /** cheap blob decal under characters when real shadows are off */
  blobShadows: boolean
  /** multiplier on particle counts */
  particles: number
  /** multiplier on the device pixel ratio */
  renderScale: number
  fpsTarget: number
  /** screen-space ink edges on the environment (characters always get hull outlines) */
  envInk: 'normal' | 'off'
}

export const QUALITY: Record<Tier, TierSettings> = {
  high: {
    label: 'High',
    post: 'full',
    shadows: true,
    shadowMapSize: 2048,
    blobShadows: false,
    particles: 1,
    renderScale: 1,
    fpsTarget: 60,
    envInk: 'normal',
  },
  medium: {
    label: 'Medium',
    post: 'lite',
    shadows: true,
    shadowMapSize: 1024,
    blobShadows: false,
    particles: 0.7,
    renderScale: 0.85,
    fpsTarget: 60,
    envInk: 'off',
  },
  low: {
    label: 'Low',
    post: 'none',
    shadows: false,
    shadowMapSize: 512,
    blobShadows: true,
    particles: 0.4,
    renderScale: 0.7,
    fpsTarget: 30,
    envInk: 'off',
  },
}

export function tier(q: string | undefined): TierSettings {
  return QUALITY[(q as Tier) in QUALITY ? (q as Tier) : 'medium']
}

/** pixel ratio for a tier (capped at 2 to protect high-DPI laptops) */
export function tierDpr(q: string | undefined) {
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1
  return Math.max(0.5, Math.min(2, dpr) * tier(q).renderScale)
}
