// Umbral Citadel (brief §8): ruined fortress, broken walls, dark corridors,
// raised platforms, destructible cover, shadow pockets. Low red-violet key,
// deep blacks, embers. Silent Dusk dims everything except the dusk seals.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { CITADEL } from '../../game/arena/citadel.layout'
import { arena, arenaMood } from '../../game/arena/ArenaManager'
import { tier } from '../../game/render/quality.config'
import { useGame } from '../../game/store'
import { Telegraphs, NightSky } from './ForgottenShrine'
import { Hazards, Shots } from './BossFx'

const env = (color, o = {}) => createToonMaterial({ color, shadowTint: '#1a0c1c', rimStrength: 0.12, rimColor: '#d6455a', ...o })
const MATS = () => ({
  stone: env('#4a4450'),
  wood: env('#3a2a26'),
  roof: env('#241c26'),
  plaster: env('#5a5258'),
  torii: env('#6a2430'),
  dark: env('#1e1820'),
  trunk: env('#2e2428'),
  ground: env('#1e1a20'),
  flag: env('#2a1a22'),
  crate: env('#4a3a34', { shadowTint: '#1e1216' }),
})
const glow = (hex, k, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })

/** rising embers */
function Embers({ origin, count }) {
  const geo = useMemo(() => {
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) p.set([(Math.random() - 0.5) * 60, Math.random() * 14, (Math.random() - 0.5) * 60], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [count])
  const mat = useMemo(() => new THREE.PointsMaterial({ color: new THREE.Color('#ff6a4a').multiplyScalar(2), size: 0.11, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false }), [])
  useFrame((state, dt) => {
    const a = geo.attributes.position
    const t = state.clock.elapsedTime
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) + dt * (0.6 + (i % 5) * 0.15)
      if (y > 14) y = 0
      a.setXYZ(i, a.getX(i) + Math.sin(t * 0.6 + i) * dt * 0.3, y, a.getZ(i) + Math.cos(t * 0.5 + i) * dt * 0.3)
    }
    a.needsUpdate = true
  })
  return <points geometry={geo} material={mat} position={origin} />
}

/** cover crates Kazuki can smash; colliders unmount when a piece breaks */
function DestructibleCover({ mat, origin }) {
  const [, setVer] = useState(0)
  const seen = useRef(-1)
  useFrame(() => {
    if (arena.coverVer !== seen.current) {
      seen.current = arena.coverVer
      setVer(arena.coverVer)
    }
  })
  const band = useMemo(() => glow('#d6455a', 0.7), [])
  return (
    <>
      {arena.cover
        .filter((c) => !c.broken)
        .map((c) => (
          <group key={c.id + '-' + seen.current}>
            <group position={[origin.x + c.pos[0], origin.y + c.pos[1], origin.z + c.pos[2]]} rotation={[0, c.rot, 0]}>
            <mesh material={mat} castShadow receiveShadow>
              <boxGeometry args={c.size} />
            </mesh>
            {/* a crimson seam marks breakable cover */}
            <mesh material={band} position={[0, c.size[1] * 0.18, 0]}>
              <boxGeometry args={[c.size[0] + 0.02, 0.06, c.size[2] + 0.02]} />
            </mesh>
            </group>
            <RigidBody type="fixed" colliders={false} position={[origin.x + c.pos[0], origin.y + c.pos[1], origin.z + c.pos[2]]} rotation={[0, c.rot, 0]}>
              <CuboidCollider args={[c.size[0] / 2, c.size[1] / 2, c.size[2] / 2]} />
            </RigidBody>
          </group>
        ))}
    </>
  )
}

/** the three dusk seals of Silent Dusk */
function Seals({ origin }) {
  const meshes = useRef([])
  const mats = useMemo(() => [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ color: '#ff4a5a', toneMapped: false })), [])
  const lights = useRef([])
  useFrame((state) => {
    const seals = arena.boss?.seals || []
    const t = state.clock.elapsedTime
    for (let i = 0; i < 3; i++) {
      const m = meshes.current[i]
      const s = seals[i]
      const on = !!s && s.alive
      if (m) {
        m.visible = on
        if (on) {
          m.position.set(s.pos.x - origin.x, s.pos.y - origin.y + 1.4 + Math.sin(t * 2 + i) * 0.15, s.pos.z - origin.z)
          m.rotation.y = t * 1.4 + i
          const k = s.hp / 3
          mats[i].color.set(s.flash > 0 ? '#ffffff' : '#ff4a5a').multiplyScalar(1.6 + 1.2 * k)
          m.scale.setScalar(0.55 + 0.2 * k)
        }
      }
      const l = lights.current[i]
      if (l) {
        l.visible = on
        if (on) l.position.set(s.pos.x - origin.x, s.pos.y - origin.y + 1.6, s.pos.z - origin.z)
      }
    }
  })
  return (
    <group position={origin}>
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <mesh ref={(x) => (meshes.current[i] = x)} material={mats[i]} visible={false} scale={[0.6, 0.6, 0.6]}>
            <octahedronGeometry args={[1, 0]} />
          </mesh>
          <pointLight ref={(x) => (lights.current[i] = x)} color="#ff4a5a" intensity={8} distance={9} decay={2} visible={false} />
        </group>
      ))}
    </group>
  )
}

