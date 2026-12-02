import * as THREE from 'three'

export const windUniforms = { uTime: { value: 0 } }

// ---------------------------------------------------------------- toon shading
// a 3-step ramp gives the flat "anime cel" look: deep shadow, shadow, lit.
function makeRamp(steps) {
  const data = new Uint8Array(steps.length * 4)
  steps.forEach((v, i) => {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v
    data[i * 4 + 3] = 255
  })
  const t = new THREE.DataTexture(data, steps.length, 1, THREE.RGBAFormat)
  t.minFilter = THREE.NearestFilter
  t.magFilter = THREE.NearestFilter
  t.generateMipmaps = false
  t.needsUpdate = true
  return t
}
export const RAMP = makeRamp([120, 200, 255])

export function toonMat(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: RAMP, ...opts })
}
export function toonVC(opts = {}) {
  return new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP, ...opts })
}

/** inject a wind sway into a material (works with InstancedMesh) */
export function applyWind(mat, amp = 0.12, freq = 1.0, key = 'w') {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = windUniforms.uTime
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec3 wp = vec3(0.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix[3].xyz;
        #endif
        float k = max(transformed.y, 0.0);
        float ph = uTime * ${(1.6 * freq).toFixed(3)} + wp.x * 0.37 + wp.z * 0.23 + wp.y * 0.17;
        float sway = sin(ph) * 0.7 + sin(ph * 2.3 + 1.7) * 0.3;
        transformed.x += sway * ${amp.toFixed(3)} * k * k;
        transformed.z += cos(ph * 0.8 + 0.6) * ${(amp * 0.6).toFixed(3)} * k * k;`
      )
  }
  mat.customProgramCacheKey = () => `wind-${key}-${amp}-${freq}`
  return mat
}

const cache = {}
export function mat(name) {
  if (cache[name]) return cache[name]
  const T = (c, o = {}) => toonMat(c, o)
  const G = (c, e, i = 2.2) => new THREE.MeshStandardMaterial({ color: c, emissive: e, emissiveIntensity: i, toneMapped: false })
  const defs = {
    // modern concrete palette
    stone: () => T('#c9c5b8'),
    stoneLight: () => T('#e1ddd1'),
    stoneDark: () => T('#9a978d'),
    stoneMoss: () => T('#aab3a2'),
    moss: () => T('#6fa86a'),
    wood: () => T('#9a6b45'),
    woodDark: () => T('#5f4430'),
    gold: () => T('#e8c46a'),
    iron: () => T('#5f666e'),
    bark: () => T('#5e4636'),
    barkDark: () => T('#3e2e26'),
    leaf: () => T('#6aa86a'),
    corrupt: () => T('#3b2a4a'),
    crystalPurple: () => G('#b46bff', '#7a2fd0', 1.6),
    runeCyan: () => G('#8ff0ff', '#4fe0ff'),
    runeOrange: () => G('#ffc27a', '#ff8a2a'),
    runeGold: () => G('#fff2b0', '#ffd25a', 2.4),
    runeDim: () => T('#7a7d7a'),
    glass: () => new THREE.MeshStandardMaterial({ color: '#cff6ff', transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1, depthWrite: false }),
    cloth: () => T('#e86b4a'),
    sand: () => T('#e8d9a6'),
    shrineRed: () => T('#d2482f'),
    asphalt: () => T('#566a6b'),
    teal: () => T('#2f8ea8'),
  }
  cache[name] = defs[name]()
  return cache[name]
}
