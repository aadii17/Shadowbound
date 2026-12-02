// Phase 05 look-dev scene (open with ?lookdev). Grey-box night arena in the
// spirit of REF-05's arena panel, one character (Ren Arata, REF-01) with the
// production toon material, hull outlines, post stack, quality tiers and the
// sample VFX set. Everything here uses the same modules as the game.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { setupRen, poseBone } from '../components/actors/renRig'
import { getProps } from '../components/actors/Player'
import PostStack from '../components/fx/PostStack'
import PerfProbe from '../components/fx/PerfProbe'
import { SlashTrail, HitSparks, Shockwaves } from '../components/fx/CombatVfx'
import PerfOverlay from '../ui/PerfOverlay'
import { createToonMaterial } from '../game/render/toonMaterial'
import { outlineUniforms } from '../game/render/outline'
import { QUALITY, tier, tierDpr } from '../game/render/quality.config'
import { vfx } from '../game/render/vfx'
import { cameraFx, sampleCameraFx } from '../game/camera/cameraFx'
import '../styles.css'

const VIEWS = {
  three: { pos: [2.6, 1.75, 3.6], target: [0, 1.15, 0] },
  front: { pos: [0, 1.45, 4.4], target: [0, 1.1, 0] },
  close: { pos: [0.55, 1.72, 1.35], target: [0, 1.6, 0] },
  wide: { pos: [7.5, 4.2, 10.5], target: [0, 1.4, -2] },
  back: { pos: [-1.6, 1.6, -3.9], target: [0, 1.15, 0] },
  face: { pos: [0, 1.64, 0.85], target: [0, 1.62, 0] },
  profile: { pos: [0.85, 1.64, 0.1], target: [0, 1.62, 0] },
  full: { pos: [0, 1.0, 3.2], target: [0, 0.95, 0] },
}

// environment materials: same toon model, a little less saturated than the character (brief §2.2)
const envMat = (color, o = {}) => {
  const { flatShading, ...rest } = o
  const m = createToonMaterial({ color, shadowTint: '#2f2a5a', rimStrength: 0.12, rimColor: '#8f7bff', ...rest })
  if (flatShading) m.flatShading = true
  return m
}
const glow = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false })

