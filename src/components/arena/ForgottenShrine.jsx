// Forgotten Shrine (brief §8): grey-box layout + colliders from shrine.layout.ts,
// cold moonlight, blue-violet shadows, drifting dust, lantern light pools,
// visible soft boundary, mood shifts for boss phases and Eclipse Fall.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { SHRINE } from '../../game/arena/shrine.layout'
import { arenaMood } from '../../game/arena/ArenaManager'
import { tier } from '../../game/render/quality.config'
import { useGame } from '../../game/store'
import { telegraphs } from '../../game/boss/telegraphs'
import { hideFromOverride } from '../fx/CombatVfx'

const env = (color, o = {}) => createToonMaterial({ color, shadowTint: '#2a2755', rimStrength: 0.1, rimColor: '#8f7bff', ...o })
const MATS = () => ({
  stone: env('#5d5b6e'),
  wood: env('#4a3b3c'),
  roof: env('#2b2a3c'),
  plaster: env('#6b6878'),
  torii: env('#6e2a38', { shadowTint: '#3b1f3f' }),
  dark: env('#22202e'),
  trunk: env('#3b302d'),
  leaf: env('#1d3a37', { shadowTint: '#1a2140' }),
  ground: env('#3a3849'),
  moss: env('#2f3d3a'),
})

// ---------------------------------------------------------------- telegraph decals
const TELE_POOL = 20
const teleVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const teleFrag = /* glsl */ `
  uniform float uP; uniform float uKind; uniform vec3 uColor; uniform float uTime;
  varying vec2 vUv;
  void main() {
    float a = 0.0;
    if (uKind < 0.5) {
      // circle: bright rim + fill growing from the centre
      float r = length(vUv * 2.0 - 1.0);
      if (r > 1.0) discard;
      float rim = smoothstep(0.9, 0.97, r) * (1.0 - smoothstep(0.97, 1.0, r));
      float fill = step(r, uP) * 0.32 + smoothstep(uP - 0.04, uP, r) * step(r, uP) * 0.6;
      a = rim * 0.95 + fill + 0.08;
    } else if (uKind < 1.5) {
      // line: fill sweeps from the start, edges always visible
      float edge = smoothstep(0.38, 0.5, abs(vUv.x - 0.5));
      float fill = step(vUv.y, uP) * 0.35;
      a = edge * 0.9 + fill + 0.07;
    } else {
      // dome (ultimate): pulsing rings closing in
      float r = length(vUv * 2.0 - 1.0);
      if (r > 1.0) discard;
      float rings = smoothstep(0.92, 1.0, fract(r * 6.0 - uTime * 1.5 + uP * 3.0));
      a = rings * 0.35 * (0.4 + uP) + smoothstep(0.96, 1.0, r) * 0.8;
    }
    float pulse = 0.85 + 0.15 * sin(uTime * 18.0) * step(0.8, uP);
    gl_FragColor = vec4(uColor * (1.2 + uP), a * pulse);
  }`

export function Telegraphs() {
  const pool = useMemo(
    () =>
      Array.from({ length: TELE_POOL }, () => {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uP: { value: 0 }, uKind: { value: 0 }, uColor: { value: new THREE.Color() }, uTime: { value: 0 } },
          vertexShader: teleVert,
          fragmentShader: teleFrag,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        })
        const m = hideFromOverride(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat))
        m.rotation.x = -Math.PI / 2
        m.visible = false
        m.renderOrder = 3
        return m
      }),
    []
  )
  const group = useRef(null)
  useFrame((state) => {
    const g = group.current
    if (!g) return
    if (!g.children.length) g.add(...pool)
    let i = 0
    for (const t of telegraphs) {
      if (i >= TELE_POOL) break
      const m = pool[i++]
      const u = m.material.uniforms
      u.uP.value = Math.min(1, t.t / t.dur)
      u.uTime.value = state.clock.elapsedTime
      u.uColor.value.copy(t.color)
      m.visible = true
      if (t.kind === 'line') {
        u.uKind.value = 1
        m.scale.set(t.width, t.length, 1)
        m.position.copy(t.pos).addScaledVector(t.dir, t.length / 2)
        m.rotation.set(-Math.PI / 2, 0, Math.atan2(t.dir.x, t.dir.z) + Math.PI)
      } else {
        u.uKind.value = t.kind === 'dome' ? 2 : 0
        m.scale.set(t.radius * 2, t.radius * 2, 1)
        m.position.copy(t.pos)
        m.rotation.set(-Math.PI / 2, 0, 0)
      }
    }
    for (; i < TELE_POOL; i++) pool[i].visible = false
  })
  return <group ref={group} />
}

