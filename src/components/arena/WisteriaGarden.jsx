// Wisteria Garden (brief §8): wisteria trees, blossom paths, narrow bridges,
// vine-covered pavilion, floating platforms, koi pond. Moonlit lilac, falling
// petals, soft bloom. Blossom pads are the safe spots for Hanging Garden.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { GARDEN } from '../../game/arena/garden.layout'
import { arenaMood } from '../../game/arena/ArenaManager'
import { tier } from '../../game/render/quality.config'
import { useGame } from '../../game/store'
import { Telegraphs, NightSky } from './ForgottenShrine'
import { Hazards, Shots } from './BossFx'

const env = (color, o = {}) => createToonMaterial({ color, shadowTint: '#2e2560', rimStrength: 0.12, rimColor: '#c8a8ff', ...o })
const MATS = () => ({
  stone: env('#6a6578'),
  wood: env('#5a4040'),
  roof: env('#2d2a40'),
  plaster: env('#7a7488'),
  torii: env('#4a2c48', { shadowTint: '#2a1a3a' }),
  dark: env('#241f30'),
  trunk: env('#3d3038'),
  canopy: env('#2c3a3a', { shadowTint: '#1d2440' }),
  ground: env('#2c3140'),
  path: env('#8a7aa8'),
  hedge: env('#22302c'),
})
const glowMat = (hex, k, opacity = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), toneMapped: false, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 })

function Petals({ origin, count }) {
  const geo = useMemo(() => {
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) p.set([(Math.random() - 0.5) * 66, Math.random() * 16, (Math.random() - 0.5) * 66], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [count])
  useFrame((_, dt) => {
    const a = geo.attributes.position
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) - dt * (0.6 + (i % 5) * 0.12)
      const x = a.getX(i) + Math.sin(y * 0.9 + i) * dt * 0.5
      if (y < 0) y = 16
      a.setXY(i, x, y)
    }
    a.needsUpdate = true
  })
  return (
    <points geometry={geo} position={origin}>
      <pointsMaterial color="#e2d2ff" size={0.11} transparent opacity={0.8} depthWrite={false} />
    </points>
  )
}

/** drooping wisteria: a canopy and hanging lilac racemes (soft bloom) */
function WisteriaTree({ pos, m, hang }) {
  const strands = useMemo(() => {
    let s = Math.abs(pos[0] * 31 + pos[2] * 17) + 3
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 18 }, () => {
      const a = r() * Math.PI * 2
      const d = 1.2 + r() * 2.2
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, len: 1.0 + r() * 1.6, y: 5.6 + r() * 0.6 }
    })
  }, [pos])
  return (
    <group position={pos}>
      <mesh material={m.canopy} position={[0, 6.6, 0]} scale={[1, 0.45, 1]} castShadow>
        <sphereGeometry args={[3.4, 14, 10]} />
      </mesh>
      {strands.map((s, i) => (
        <mesh key={i} material={hang} position={[s.x, s.y - s.len / 2, s.z]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.22, s.len, 6]} />
        </mesh>
      ))}
    </group>
  )
}

