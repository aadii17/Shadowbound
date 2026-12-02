// Character toon material (brief §2.1 / §2.2). Extends three's MeshToonMaterial
// (so skinning, morphs, shadows and emissive keep working) with:
//   - analytic 2–3 band ramp with a soft edge (no gradient texture)
//   - tinted shadow colour (purple-navy, never grey)
//   - fresnel rim light
//   - "angel ring" specular band for hair
//   - flattened lighting normals for faces so shadows don't look dirty
// Uniforms live in material.userData.toon and can be tweaked live (look-dev panel).
import * as THREE from 'three'

export interface ToonOptions {
  color?: THREE.ColorRepresentation
  map?: THREE.Texture | null
  emissive?: THREE.ColorRepresentation
  emissiveIntensity?: number
  /** shadow-side multiplier colour (purple-navy by default) */
  shadowTint?: THREE.ColorRepresentation
  /** band thresholds on (N·L * 0.5 + 0.5): shadow→mid, mid→lit */
  bands?: [number, number]
  /** brightness of the middle band (0 = two bands only) */
  mid?: number
  /** edge softness of each band */
  soft?: number
  rimColor?: THREE.ColorRepresentation
  rimStrength?: number
  rimWidth?: number
  /** hair "angel ring" highlight */
  hairRing?: { color?: THREE.ColorRepresentation; strength?: number; height?: number; width?: number }
  /** 0..1: bend lighting normals toward the camera (faces) */
  flatten?: number
  name?: string
  transparent?: boolean
  side?: THREE.Side
}

export const TOON_DEFAULTS = {
  shadowTint: '#5a4c8f',
  bands: [0.42, 0.62] as [number, number],
  mid: 0.62,
  soft: 0.025,
  rimColor: '#b9a8ff',
  rimStrength: 0.45,
  rimWidth: 0.32,
}

const PARS = /* glsl */ `
uniform vec3 uShadowTint;
uniform float uT1;
uniform float uT2;
uniform float uMid;
uniform float uSoft;
uniform float uFlatten;
uniform vec3 uRimColor;
uniform float uRimStrength;
uniform float uRimWidth;
uniform vec3 uRingColor;
uniform float uRingStrength;
uniform float uRingHeight;
uniform float uRingWidth;
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
  vec3 n = normalize( mix( normal, vec3( 0.0, 0.0, 1.0 ), uFlatten ) );
  float d = dot( n, lightDirection ) * 0.5 + 0.5;
  float b1 = smoothstep( uT1 - uSoft, uT1 + uSoft, d );
  float b2 = smoothstep( uT2 - uSoft, uT2 + uSoft, d );
  float band = b1 * uMid + b2 * ( 1.0 - uMid );
  return mix( uShadowTint, vec3( 1.0 ), band );
}
`

const EXTRA = /* glsl */ `
{
  vec3 toonV = normalize( vViewPosition );
  float ndv = clamp( dot( normal, toonV ), 0.0, 1.0 );
  float rim = ( 1.0 - smoothstep( uRimWidth * 0.35, uRimWidth, ndv ) ) * uRimStrength;
  outgoingLight += uRimColor * rim;
  #ifdef TOON_HAIR_RING
    // a band at a fixed view-space normal height, broken up across the strands
    float ring = 1.0 - smoothstep( 0.0, uRingWidth, abs( normal.y - uRingHeight ) );
    ring *= smoothstep( 0.15, 0.55, ndv );
    ring *= 0.6 + 0.4 * sin( normal.x * 34.0 + normal.z * 11.0 );
    outgoingLight += uRingColor * max( ring, 0.0 ) * uRingStrength;
  #endif
}
`

export function createToonMaterial(o: ToonOptions = {}) {
  const m = new THREE.MeshToonMaterial({
    color: o.color ?? '#ffffff',
    map: o.map ?? null,
    emissive: o.emissive ?? '#000000',
    emissiveIntensity: o.emissiveIntensity ?? 1,
    name: o.name ?? '',
    transparent: o.transparent ?? false,
    side: o.side ?? THREE.FrontSide,
  })
  const bands = o.bands ?? TOON_DEFAULTS.bands
  const ring = o.hairRing
  const u = {
    uShadowTint: { value: new THREE.Color(o.shadowTint ?? TOON_DEFAULTS.shadowTint) },
    uT1: { value: bands[0] },
    uT2: { value: bands[1] },
    uMid: { value: o.mid ?? TOON_DEFAULTS.mid },
    uSoft: { value: o.soft ?? TOON_DEFAULTS.soft },
    uFlatten: { value: o.flatten ?? 0 },
    uRimColor: { value: new THREE.Color(o.rimColor ?? TOON_DEFAULTS.rimColor) },
    uRimStrength: { value: o.rimStrength ?? TOON_DEFAULTS.rimStrength },
    uRimWidth: { value: o.rimWidth ?? TOON_DEFAULTS.rimWidth },
    uRingColor: { value: new THREE.Color(ring?.color ?? '#c9b8ff') },
    uRingStrength: { value: ring ? ring.strength ?? 0.55 : 0 },
    uRingHeight: { value: ring?.height ?? 0.55 },
    uRingWidth: { value: ring?.width ?? 0.09 },
  }
  m.userData.toon = u
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, u)
    if (ring) shader.defines = { ...(shader.defines || {}), TOON_HAIR_RING: '' }
    shader.fragmentShader = shader.fragmentShader.replace('#include <gradientmap_pars_fragment>', PARS)
    const hook = shader.fragmentShader.includes('#include <opaque_fragment>') ? '#include <opaque_fragment>' : '#include <output_fragment>'
    shader.fragmentShader = shader.fragmentShader.replace(hook, EXTRA + '\n' + hook)
  }
  m.customProgramCacheKey = () => 'sb-toon-' + (ring ? 'hair' : 'base')
  return m
}

/** per-material presets for the Ren Arata GLB (material names from the Blender export) */
export function renToonPreset(name: string, src: THREE.Material & { color?: THREE.Color }): ToonOptions {
  const color = src.color ? src.color.clone() : new THREE.Color('#888888')
  const base: ToonOptions = { color, name }
  if (/^M_hair/.test(name))
    return { ...base, shadowTint: '#3d3470', rimStrength: 0.5, hairRing: name === 'M_hair' ? { color: '#a99bff', strength: 0.5, height: 0.5, width: 0.08 } : undefined }
  if (name === 'M_skin' || name === 'M_lips')
    // faces: flattened normals, warm shadow, mostly lit, faint rim
    return { ...base, shadowTint: '#c7a0b4', bands: [0.32, 0.5], mid: 0.75, flatten: 0.45, rimStrength: 0.18, rimColor: '#ffd9e8' }
  if (/^M_(sclera|iris|pupil|eye_hi|lash)/.test(name)) return { ...base, shadowTint: '#8b80b8', bands: [0.2, 0.3], rimStrength: 0 }
  if (name === 'M_metal') return { ...base, color: color.offsetHSL(0, 0, 0.04), shadowTint: '#6c63a0', rimStrength: 0.25, rimColor: '#d0c8ff' }
  // cloth and gear: dark, so the violet accents and the rim carry the read
  return { ...base, shadowTint: '#4a3f82', rimStrength: 0.3 }
}