// ---------------------------------------------------------------- sky + dust
export function NightSky({ origin }) {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uMoon: { value: new THREE.Vector3(-0.35, 0.5, -0.8).normalize() }, uEclipse: { value: 0 } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uMoon; uniform float uEclipse; varying vec3 vDir;
          void main(){
            float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 col = mix(vec3(0.07, 0.07, 0.16), vec3(0.015, 0.015, 0.05), smoothstep(0.45, 1.0, h));
            float m = max(dot(vDir, uMoon), 0.0);
            vec3 moon = mix(vec3(0.75, 0.78, 1.0), vec3(0.25, 0.08, 0.45), uEclipse);
            col += moon * (smoothstep(0.9985, 0.999, m) * 2.5 + pow(m, 30.0) * 0.25);
            col = mix(col, col * vec3(0.6, 0.35, 0.9), uEclipse * 0.6);
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    []
  )
  const stars = useMemo(() => {
    const n = 700
    const p = new Float32Array(n * 3)
    let s = 3
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < n; i++) {
      const y = 0.08 + r() * 0.92
      const a = r() * Math.PI * 2
      const k = Math.sqrt(1 - y * y)
      p.set([Math.cos(a) * k * 380, y * 380, Math.sin(a) * k * 380], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])
  useFrame(() => {
    mat.uniforms.uEclipse.value = arenaMood.eclipse
  })
  return (
    <group position={origin}>
      <mesh material={mat} scale={400} renderOrder={-10}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <points geometry={stars}>
        <pointsMaterial color="#dcd8ff" size={1.5} sizeAttenuation={false} fog={false} transparent opacity={0.8} />
      </points>
    </group>
  )
}

export function Dust({ origin, count }) {
  const ref = useRef(null)
  const geo = useMemo(() => {
    const p = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) p.set([(Math.random() - 0.5) * 70, Math.random() * 14, (Math.random() - 0.5) * 70], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [count])
  useFrame((_, dt) => {
    const a = geo.attributes.position
    for (let i = 0; i < a.count; i++) {
      let y = a.getY(i) + dt * 0.25
      let x = a.getX(i) + Math.sin(y * 0.7 + i) * dt * 0.2
      if (y > 14) y = 0
      a.setXY(i, x, y)
    }
    a.needsUpdate = true
  })
  return (
    <points ref={ref} geometry={geo} position={origin}>
      <pointsMaterial color="#b7b4d8" size={0.07} transparent opacity={0.55} depthWrite={false} />
    </points>
  )
}

// ---------------------------------------------------------------- arena
export default function ForgottenShrine({ def, onReady }) {
  const quality = useGame((s) => s.settings.quality)
  const T = tier(quality)
  const scene = useThree((s) => s.scene)
  const m = useMemo(MATS, [])
  const origin = def.origin
  const moon = useRef(null)
  const lanternLights = useRef([])
  const pools = useRef([])
  const ready = useRef(0)
  const poolMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb36b').multiplyScalar(0.6), transparent: true, opacity: 0.18, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }), [])
  const boundaryMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#6a4cff').multiplyScalar(0.9), transparent: true, opacity: 0.12, side: THREE.BackSide, depthWrite: false, toneMapped: false }), [])

  // fog / background owned by the arena while mounted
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

  useFrame((_, delta) => {
    // signal readiness once the colliders have been registered with Rapier
    if (ready.current < 3) {
      ready.current++
      if (ready.current === 3) onReady?.()
    }
    const e = arenaMood.eclipse
    const dusk = Math.max(arenaMood.dusk, arenaMood.eclipseReady)
    if (scene.fog) {
      scene.fog.color.set(def.mood.fog).lerp(new THREE.Color('#2a1648'), dusk * 0.35).lerp(new THREE.Color('#0d0718'), e * 0.7)
      scene.fog.near = def.mood.fogNear * (1 - dusk * 0.2)
      scene.fog.far = def.mood.fogFar * (1 - dusk * 0.15 - e * 0.25)
    }
    if (moon.current) moon.current.intensity = THREE.MathUtils.lerp(2.3, 0.45, e) * (1 - arenaMood.eclipseReady * 0.2)
    // lanterns flare during the eclipse so the safe pools read
    lanternLights.current.forEach((l) => l && (l.intensity = 5 + e * 9))
    poolMat.opacity = 0.14 + e * 0.4
    boundaryMat.opacity = 0.1 + Math.sin(performance.now() / 600) * 0.03
  })

  const { blocks, columns, cedars, lanterns } = SHRINE
  return (
    <group>
      <NightSky origin={origin} />
      {T.particles > 0.5 && <Dust origin={origin} count={Math.round(400 * T.particles)} />}
      <hemisphereLight args={['#3a3d78', '#0d0c16', 0.6]} position={origin} />
      <ambientLight intensity={0.08} color="#8f8ad0" />
      <directionalLight
        ref={moon}
        position={[origin.x - 18, origin.y + 32, origin.z - 26]}
        target-position={[origin.x, origin.y, origin.z]}
        color="#b9c6ff"
        intensity={2.3}
        castShadow={T.shadows}
        shadow-mapSize={[T.shadowMapSize, T.shadowMapSize]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.04}
        shadow-camera-left={-38}
        shadow-camera-right={38}
        shadow-camera-top={38}
        shadow-camera-bottom={-38}
        shadow-camera-near={1}
        shadow-camera-far={120}
      />
      <MoonTarget light={moon} origin={origin} />

      <group position={origin}>
        {/* ground */}
        <mesh material={m.ground} position={[0, -0.5, 0]} receiveShadow>
          <cylinderGeometry args={[40, 40, 1, 64]} />
        </mesh>
        {Array.from({ length: 10 }, (_, i) => {
          const a = i * 2.39
          const r = 8 + (i % 5) * 5
          return (
            <mesh key={i} material={m.moss} position={[Math.cos(a) * r, 0.02, Math.sin(a) * r]} rotation={[-Math.PI / 2, 0, a]} receiveShadow>
              <circleGeometry args={[2.2 + (i % 3), 10]} />
            </mesh>
          )
        })}
        {/* path to the hall */}
        <mesh material={m.stone} position={[0, 0.03, 4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[3.2, 44]} />
        </mesh>
        {blocks.map((b, i) => (
          <mesh key={'b' + i} material={m[b.mat]} position={b.pos} rotation={b.rot || [0, 0, 0]} castShadow receiveShadow>
            <boxGeometry args={b.size} />
          </mesh>
        ))}
        {columns.map((c, i) => (
          <mesh key={'c' + i} material={m[c.mat]} position={[c.pos[0], c.h / 2, c.pos[2]]} castShadow receiveShadow>
            <cylinderGeometry args={[c.r * (c.mat === 'stone' && c.h > 3 ? 0.9 : 1), c.r, c.h, c.mat === 'trunk' ? 9 : 12]} />
          </mesh>
        ))}
        {cedars.map((p, i) => (
          <group key={'t' + i} position={p}>
            {[0, 1, 2].map((k) => (
              <mesh key={k} material={m.leaf} position={[0, 8 + k * 2.6, 0]} castShadow>
                <coneGeometry args={[3.6 - k * 0.9, 4.2, 8]} />
              </mesh>
            ))}
          </group>
        ))}
        {lanterns.map((p, i) => (
          <group key={'l' + i} position={p}>
            <mesh material={m.stone} position={[0, 1.95, 0]} castShadow>
              <coneGeometry args={[0.6, 0.45, 4]} />
            </mesh>
            <mesh position={[0, 1.55, 0]}>
              <boxGeometry args={[0.4, 0.32, 0.4]} />
              <meshBasicMaterial color={new THREE.Color('#ffb36b').multiplyScalar(3)} toneMapped={false} />
            </mesh>
            <pointLight ref={(l) => (lanternLights.current[i] = l)} color="#ffb36b" intensity={5} distance={8} decay={2} position={[0, 1.6, 0]} />
            {/* light pool: safe from Eclipse Fall */}
            <mesh ref={(x) => (pools.current[i] = x)} material={poolMat} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[SHRINE.lightPool, 32]} />
            </mesh>
          </group>
        ))}
        {/* soft boundary: broken wall + violet shimmer */}
        {Array.from({ length: 28 }, (_, i) => {
          const a = (i / 28) * Math.PI * 2
          const h = 0.8 + ((i * 7) % 5) * 0.25
          return (
            <mesh key={'w' + i} material={m.stone} position={[Math.cos(a) * (SHRINE.radius + 1), h / 2, Math.sin(a) * (SHRINE.radius + 1)]} rotation={[0, -a, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.2, h, 7.2]} />
            </mesh>
          )
        })}
        <mesh material={boundaryMat} position={[0, 15, 0]}>
          <cylinderGeometry args={[SHRINE.radius + 1.6, SHRINE.radius + 1.6, 30, 64, 1, true]} />
        </mesh>
      </group>

      {/* colliders */}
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
          return <CuboidCollider key={'wb' + i} args={[0.6, SHRINE.wallHeight / 2, 3.6]} position={[Math.cos(a) * (SHRINE.radius + 1.4), SHRINE.wallHeight / 2, Math.sin(a) * (SHRINE.radius + 1.4)]} rotation={[0, -a, 0]} />
        })}
        <CuboidCollider args={[42, 0.5, 42]} position={[0, SHRINE.wallHeight, 0]} />
      </RigidBody>
      <Telegraphs />
    </group>
  )
}

function MoonTarget({ light, origin }) {
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    const l = light.current
    if (!l) return
    scene.add(l.target)
    l.target.position.copy(origin)
    return () => scene.remove(l.target)
  }, [light, scene, origin])
  return null
}
