import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { G } from '../../game/world'
import { useGame } from '../../game/store'
import { skyState } from './Sky'
import { tier } from '../../game/render/quality.config'

const _sun = new THREE.Vector3()
const _c = new THREE.Vector3()

export default function Lighting() {
  const dir = useRef()
  const hemi = useRef()
  const scene = useThree((s) => s.scene)
  const quality = useGame((s) => s.settings.quality)
  useEffect(() => {
    if (dir.current) scene.add(dir.current.target)
    return () => dir.current && scene.remove(dir.current.target)
  }, [scene])
  useFrame(() => {
    const p = G.player
    const e = G.cam.blend
    // the "sun" sits over the player's shoulder, transported with the camera frame
    const up = _c.copy(p.up)
    _sun.copy(up).multiplyScalar(1.0).addScaledVector(G.cam.fwd, -0.55).addScaledVector(new THREE.Vector3().crossVectors(G.cam.fwd, up), 0.6).normalize()
    if (e < 0.999) _sun.lerp(new THREE.Vector3(0.5, 0.8, 0.35).normalize(), 1 - e).normalize()
    skyState.sun.copy(_sun)
    const center = e > 0.01 ? p.smooth.clone().addScaledVector(G.cam.viewF, 14) : new THREE.Vector3()
    if (dir.current) {
      const d = dir.current
      d.position.copy(center).addScaledVector(_sun, 60)
      d.target.position.copy(center)
      const cam = d.shadow.camera
      const size = e > 0.5 ? 30 : 90
      if (cam.right !== size) {
        cam.left = -size
        cam.right = size
        cam.top = size
        cam.bottom = -size
        cam.updateProjectionMatrix()
      }
    }
    if (hemi.current) hemi.current.position.copy(up.lerp(new THREE.Vector3(0, 1, 0), 1 - e))
  })
  const T = tier(quality)
  const mapSize = T.shadowMapSize
  return (
    <>
      <hemisphereLight ref={hemi} args={['#d8fff6', '#8a9a90', 1.25]} />
      <ambientLight intensity={0.35} color="#ffffff" />
      <directionalLight
        ref={dir}
        color="#fff0d8"
        intensity={2.2}
        castShadow={T.shadows}
        shadow-mapSize={[mapSize, mapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.045}
        shadow-camera-near={1}
        shadow-camera-far={140}
        shadow-radius={1}
      />
    </>
  )
}