export default function UmbralCitadel({ def, onReady }) {
  const quality = useGame((s) => s.settings.quality)
  const T = tier(quality)
  const scene = useThree((s) => s.scene)
  const m = useMemo(MATS, [])
  const origin = def.origin
  const moon = useRef(null)
  const ready = useRef(0)
  const fires = useRef([])
  const hemi = useRef(null)
  const pocketMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.55, depthWrite: false }), [])
  const pocketRim = useMemo(() => glow('#8a4cff', 0.6, 0.35), [])
  pocketRim.blending = THREE.AdditiveBlending
  const flame = useMemo(() => glow('#ff7a4a', 2.4), [])
  const boundaryMat = useMemo(() => glow('#d6455a', 0.7, 0.07), [])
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

  useFrame((state) => {
    if (ready.current < 3) {
      ready.current++
      if (ready.current === 3) onReady?.()
    }
    const t = state.clock.elapsedTime
    const e = arenaMood.eclipse
    const ph = Math.max(arenaMood.dusk, arenaMood.eclipseReady)
    // Silent Dusk: the domain swallows the light and pulls the fog in close
    if (scene.fog) {
      scene.fog.color.set(def.mood.fog).lerp(new THREE.Color('#2a0c18'), ph * 0.35).lerp(new THREE.Color('#030204'), e * 0.85)
      scene.fog.near = def.mood.fogNear * (1 - e * 0.7)
      scene.fog.far = def.mood.fogFar * (1 - ph * 0.1 - e * 0.55)
    }
    if (moon.current) moon.current.intensity = THREE.MathUtils.lerp(1.3, 0.15, e)
    if (hemi.current) hemi.current.intensity = THREE.MathUtils.lerp(0.5, 0.12, e)
    fires.current.forEach((l, i) => l && (l.intensity = (6 + Math.sin(t * 9 + i * 2) * 1.2) * (1 - e * 0.85)))
    pocketRim.opacity = 0.3 + e * 0.5
  })

  const { blocks, columns, braziers, pockets, walls } = CITADEL
  return (
    <group>
      <NightSky origin={origin} />
      {T.particles > 0.3 && <Embers origin={origin} count={Math.round(140 * T.particles)} />}
      <hemisphereLight ref={hemi} args={['#5a2a44', '#08040a', 0.5]} position={origin} />
      <ambientLight intensity={0.06} color="#c88aa0" />
      <directionalLight
        ref={moon}
        position={[origin.x + 18, origin.y + 30, origin.z - 14]}
        color="#d8a0b8"
        intensity={1.3}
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
        {/* cracked flagstone courtyard */}
        {Array.from({ length: 16 }, (_, i) => (
          <mesh key={'fs' + i} material={m.flag} position={[Math.cos(i * 2.2) * (4 + (i % 5) * 4.5), 0.015, Math.sin(i * 2.2) * (4 + (i % 5) * 4.5)]} rotation={[-Math.PI / 2, 0, i * 0.7]} receiveShadow>
            <planeGeometry args={[2.6 + (i % 3), 2 + (i % 2)]} />
          </mesh>
        ))}
        {blocks.map((b, i) => (
          <mesh key={'b' + i} material={m[b.mat]} position={b.pos} rotation={b.rot || [0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={b.size} />
          </mesh>
        ))}
        {/* jagged crowns on the broken wall segments */}
        {walls.map((w, i) => (
          <mesh key={'wc' + i} material={m.dark} position={[w.pos[0], w.size[1] + 0.3, w.pos[2]]} rotation={[0, (w.rot || [0, 0, 0])[1], 0.12 * (i % 2 ? 1 : -1)]} castShadow>
            <boxGeometry args={[w.size[0] * 0.5, 0.8, w.size[2] * 0.8]} />
          </mesh>
        ))}
        {columns.map((c, i) => (
          <mesh key={'c' + i} material={m[c.mat]} position={[c.pos[0], c.h / 2, c.pos[2]]} castShadow receiveShadow>
            <cylinderGeometry args={[c.r * 0.9, c.r * 1.1, c.h, 8]} />
          </mesh>
        ))}
        {/* shadow pockets */}
        {pockets.map((p, i) => (
          <group key={'pk' + i} position={p}>
            <mesh material={pocketMat} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[3.2, 32]} />
            </mesh>
            <mesh material={pocketRim} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[3, 3.25, 40]} />
            </mesh>
          </group>
        ))}
        {/* ember braziers */}
        {braziers.map((p, i) => (
          <group key={'br' + i} position={p}>
            <mesh material={m.dark} position={[0, 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.45, 0.25, 1, 8]} />
            </mesh>
            <mesh material={flame} position={[0, 1.15, 0]} scale={[0.32, 0.45, 0.32]}>
              <coneGeometry args={[1, 1.4, 7]} />
            </mesh>
            <pointLight ref={(l) => (fires.current[i] = l)} color="#ff6a3a" intensity={6} distance={11} decay={2} position={[0, 1.4, 0]} />
          </group>
        ))}
        <mesh material={boundaryMat} position={[0, 15, 0]}>
          <cylinderGeometry args={[CITADEL.radius + 2, CITADEL.radius + 2, 30, 64, 1, true]} />
        </mesh>
      </group>
      <DestructibleCover mat={m.crate} origin={origin} />
      <Seals origin={origin} />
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
        {braziers.map((p, i) => (
          <CylinderCollider key={'bz' + i} args={[0.5, 0.45]} position={[p[0], p[1] + 0.5, p[2]]} />
        ))}
        {Array.from({ length: 32 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2
          return <CuboidCollider key={'wb' + i} args={[0.6, CITADEL.wallHeight / 2, 3.6]} position={[Math.cos(a) * (CITADEL.radius + 1.4), CITADEL.wallHeight / 2, Math.sin(a) * (CITADEL.radius + 1.4)]} rotation={[0, -a, 0]} />
        })}
        <CuboidCollider args={[42, 0.5, 42]} position={[0, CITADEL.wallHeight, 0]} />
      </RigidBody>
      <Telegraphs />
      <Hazards />
      <Shots />
    </group>
  )
}
