// Spiritwood (brief §8): misty forest, spirit lanterns, torii gates, raised
// roots, clear flight corridors, hidden path. Heavy fog, foxfire glows,
// lantern pools of light (safe from Hundred-Tail Illusion).
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { SPIRITWOOD } from '../../game/arena/spiritwood.layout'
import { arenaMood } from '../../game/arena/ArenaManager'
import { tier } from '../../game/render/quality.config'
import { useGame } from '../../game/store'
import { Telegraphs, NightSky } from './ForgottenShrine'
import { Hazards, Shots } from './BossFx'

const env = (color, o = {}) => createToonMaterial({ color, shadowTint: '#1c2244', rimStrength: 0.1, rimColor: '#9fd8ff', ...o })
const MATS = () => ({
  stone: env('#565a6a'),
  wood: env('#4a3d3d'),
  roof: env('#2a2a38'),
  plaster: env('#686a78'),
  torii: env('#7a2d38', { shadowTint: '#3a1a2a' }),
  dark: env('#1f1e2a'),
  trunk: env('#3a3236'),
  canopy: env('#1b2a2c', { shadowTint: '#111a2e' }),
  ground: env('#232a33'),
  moss: env('#24342e'),
})
const glow = (hex, k, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })

/** drifting foxfire wisps */
function Wisps({ origin, count }) {
  const geo = useMemo(() => {
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) p.set([(Math.random() - 0.5) * 60, 0.5 + Math.random() * 7, (Math.random() - 0.5) * 60], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [count])
  const mat = useMemo(() => new THREE.PointsMaterial({ color: new THREE.Color('#9fd8ff').multiplyScalar(2), size: 0.16, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false }), [])
  useFrame((state, dt) => {
    const a = geo.attributes.position
    const t = state.clock.elapsedTime
    for (let i = 0; i < a.count; i++) {
      a.setXYZ(i, a.getX(i) + Math.sin(t * 0.4 + i) * dt * 0.4, a.getY(i) + Math.sin(t * 0.7 + i * 1.7) * dt * 0.25, a.getZ(i) + Math.cos(t * 0.35 + i) * dt * 0.4)
    }
    a.needsUpdate = true
  })
  return <points geometry={geo} material={mat} position={origin} />
}

export default function Spiritwood({ def, onReady }) {
  const quality = useGame((s) => s.settings.quality)
  const T = tier(quality)
  const scene = useThree((s) => s.scene)
  const m = useMemo(MATS, [])
  const origin = def.origin
  const moon = useRef(null)
  const ready = useRef(0)
  const lights = useRef([])
  const floaters = useRef([])
  const poolMat = useMemo(() => glow('#cfe8ff', 0.7, 0.2), [])
  poolMat.blending = THREE.AdditiveBlending
  const mist = useMemo(() => new THREE.MeshBasicMaterial({ color: '#3a4a66', transparent: true, opacity: 0.16, depthWrite: false }), [])
  const lanternCore = useMemo(() => glow('#d8f0ff', 2.6), [])
  const boundaryMat = useMemo(() => glow('#7fa8ff', 0.8, 0.08), [])
  boundaryMat.side = THREE.BackSide

  useEffect(() => {
    const prevBg = scene.background
    const prevFog = scene.fog
    scene.background = new THREE.Color(def.mood.background)
    scene.fog = new THREE.Fog(def.mood.fog, def.mood.fogNear, def.mood.fogFar)
    return () => {
      scene.background = prevBg
      scene.fog = prevFog
    }
  }, [scene, def])
  useEffect(() => {
    const l = moon.current
    if (!l) return
    scene.add(l.target)
    l.target.position.copy(origin)
    return () => scene.remove(l.target)
  }, [scene, origin])

  const floats = useMemo(() => Array.from({ length: 14 }, (_, i) => ({ x: Math.cos(i * 2.4) * (8 + (i % 4) * 5), z: Math.sin(i * 2.4) * (8 + (i % 4) * 5), y: 4 + (i % 3) * 1.6, ph: i })), [])

  useFrame((state) => {
    if (ready.current < 3) {
      ready.current++
      if (ready.current === 3) onReady?.()
    }
    const t = state.clock.elapsedTime
    const e = arenaMood.eclipse
    const ph = Math.max(arenaMood.dusk, arenaMood.eclipseReady)
    if (scene.fog) {
      scene.fog.color.set(def.mood.fog).lerp(new THREE.Color('#2a1a3a'), ph * 0.3).lerp(new THREE.Color('#0a0612'), e * 0.6)
      scene.fog.far = def.mood.fogFar * (1 - ph * 0.12 - e * 0.15)
    }
    if (moon.current) moon.current.intensity = THREE.MathUtils.lerp(1.7, 0.5, e)
    // lantern pools flare during the ultimate (they are the safe spots)
    lights.current.forEach((l) => l && (l.intensity = 5 + e * 9))
    poolMat.opacity = 0.18 + e * 0.45
    floaters.current.forEach((f, i) => f && (f.position.y = floats[i].y + Math.sin(t * 0.8 + floats[i].ph) * 0.4))
  })

  const { blocks, columns, trees, lanterns } = SPIRITWOOD
  return (
    <group>
      <NightSky origin={origin} />
      {T.particles > 0.3 && <Wisps origin={origin} count={Math.round(160 * T.particles)} />}
      <hemisphereLight args={['#2c3a66', '#0a0c14', 0.55]} position={origin} />
      <ambientLight intensity={0.07} color="#9fb8e8" />
      <directionalLight
        ref={moon}
        position={[origin.x - 15, origin.y + 34, origin.z + 18]}
        color="#b8ccff"
        intensity={1.7}
        castShadow={T.shadows}
        shadow-mapSize={[T.shadowMapSize, T.shadowMapSize]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={36}
        shadow-camera-bottom={-36}
        shadow-camera-near={1}
        shadow-camera-far={120}
      />
      <group position={origin}>
        <mesh material={m.ground} position={[0, -0.5, 0]} receiveShadow>
          <cylinderGeometry args={[40, 40, 1, 64]} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={'mo' + i} material={m.moss} position={[Math.cos(i * 1.9) * (6 + (i % 4) * 6), 0.02, Math.sin(i * 1.9) * (6 + (i % 4) * 6)]} rotation={[-Math.PI / 2, 0, i]} receiveShadow>
            <circleGeometry args={[2 + (i % 3), 10]} />
          </mesh>
        ))}
        <mesh material={m.dark} position={[0, 0.03, 18]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3, 18]} />
        </mesh>
        {blocks.map((b, i) => (
          <mesh key={'b' + i} material={m[b.mat]} position={b.pos} rotation={b.rot || [0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={b.size} />
          </mesh>
        ))}
        {columns.map((c, i) => (
          <mesh key={'c' + i} material={m[c.mat]} position={[c.pos[0], c.h / 2, c.pos[2]]} castShadow receiveShadow>
            <cylinderGeometry args={[c.r * (c.mat === 'trunk' ? 0.75 : 1), c.r * (c.mat === 'trunk' ? 1.25 : 1), c.h, c.mat === 'trunk' ? 9 : 14]} />
          </mesh>
        ))}
        {/* high canopies: the space under them stays open for flight */}
        {trees.map((tr, i) => (
          <group key={'cn' + i} position={[tr.pos[0], tr.h - 3, tr.pos[2]]}>
            <mesh material={m.canopy} castShadow>
              <coneGeometry args={[4.2, 6, 8]} />
            </mesh>
            <mesh material={m.canopy} position={[0, 3, 0]} castShadow>
              <coneGeometry args={[3, 4.5, 8]} />
            </mesh>
          </group>
        ))}
        {lanterns.map((p, i) => (
          <group key={'l' + i} position={p}>
            <mesh material={m.stone} position={[0, 2.05, 0]} castShadow>
              <coneGeometry args={[0.55, 0.4, 6]} />
            </mesh>
            <mesh material={lanternCore} position={[0, 1.65, 0]}>
              <cylinderGeometry args={[0.2, 0.2, 0.34, 8]} />
            </mesh>
            <pointLight ref={(l) => (lights.current[i] = l)} color="#cfe8ff" intensity={5} distance={9} decay={2} position={[0, 1.7, 0]} />
            <mesh material={poolMat} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[SPIRITWOOD.safeRadius, 32]} />
            </mesh>
          </group>
        ))}
        {/* floating spirit lanterns */}
        {floats.map((f, i) => (
          <mesh key={'fl' + i} ref={(x) => (floaters.current[i] = x)} material={lanternCore} position={[f.x, f.y, f.z]} scale={[0.18, 0.26, 0.18]}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
        ))}
        {/* heavy low mist */}
        {[0.4, 1.1, 1.9].map((y) => (
          <mesh key={y} material={mist} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[38, 32]} />
          </mesh>
        ))}
        {Array.from({ length: 30 }, (_, i) => {
          const a = (i / 30) * Math.PI * 2
          return (
            <mesh key={'w' + i} material={m.trunk} position={[Math.cos(a) * (SPIRITWOOD.radius + 1.2), 3, Math.sin(a) * (SPIRITWOOD.radius + 1.2)]} castShadow>
              <cylinderGeometry args={[1.1, 1.4, 6, 8]} />
            </mesh>
          )
        })}
        <mesh material={boundaryMat} position={[0, 15, 0]}>
          <cylinderGeometry args={[SPIRITWOOD.radius + 2, SPIRITWOOD.radius + 2, 30, 64, 1, true]} />
        </mesh>
      </group>
      <RigidBody type="fixed" colliders={false} position={[origin.x, origin.y, origin.z]}>
        <CuboidCollider args={[42, 0.5, 42]} position={[0, -0.5, 0]} />
        {blocks
          .filter((b) => b.collide)
          .map((b, i) => (
            <CuboidCollider key={'cb' + i} args={[b.size[0] / 2, b.size[1] / 2, b.size[2] / 2]} position={b.pos} rotation={b.rot || [0, 0, 0]} />
          ))}
        {columns
          .filter((c) => c.collide)
          .map((c, i) => (
            <CylinderCollider key={'cc' + i} args={[c.h / 2, c.r]} position={[c.pos[0], c.h / 2, c.pos[2]]} />
          ))}
        {Array.from({ length: 32 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2
          return <CuboidCollider key={'wb' + i} args={[0.6, SPIRITWOOD.wallHeight / 2, 3.6]} position={[Math.cos(a) * (SPIRITWOOD.radius + 1.4), SPIRITWOOD.wallHeight / 2, Math.sin(a) * (SPIRITWOOD.radius + 1.4)]} rotation={[0, -a, 0]} />
        })}
        <CuboidCollider args={[42, 0.5, 42]} position={[0, SPIRITWOOD.wallHeight, 0]} />
      </RigidBody>
      <Telegraphs />
      <Hazards />
      <Shots />
    </group>
  )
}