// ---------------------------------------------------------------- sky
function Sky() {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uMoon: { value: new THREE.Vector3(-0.45, 0.55, -0.7).normalize() } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader: /* glsl */ `
          uniform vec3 uMoon; varying vec3 vDir;
          void main(){
            float h = clamp(vDir.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 zen = vec3(0.025, 0.02, 0.07);
            vec3 hor = vec3(0.12, 0.08, 0.24);
            vec3 col = mix(hor, zen, pow(smoothstep(0.42, 1.0, h), 0.8));
            col = mix(col, vec3(0.09, 0.06, 0.18), smoothstep(0.5, 0.2, h));
            float m = max(dot(vDir, uMoon), 0.0);
            col += vec3(0.35, 0.3, 0.6) * pow(m, 24.0) * 0.6 + vec3(0.25, 0.2, 0.5) * pow(m, 4.0) * 0.12;
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    []
  )
  const stars = useMemo(() => {
    const n = 900
    const p = new Float32Array(n * 3)
    let s = 11
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1
      const t = r() * Math.PI * 2
      const y = Math.abs(u) * 0.95 + 0.05
      const k = Math.sqrt(1 - y * y)
      p.set([Math.cos(t) * k * 280, y * 280, Math.sin(t) * k * 280], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    return g
  }, [])
  const moonDir = mat.uniforms.uMoon.value
  return (
    <group>
      <mesh material={mat} scale={300} renderOrder={-10}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <points geometry={stars}>
        <pointsMaterial color="#e8e4ff" size={1.6} sizeAttenuation={false} fog={false} transparent opacity={0.85} />
      </points>
      <mesh position={moonDir.clone().multiplyScalar(240)} material={glow('#eae6ff', 2.2)}>
        <sphereGeometry args={[9, 24, 16]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- arena
function Lantern({ position }) {
  const stone = useMemo(() => envMat('#5d596e'), [])
  const core = useMemo(() => glow('#ffb36b', 3.2), [])
  return (
    <group position={position}>
      <mesh material={stone} position={[0, 0.35, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.7, 0.5]} />
      </mesh>
      <mesh material={stone} position={[0, 0.95, 0]} castShadow>
        <cylinderGeometry args={[0.09, 0.12, 0.5, 8]} />
      </mesh>
      <mesh material={core} position={[0, 1.35, 0]}>
        <boxGeometry args={[0.3, 0.3, 0.3]} />
      </mesh>
      <mesh material={stone} position={[0, 1.6, 0]} castShadow>
        <coneGeometry args={[0.45, 0.35, 4]} />
      </mesh>
      <pointLight color="#ffb36b" intensity={7} distance={9} decay={2} position={[0, 1.35, 0]} />
    </group>
  )
}

function Arena() {
  const floor = useMemo(() => envMat('#4a4660'), [])
  const tile = useMemo(() => envMat('#3c3952'), [])
  const rock = useMemo(() => envMat('#46415a', { flatShading: true }), [])
  const gate = useMemo(() => envMat('#6e2a38', { shadowTint: '#3b1f3f' }), [])
  const gateDark = useMemo(() => envMat('#24202f'), [])
  const rune = useMemo(() => glow('#6a4cff', 2.4), [])
  const runeSoft = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#8f7bff').multiplyScalar(1.4), transparent: true, opacity: 0.55, toneMapped: false, depthWrite: false }), [])
  const mist = useMemo(() => new THREE.MeshBasicMaterial({ color: '#3a2c6e', transparent: true, opacity: 0.22, depthWrite: false }), [])
  const circle = useRef(null)
  const rocks = useMemo(() => {
    let s = 5
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    return Array.from({ length: 14 }, (_, i) => {
      const a = (i / 14) * Math.PI * 2 + r() * 0.3
      const d = 17 + r() * 14
      return { p: [Math.cos(a) * d, -3 + r() * 9, Math.sin(a) * d], s: 1.2 + r() * 3.2, rot: [r() * 3, r() * 3, r() * 3], ph: r() * 6 }
    })
  }, [])
  const rockRefs = useRef([])
  useFrame((state) => {
    const t = state.clock.elapsedTime
    if (circle.current) circle.current.rotation.z = t * 0.08
    rockRefs.current.forEach((m, i) => m && (m.position.y = rocks[i].p[1] + Math.sin(t * 0.4 + rocks[i].ph) * 0.4))
  })
  return (
    <group>
      {/* floating stone platform */}
      <mesh material={floor} position={[0, -0.3, 0]} receiveShadow>
        <cylinderGeometry args={[11, 9.5, 0.6, 48]} />
      </mesh>
      <mesh material={rock} position={[0, -2.2, 0]} receiveShadow>
        <cylinderGeometry args={[9.4, 3, 3.4, 12]} />
      </mesh>
      {Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2
        return (
          <mesh key={i} material={tile} position={[Math.cos(a) * 9.6, 0.02, Math.sin(a) * 9.6]} rotation={[0, -a, 0]} receiveShadow>
            <boxGeometry args={[1.4, 0.06, 2.2]} />
          </mesh>
        )
      })}
      {/* magic circle: violet is reserved for supernatural energy */}
      <group ref={circle} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]}>
        <mesh material={rune}>
          <ringGeometry args={[4.6, 4.72, 96]} />
        </mesh>
        <mesh material={runeSoft}>
          <ringGeometry args={[3.2, 3.26, 96]} />
        </mesh>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2
          return (
            <mesh key={i} material={runeSoft} position={[Math.cos(a) * 3.95, Math.sin(a) * 3.95, 0]} rotation={[0, 0, a]}>
              <planeGeometry args={[0.5, 0.06]} />
            </mesh>
          )
        })}
      </group>
      {/* gate */}
      <group position={[0, 0, -7.2]}>
        {[-2.3, 2.3].map((x) => (
          <mesh key={x} material={gate} position={[x, 2.6, 0]} castShadow>
            <cylinderGeometry args={[0.28, 0.32, 5.2, 12]} />
          </mesh>
        ))}
        <mesh material={gateDark} position={[0, 5.45, 0]} castShadow>
          <boxGeometry args={[6.6, 0.38, 0.5]} />
        </mesh>
        <mesh material={gate} position={[0, 5.05, 0]} castShadow>
          <boxGeometry args={[5.8, 0.26, 0.36]} />
        </mesh>
        <mesh material={gate} position={[0, 4.2, 0]} castShadow>
          <boxGeometry args={[5.2, 0.2, 0.3]} />
        </mesh>
      </group>
      {[
        [6.8, 0, 4.2],
        [-6.8, 0, 4.2],
        [4.6, 0, -6.6],
        [-4.6, 0, -6.6],
      ].map((p, i) => (
        <Lantern key={i} position={p} />
      ))}
      {rocks.map((r, i) => (
        <mesh key={i} ref={(m) => (rockRefs.current[i] = m)} material={rock} position={r.p} rotation={r.rot} scale={r.s} castShadow>
          <icosahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
      {/* cheap height fog: stacked mist sheets below the platform */}
      {[-2, -4.5, -7].map((y) => (
        <mesh key={y} material={mist} position={[0, y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[90, 32]} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------- character
const D = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt))
const SLASH_PERIOD = 1.5

function Ren({ pose, vfxLoop, swing }) {
  const gltf = useGLTF('/models/ren.glb')
  const props = getProps()
  const rig = useMemo(() => setupRen(gltf.scene, { sword: props.sword, artifact: props.artifact }), [gltf, props])
  const cur = useRef({ legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: 0.12, armRz: -0.12, foreR: -0.25, torsoX: 0, torsoY: 0, headX: 0, knee: 0.05, blink: 0, blinkT: 2 })
  const tipPos = useMemo(() => new THREE.Vector3(), [])
  const fired = useRef(-1)
  useEffect(() => {
    if (props.sword.parent && props.bow.parent !== props.sword.parent) {
      props.sword.parent.add(props.bow)
      props.bow.position.copy(props.sword.position)
      props.bow.quaternion.copy(props.sword.quaternion)
    }
  }, [props])
  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = state.clock.elapsedTime
    const c = cur.current
    let tg = { legL: 0, legR: 0, armLx: 0, armRx: 0, armLz: 0.12, armRz: -0.12, foreR: -0.25, torsoX: Math.sin(t * 2) * 0.02, torsoY: 0, headX: 0, knee: 0.05 }
    let glowK = 0
    swing.current = false
    props.sword.visible = pose !== 'bow'
    props.bow.visible = pose === 'bow'
    if (pose === 'slash') {
      const k = (t % SLASH_PERIOD) / SLASH_PERIOD
      const sw = Math.min(1, Math.max(0, (k - 0.25) / 0.18))
      const e = 1 - Math.pow(1 - sw, 3)
      tg = { ...tg, armRx: -1.3, armRz: -1.3 + e * 2.4, torsoY: 0.7 - e * 1.3, knee: 0.3, legL: -0.25, legR: 0.3 }
      glowK = sw > 0 && sw < 1 ? 1 : 0.2
      swing.current = k > 0.22 && k < 0.5
      const cycle = Math.floor(t / SLASH_PERIOD)
      if (vfxLoop && sw >= 0.6 && fired.current !== cycle) {
        fired.current = cycle
        vfx.blade.tip?.getWorldPosition(tipPos)
        vfx.spark(tipPos, 1.4)
        if (cycle % 2 === 0) {
          vfx.shockwave(new THREE.Vector3(0, 0.02, 0), new THREE.Vector3(0, 1, 0), 4.5, '#b9a8ff', 0.5)
          cameraFx.impact(0.8)
        }
      }
    } else if (pose === 'guard') {
      tg = { ...tg, armRx: -0.75, armRz: 0.45, foreR: -1.35, armLx: -0.6, armLz: 0.45, torsoX: 0.12, knee: 0.4 }
    } else if (pose === 'bow') {
      tg = { ...tg, armRx: -1.5, armRz: -0.15, foreR: -0.05, armLx: -1.45, armLz: 0.7, torsoY: 0.6 }
    }
    const L = pose === 'slash' ? 40 : 10
    for (const k of Object.keys(tg)) c[k] = D(c[k], tg[k], k === 'armRz' || k === 'torsoY' ? L : 12, dt)
    poseBone(rig, 'thigh_R', c.legL, 0, 0)
    poseBone(rig, 'thigh_L', c.legR, 0, 0)
    poseBone(rig, 'shin_R', Math.max(0, c.legL) * 1.1 + c.knee, 0, 0)
    poseBone(rig, 'shin_L', Math.max(0, c.legR) * 1.1 + c.knee, 0, 0)
    poseBone(rig, 'foot_R', -Math.max(0, c.legL) * 0.4 - c.knee * 0.3, 0, 0)
    poseBone(rig, 'foot_L', -Math.max(0, c.legR) * 0.4 - c.knee * 0.3, 0, 0)
    poseBone(rig, 'upper_arm_R', c.armLx, 0, c.armLz - 0.12)
    poseBone(rig, 'upper_arm_L', c.armRx, 0, c.armRz + 0.12)
    poseBone(rig, 'forearm_L', c.foreR, 0, 0)
    poseBone(rig, 'forearm_R', -0.15, 0, 0)
    poseBone(rig, 'spine', c.torsoX * 0.5, c.torsoY * 0.5, 0)
    poseBone(rig, 'chest', c.torsoX * 0.5, c.torsoY * 0.5, 0)
    poseBone(rig, 'neck', c.headX * 0.3, 0, 0)
    poseBone(rig, 'head', c.headX * 0.7, 0, 0)
    rig.scene.position.y = -c.knee * 0.12
    props.blade.emissiveIntensity = glowK * 2.2
    props.artifactMat.emissiveIntensity = 2 + Math.sin(t * 3) * 0.4
    // blink
    c.blinkT -= dt
    if (c.blinkT <= 0) {
      c.blink = 0.13
      c.blinkT = 2 + Math.random() * 3
    }
    c.blink = Math.max(0, c.blink - dt)
    rig.face?.setFrame(c.blink > 0 ? 'closed' : pose === 'slash' || pose === 'guard' || pose === 'bow' ? 'focus' : 'open')
  })
  return <primitive object={rig.scene} />
}

// ---------------------------------------------------------------- lights
function Lights({ quality }) {
  const T = tier(quality)
  const dir = useRef(null)
  const scene = useThree((s) => s.scene)
  useEffect(() => {
    if (!dir.current) return
    scene.add(dir.current.target)
    dir.current.target.position.set(0, 0.8, 0)
  }, [scene])
  return (
    <>
      <hemisphereLight args={['#3a3170', '#0c0a18', 0.55]} />
      <ambientLight intensity={0.05} color="#8f86c8" />
      <directionalLight
        ref={dir}
        position={[5, 10, 7]}
        color="#cdd2ff"
        intensity={2.4}
        castShadow={T.shadows}
        shadow-mapSize={[T.shadowMapSize, T.shadowMapSize]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
        shadow-camera-left={-12}
        shadow-camera-right={12}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />
      {/* violet magic key from the circle */}
      <pointLight color="#7a5cff" intensity={1.6} distance={6} decay={2} position={[0, 0.25, 0]} />
    </>
  )
}

function BlobShadow({ on }) {
  if (!on) return null
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.035, 0]}>
      <circleGeometry args={[0.48, 20]} />
      <meshBasicMaterial color="#120e22" transparent opacity={0.45} depthWrite={false} />
    </mesh>
  )
}

function CameraRig({ view, rotate }) {
  const controls = useRef(null)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const v = VIEWS[view] || VIEWS.three
    camera.position.set(...v.pos)
    controls.current?.target.set(...v.target)
    controls.current?.update()
  }, [view, camera])
  return <OrbitControls ref={controls} makeDefault autoRotate={rotate} autoRotateSpeed={0.6} enableDamping maxPolarAngle={Math.PI * 0.62} minDistance={0.8} maxDistance={30} />
}

// ---------------------------------------------------------------- page
export default function LookDev() {
  const [quality, setQuality] = useState('high')
  const [toneMap, setToneMap] = useState('agx')
  const [pose, setPose] = useState('slash')
  const [view, setView] = useState('three')
  const [rotate, setRotate] = useState(false)
  const [vfxLoop, setVfxLoop] = useState(true)
  const [hull, setHull] = useState(true)
  const [envInk, setEnvInk] = useState(true)
  const swing = useRef(false)
  useEffect(() => {
    outlineUniforms.uEnabled.value = hull ? 1 : 0
  }, [hull])
  useEffect(() => {
    vfx.particleScale = tier(quality).particles
  }, [quality])
  useEffect(() => {
    if (import.meta.env.DEV) window.__lookdev = { setQuality, setToneMap, setPose, setView, setRotate, setVfxLoop, setHull, setEnvInk }
  }, [])
  const Btn = ({ on, onClick, children }) => (
    <button className={on ? 'on' : ''} onClick={onClick}>
      {children}
    </button>
  )
  return (
    <div className="app lookdev">
      <Canvas shadows={tier(quality).shadows ? 'percentage' : false} dpr={tierDpr(quality)} camera={{ fov: 35, near: 0.1, far: 800, position: VIEWS.three.pos }} gl={{ antialias: quality === 'low', toneMapping: THREE.NoToneMapping }}>
        <color attach="background" args={['#0b0918']} />
        <fogExp2 attach="fog" args={['#17122e', 0.014]} />
        <Suspense fallback={null}>
          <Sky />
          <Lights quality={quality} />
          <Arena />
          <Ren pose={pose} vfxLoop={vfxLoop} swing={swing} />
          <BlobShadow on={tier(quality).blobShadows} />
        </Suspense>
        <SlashTrail active={() => swing.current} />
        <HitSparks />
        <Shockwaves />
        <CameraRig view={view} rotate={rotate} />
        <CameraFxTicker />
        <PostStack quality={quality} toneMap={toneMap} envInk={envInk} />
        <PerfProbe />
      </Canvas>
      <div className="lookdev-panel">
        <h3>Look-dev · Ren Arata</h3>
        <div className="ld-row">
          <span>Quality</span>
          {Object.keys(QUALITY).map((q) => (
            <Btn key={q} on={quality === q} onClick={() => setQuality(q)}>
              {QUALITY[q].label}
            </Btn>
          ))}
        </div>
        <div className="ld-row">
          <span>Tone map</span>
          <Btn on={toneMap === 'agx'} onClick={() => setToneMap('agx')}>AgX</Btn>
          <Btn on={toneMap === 'aces'} onClick={() => setToneMap('aces')}>ACES</Btn>
        </div>
        <div className="ld-row">
          <span>Pose</span>
          {['idle', 'slash', 'guard', 'bow'].map((p) => (
            <Btn key={p} on={pose === p} onClick={() => setPose(p)}>
              {p}
            </Btn>
          ))}
        </div>
        <div className="ld-row">
          <span>View</span>
          {Object.keys(VIEWS).map((v) => (
            <Btn key={v} on={view === v} onClick={() => setView(v)}>
              {v}
            </Btn>
          ))}
        </div>
        <div className="ld-row">
          <Btn on={hull} onClick={() => setHull(!hull)}>hull outlines</Btn>
          <Btn on={envInk} onClick={() => setEnvInk(!envInk)}>env ink</Btn>
          <Btn on={vfxLoop} onClick={() => setVfxLoop(!vfxLoop)}>vfx loop</Btn>
          <Btn on={rotate} onClick={() => setRotate(!rotate)}>turntable</Btn>
        </div>
        <small>Drag to orbit · F3 performance overlay</small>
      </div>
      <PerfOverlay quality={quality} />
    </div>
  )
}

/** the game camera normally advances camera effects; here only the chromatic-aberration decay matters */
const _fxOut = { x: 0, y: 0, roll: 0, fov: 0 }
function CameraFxTicker() {
  useFrame((_, delta) => sampleCameraFx(delta, 1, _fxOut))
  return null
}