export default function WisteriaGarden({ def, onReady }) {
  const quality = useGame((s) => s.settings.quality)
  const T = tier(quality)
  const scene = useThree((s) => s.scene)
  const m = useMemo(MATS, [])
  const origin = def.origin
  const moon = useRef(null)
  const ready = useRef(0)
  const lanternLights = useRef([])
  const koi = useRef([])
  const hang = useMemo(() => glowMat('#b89cff', 1.15), [])
  const padMat = useMemo(() => glowMat('#f4efff', 0.8, 0.35), [])
  const water = useMemo(() => new THREE.MeshBasicMaterial({ color: '#1c2f48', transparent: true, opacity: 0.85, depthWrite: false }), [])
  const koiMat = useMemo(() => env('#ff8a4a', { rimStrength: 0.4 }), [])
  const boundaryMat = useMemo(() => glowMat('#b89cff', 0.9, 0.1), [])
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
    if (scene.fog) {
      scene.fog.color.set(def.mood.fog).lerp(new THREE.Color('#3a2455'), ph * 0.35).lerp(new THREE.Color('#120a22'), e * 0.6)
      scene.fog.far = def.mood.fogFar * (1 - ph * 0.15 - e * 0.2)
    }
    if (moon.current) moon.current.intensity = THREE.MathUtils.lerp(2.1, 0.6, e)
    lanternLights.current.forEach((l) => l && (l.intensity = 4.5 + ph * 1.5))
    // blossom pads glow brighter during Hanging Garden (they are the safe spots)
    padMat.opacity = 0.28 + e * 0.5 + Math.sin(t * 3) * 0.04 * e
    hang.color.set('#b89cff').multiplyScalar(1.15 + ph * 0.25 + e * 0.4)
    koi.current.forEach((k, i) => {
      if (!k) return
      const a = t * (0.35 + i * 0.07) + i * 2.1
      k.position.set(GARDEN.pond.x + Math.cos(a) * (GARDEN.pond.rx * 0.6 - i * 0.6), -0.05, GARDEN.pond.z + Math.sin(a) * (GARDEN.pond.rz * 0.6 - i * 0.5))
      k.rotation.y = -a
    })
  })

  const { blocks, columns, platforms, trees, lanterns, pads, pond } = GARDEN
  return (
    <group>
      <NightSky origin={origin} />
      {T.particles > 0.3 && <Petals origin={origin} count={Math.round(500 * T.particles)} />}
      <hemisphereLight args={['#5a4a9a', '#140f22', 0.65]} position={origin} />
      <ambientLight intensity={0.08} color="#a898d8" />
      <directionalLight
        ref={moon}
        position={[origin.x + 20, origin.y + 32, origin.z - 22]}
        color="#d6c8ff"
        intensity={2.1}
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
        {/* blossom paths */}
        <mesh material={m.path} position={[0, 0.03, 16]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[2.6, 16]} />
        </mesh>
        <mesh material={m.path} position={[0, 0.025, -4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <ringGeometry args={[11, 12.6, 64]} />
        </mesh>
        {/* koi pond */}
        <mesh material={water} position={[pond.x, 0.02, pond.z]} rotation={[-Math.PI / 2, 0, 0]} scale={[pond.rx, pond.rz, 1]}>
          <circleGeometry args={[1, 40]} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} ref={(k) => (koi.current[i] = k)} material={koiMat} scale={[0.18, 0.08, 0.42]}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
        ))}
        {blocks.map((b, i) => (
          <mesh key={'b' + i} material={m[b.mat]} position={b.pos} rotation={b.rot || [0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={b.size} />
          </mesh>
        ))}
        {columns.map((c, i) => (
          <mesh key={'c' + i} material={m[c.mat]} position={[c.pos[0], c.pos[1] + c.h / 2, c.pos[2]]} castShadow receiveShadow>
            <cylinderGeometry args={[c.r, c.r * (c.mat === 'stone' && c.h < 1 ? 0.8 : 1), c.h, c.mat === 'trunk' ? 9 : 16]} />
          </mesh>
        ))}
        {/* floating platforms: rocky undersides */}
        {platforms.map((pl, i) => (
          <mesh key={'p' + i} material={m.stone} position={[pl.pos[0], pl.pos[1] - 1.6, pl.pos[2]]} rotation={[Math.PI, 0, 0]} castShadow>
            <coneGeometry args={[pl.r * 0.95, 2.2, 7]} />
          </mesh>
        ))}
        {trees.map((p, i) => (
          <WisteriaTree key={'t' + i} pos={p} m={m} hang={hang} />
        ))}
        {/* hanging vines on the pavilion roof edge */}
        {Array.from({ length: 12 }, (_, i) => (
          <mesh key={'v' + i} material={hang} position={[-19 + (i - 5.5) * 0.75, 3.4, -8 + (i % 2 ? 4 : -4)]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.18, 1.2 + (i % 3) * 0.4, 6]} />
          </mesh>
        ))}
        {lanterns.map((p, i) => (
          <group key={'l' + i} position={p}>
            <mesh position={[0, 1.45, 0]}>
              <boxGeometry args={[0.36, 0.3, 0.36]} />
              <meshBasicMaterial color={new THREE.Color('#ffc9e0').multiplyScalar(2.6)} toneMapped={false} />
            </mesh>
            <pointLight ref={(l) => (lanternLights.current[i] = l)} color="#ffc9e0" intensity={4.5} distance={8} decay={2} position={[0, 1.5, 0]} />
          </group>
        ))}
        {/* blossom pads: safe from Hanging Garden */}
        {pads.map((p, i) => (
          <group key={'pad' + i} position={[p[0], 0.05, p[2]]}>
            <mesh material={padMat} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[GARDEN.safeRadius, 32]} />
            </mesh>
            {Array.from({ length: 5 }, (_, k) => {
              const a = (k / 5) * Math.PI * 2
              return (
                <mesh key={k} material={padMat} position={[Math.cos(a) * 0.9, 0.01, Math.sin(a) * 0.9]} rotation={[-Math.PI / 2, 0, a]} scale={[0.9, 0.55, 1]}>
                  <circleGeometry args={[0.8, 16]} />
                </mesh>
              )
            })}
          </group>
        ))}
        {/* hedge boundary + lilac shimmer */}
        {Array.from({ length: 30 }, (_, i) => {
          const a = (i / 30) * Math.PI * 2
          return (
            <mesh key={'h' + i} material={m.hedge} position={[Math.cos(a) * (GARDEN.radius + 1), 0.9, Math.sin(a) * (GARDEN.radius + 1)]} rotation={[0, -a, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.6, 1.8, 7.2]} />
            </mesh>
          )
        })}
        <mesh material={boundaryMat} position={[0, 15, 0]}>
          <cylinderGeometry args={[GARDEN.radius + 1.8, GARDEN.radius + 1.8, 30, 64, 1, true]} />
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
            <CylinderCollider key={'cc' + i} args={[c.h / 2, c.r]} position={[c.pos[0], c.pos[1] + c.h / 2, c.pos[2]]} />
          ))}
        {Array.from({ length: 32 }, (_, i) => {
          const a = (i / 32) * Math.PI * 2
          return <CuboidCollider key={'wb' + i} args={[0.6, GARDEN.wallHeight / 2, 3.6]} position={[Math.cos(a) * (GARDEN.radius + 1.4), GARDEN.wallHeight / 2, Math.sin(a) * (GARDEN.radius + 1.4)]} rotation={[0, -a, 0]} />
        })}
        <CuboidCollider args={[42, 0.5, 42]} position={[0, GARDEN.wallHeight, 0]} />
      </RigidBody>
      <Telegraphs />
      <Hazards />
      <Shots />
    </group>
  )
}
