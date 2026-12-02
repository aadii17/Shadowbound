// Post stack per quality tier (brief §2.2 / §2.4), pmndrs/postprocessing.
//   High:   [env ink edges] → bloom → chromatic aberration (big hits only) → vignette → tone map → LUT → SMAA
//   Medium: bloom → tone map → SMAA
//   Low:    no composer; the renderer tone-maps directly
// Bloom is selective by HDR threshold: only emissive / unlit colours above 1.0 bloom.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { EffectComposer, Bloom, Vignette, ToneMapping, SMAA, ChromaticAberration, LUT } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { InkOutline } from './InkOutline'
import { tier } from '../../game/render/quality.config'
import { gradeLut } from '../../game/render/lut'
import { cameraFx } from '../../game/camera/cameraFx'

export const TONE_MODES = { agx: ToneMappingMode.AGX, aces: ToneMappingMode.ACES_FILMIC }
const RENDERER_TONE = { agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping }

/** keep renderer tone mapping in sync: on only when there is no composer (Low) */
function useRendererToneMapping(post, toneMap, exposure) {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const want = post === 'none' ? RENDERER_TONE[toneMap] ?? THREE.AgXToneMapping : THREE.NoToneMapping
    gl.toneMappingExposure = exposure
    if (gl.toneMapping !== want) {
      gl.toneMapping = want
      scene.traverse((o) => {
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []
        for (const m of mats) m.needsUpdate = true
      })
    }
  }, [gl, scene, post, toneMap, exposure])
}

export default function PostStack({ quality, toneMap = 'agx', exposure = 1, envInk, vignette = 0.45, bloom = 0.55 }) {
  const T = tier(quality)
  useRendererToneMapping(T.post, toneMap, exposure)
  const ca = useRef(null)
  const caOffset = useMemo(() => new THREE.Vector2(0, 0), [])
  const lut = useMemo(() => (T.post === 'full' ? gradeLut() : null), [T.post])
  useFrame(() => {
    const e = ca.current
    if (!e) return
    const k = cameraFx.caAmount()
    e.offset.set(k * 0.006, k * 0.0035)
  })
  if (T.post === 'none') return null
  const ink = (envInk ?? T.envInk !== 'off') && T.post === 'full'
  const mode = TONE_MODES[toneMap] ?? ToneMappingMode.AGX
  if (T.post === 'lite') {
    return (
      <EffectComposer multisampling={0}>
        <Bloom luminanceThreshold={1} luminanceSmoothing={0.1} intensity={bloom} mipmapBlur />
        <ToneMapping mode={mode} />
        <SMAA />
      </EffectComposer>
    )
  }
  const passes = [
    ink && <InkOutline key="ink" thickness={1.15} strength={0.85} color="#1c1a2e" />,
    <Bloom key="bloom" luminanceThreshold={1} luminanceSmoothing={0.1} intensity={bloom} mipmapBlur />,
    <ChromaticAberration key="ca" ref={ca} offset={caOffset} radialModulation modulationOffset={0.25} />,
    <Vignette key="vig" eskil={false} offset={0.3} darkness={vignette} />,
    <ToneMapping key="tm" mode={mode} />,
    <LUT key="lut" lut={lut} tetrahedralInterpolation />,
    <SMAA key="smaa" />,
  ].filter(Boolean)
  return (
    <EffectComposer key={ink ? 'ink' : 'noink'} multisampling={0} enableNormalPass={ink}>
      {passes}
    </EffectComposer>
  )
}
