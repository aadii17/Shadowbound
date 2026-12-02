// Procedural colour-grade LUT (placeholder until an artist-made .cube exists):
// purple-navy lift in the shadows, gentle S-curve, slightly richer saturation,
// faint warm highlights so lantern light reads against violet magic.
import * as THREE from 'three'
import { LookupTexture } from 'postprocessing'

export interface GradeOptions {
  shadowLift: [number, number, number]
  highlightTint: [number, number, number]
  contrast: number
  saturation: number
}

export const NIGHT_GRADE: GradeOptions = {
  shadowLift: [0.012, 0.005, 0.03],
  highlightTint: [0.025, 0.012, -0.01],
  contrast: 0.18,
  saturation: 1.1,
}

let cached: LookupTexture | null = null

export function gradeLut(o: GradeOptions = NIGHT_GRADE, size = 32): LookupTexture {
  if (cached && o === NIGHT_GRADE) return cached
  const lut = LookupTexture.createNeutral(size)
  const data = lut.image.data as unknown as Float32Array | Uint8Array
  const isFloat = data instanceof Float32Array
  const scale = isFloat ? 1 : 255
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i] / scale
    let g = data[i + 1] / scale
    let b = data[i + 2] / scale
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
    // saturation around luminance
    r = l + (r - l) * o.saturation
    g = l + (g - l) * o.saturation
    b = l + (b - l) * o.saturation
    // S-curve contrast
    const s = (x: number) => x + o.contrast * x * (1 - x) * (2 * x - 1) * 2
    r = s(r)
    g = s(g)
    b = s(b)
    // split tone
    const sh = (1 - l) * (1 - l)
    const hi = l * l
    r += o.shadowLift[0] * sh + o.highlightTint[0] * hi
    g += o.shadowLift[1] * sh + o.highlightTint[1] * hi
    b += o.shadowLift[2] * sh + o.highlightTint[2] * hi
    data[i] = THREE.MathUtils.clamp(r, 0, 1) * scale
    data[i + 1] = THREE.MathUtils.clamp(g, 0, 1) * scale
    data[i + 2] = THREE.MathUtils.clamp(b, 0, 1) * scale
  }
  lut.needsUpdate = true
  if (o === NIGHT_GRADE) cached = lut
  return lut
}
