// Screen-space "ink" outlines: edges are found from depth discontinuities and
// normal creases, then drawn as dark lines over the cel-shaded image.
import { forwardRef, useContext, useMemo } from 'react'
import { Effect, EffectAttribute, BlendFunction } from 'postprocessing'
import { EffectComposerContext } from '@react-three/postprocessing'
import * as THREE from 'three'

const frag = /* glsl */ `
uniform sampler2D tNormal;
uniform float uUseNormal;
uniform vec3 uLine;
uniform float uThick;
uniform float uStrength;

float lin(vec2 uv) {
  return -getViewZ(readDepth(uv));
}
vec3 nrm(vec2 uv) {
  return texture2D(tNormal, uv).xyz * 2.0 - 1.0;
}
void mainImage(const in vec4 inputColor, const in vec2 uv, const in float depth, out vec4 outputColor) {
  if (depth >= 0.9999) { outputColor = inputColor; return; }
  vec2 t = texelSize * uThick;
  float d = -getViewZ(depth);
  float dl = lin(uv - vec2(t.x, 0.0));
  float dr = lin(uv + vec2(t.x, 0.0));
  float du = lin(uv + vec2(0.0, t.y));
  float dd = lin(uv - vec2(0.0, t.y));
  // silhouette: a neighbour much further away / closer
  float sil = max(max(abs(dl - d), abs(dr - d)), max(abs(du - d), abs(dd - d))) / max(d, 0.5);
  float edge = smoothstep(0.035, 0.09, sil);
  // creases: second derivative of depth
  float lap = abs(dl + dr + du + dd - 4.0 * d) / max(d, 0.5);
  edge = max(edge, smoothstep(0.012, 0.03, lap) * 0.8);
  if (uUseNormal > 0.5) {
    vec3 n = nrm(uv);
    float nd = 0.0;
    nd = max(nd, 1.0 - dot(n, nrm(uv - vec2(t.x, 0.0))));
    nd = max(nd, 1.0 - dot(n, nrm(uv + vec2(t.x, 0.0))));
    nd = max(nd, 1.0 - dot(n, nrm(uv + vec2(0.0, t.y))));
    nd = max(nd, 1.0 - dot(n, nrm(uv - vec2(0.0, t.y))));
    edge = max(edge, smoothstep(0.25, 0.45, nd));
  }
  // thin out lines with distance so far scenery stays readable
  edge *= 1.0 - smoothstep(70.0, 160.0, d);
  outputColor = vec4(mix(inputColor.rgb, uLine, edge * uStrength), inputColor.a);
}
`

class InkOutlineImpl extends Effect {
  constructor({ normalTexture = null, thickness = 1, strength = 0.9, color = '#23262c' } = {}) {
    super('InkOutline', frag, {
      blendFunction: BlendFunction.NORMAL,
      attributes: EffectAttribute.DEPTH,
      uniforms: new Map([
        ['tNormal', new THREE.Uniform(normalTexture)],
        ['uUseNormal', new THREE.Uniform(normalTexture ? 1 : 0)],
        ['uLine', new THREE.Uniform(new THREE.Color(color))],
        ['uThick', new THREE.Uniform(thickness)],
        ['uStrength', new THREE.Uniform(strength)],
      ]),
    })
  }
}

export const InkOutline = forwardRef(function InkOutline({ thickness = 1, strength = 0.9, color = '#23262c' }, ref) {
  const { normalPass } = useContext(EffectComposerContext)
  const effect = useMemo(
    () => new InkOutlineImpl({ normalTexture: normalPass ? normalPass.texture : null, thickness, strength, color }),
    [normalPass, thickness, strength, color]
  )
  return <primitive ref={ref} object={effect} dispose={null} />
})
