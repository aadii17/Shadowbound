import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { G } from '../../game/world'
import { quatFromUpForward } from '../../game/math'
import { spawnCamps } from '../../game/systems/enemies'
import { toonMat } from '../materials'

const _q = new THREE.Quaternion()
const _up = new THREE.Vector3()

function useEnemyMats() {
  return useMemo(() => {
    const S = (c, o = {}) => toonMat(c, o)
    return {
      thorn: S('#2a2433'),
      thornLight: S('#3b3346'),
      spike: S('#5b3f7a'),
      eye: new THREE.MeshStandardMaterial({ color: '#ffe4f2', emissive: '#ff3a8a', emissiveIntensity: 2.6, toneMapped: false }),
      pupil: new THREE.MeshBasicMaterial({ color: '#1a1020' }),
      teeth: new THREE.MeshBasicMaterial({ color: '#f4f0e6' }),
      pod: S('#c9b7c4'),
      bark: S('#4a3a46'),
      leaf: S('#3e3448'),
      mouth: new THREE.MeshStandardMaterial({ color: '#c6ff7a', emissive: '#7aff3a', emissiveIntensity: 2, toneMapped: false }),
      white: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      barBg: new THREE.MeshBasicMaterial({ color: '#1a1420', transparent: true, opacity: 0.7, depthTest: false }),
      barFg: new THREE.MeshBasicMaterial({ color: '#ff6a8a', depthTest: false }),
    }
  }, [])
}
function HealthBar({ e, m, y }) {
  const g = useRef()
  const fg = useRef()
  useFrame(({ camera }) => {
    if (!g.current) return
    const show = !e.dead && e.hp < e.maxHp && e.spawnT >= 1
    g.current.visible = show
    if (!show) return
    g.current.quaternion.copy(camera.quaternion)
    if (g.current.parent) {
      // cancel the parent rotation so the bar faces the camera
      g.current.parent.getWorldQuaternion(_q)
      g.current.quaternion.premultiply(_q.invert())
    }
    const k = Math.max(0, e.hp / e.maxHp)
    fg.current.scale.x = Math.max(0.001, k)
    fg.current.position.x = -(1 - k) * 0.45
  })
  return (
    <group ref={g} position={[0, y, 0]} renderOrder={10}>
      <mesh material={m.barBg} renderOrder={10}>
        <planeGeometry args={[1.0, 0.12]} />
      </mesh>
      <mesh ref={fg} material={m.barFg} position={[0, 0, 0.001]} renderOrder={11}>
        <planeGeometry args={[0.9, 0.07]} />
      </mesh>
    </group>
  )
}

function Thornling({ e, m }) {
  const root = useRef()
  const body = useRef()
  const eyes = useRef()
  const legs = useRef()
  const flashMat = useMemo(() => m.thorn.clone(), [m])
  useFrame((_, dt) => {
    if (!root.current) return
    _up.copy(e.pos).normalize()
    root.current.position.copy(e.pos).addScaledVector(_up, e.air || 0)
    quatFromUpForward(_up, e.facing, _q)
    root.current.quaternion.copy(_q)
    const t = e.anim
    let sy = 1
    let y = 0.5
    let rx = 0
    let shake = 0
    const moving = e.vel.lengthSq() > 0.3
    if (moving) y += Math.abs(Math.sin(t * 14)) * 0.18
    if (e.state === 'windup') {
      shake = 0.06
      sy = 0.8
      rx = -0.3
    }
    if (e.state === 'lunge') {
      sy = 1.2
      rx = 0.5
    }
    if (e.spawnT < 1) {
      y = -0.6 + e.spawnT * 1.1
    }
    let sc = 1
    if (e.dead) {
      sc = Math.max(0, 1 - e.deathT * 2.5)
    }
    root.current.visible = sc > 0.01
    body.current.position.set((Math.random() - 0.5) * shake, y, (Math.random() - 0.5) * shake)
    body.current.rotation.x = rx
    body.current.rotation.y += dt * (e.state === 'windup' ? 8 : 0)
    body.current.scale.set(sc, sc * sy, sc)
    flashMat.emissive.setRGB(e.flash > 0 ? 1 : e.burnT > 0 ? 0.6 : 0, e.flash > 0 ? 1 : e.burnT > 0 ? 0.25 : 0, e.flash > 0 ? 1 : 0)
    m.eye.emissiveIntensity = 3
    if (eyes.current) eyes.current.scale.setScalar(e.state === 'windup' ? 1.6 : 1)
    if (legs.current) legs.current.children.forEach((l, i) => (l.rotation.x = moving ? Math.sin(t * 16 + i * 1.6) * 0.6 : 0))
  })
  const spikes = useMemo(() => Array.from({ length: 9 }).map((_, i) => {
    const a = (i / 9) * Math.PI * 2
    const el = i % 2 ? 0.5 : -0.1
    return { p: [Math.cos(a) * 0.42 * Math.cos(el), 0.42 * Math.sin(el) + 0.05, Math.sin(a) * 0.42 * Math.cos(el)], r: [Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2 + (el > 0 ? 0.6 : 0)] }
  }), [])
  return (
    <group ref={root}>
      <group ref={body}>
        <mesh material={flashMat} castShadow scale={[1, 0.92, 1]}>
          <sphereGeometry args={[0.46, 16, 12]} />
        </mesh>
        {spikes.slice(0, 5).map((s, i) => (
          <mesh key={i} material={m.spike} position={s.p} rotation={s.r} scale={0.8}>
            <coneGeometry args={[0.07, 0.32, 5]} />
          </mesh>
        ))}
        {[-1, 1].map((sd) => (
          <mesh key={sd} material={m.thornLight} position={[sd * 0.22, 0.42, 0.05]} rotation={[0.2, 0, sd * -0.5]}>
            <coneGeometry args={[0.07, 0.3, 5]} />
          </mesh>
        ))}
        <group ref={eyes} position={[0.05, 0.12, 0.4]}>
          <mesh material={m.eye} scale={[0.17, 0.19, 0.08]}>
            <sphereGeometry args={[1, 12, 10]} />
          </mesh>
          <mesh material={m.pupil} position={[0, 0, 0.07]} scale={[0.05, 0.11, 0.02]}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
          <mesh material={m.eye} position={[-0.22, 0.08, -0.04]} scale={[0.06, 0.07, 0.04]}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
        </group>
        {[-0.15, -0.075, 0, 0.075, 0.15].map((x, i) => (
          <mesh key={'t' + i} material={m.teeth} position={[x, -0.12 + Math.abs(x) * 0.3, 0.42]} rotation={[0, 0, i % 2 ? Math.PI : 0]}>
            <coneGeometry args={[0.035, 0.09, 3]} />
          </mesh>
        ))}        <group ref={legs} position={[0, -0.32, 0]}>
          {[[-0.22, 0.15], [0.22, 0.15], [-0.22, -0.15], [0.22, -0.15]].map(([x, z], i) => (
            <mesh key={i} material={m.thornLight} position={[x, -0.1, z]}>
              <coneGeometry args={[0.06, 0.3, 4]} />
            </mesh>
          ))}
        </group>
      </group>
      <HealthBar e={e} m={m} y={1.5} />
    </group>
  )
}

function Spitter({ e, m }) {
  const root = useRef()
  const head = useRef()
  const stalk = useRef()
  const flashMat = useMemo(() => m.pod.clone(), [m])
  useFrame(() => {
    if (!root.current) return
    _up.copy(e.pos).normalize()
    root.current.position.copy(e.pos).addScaledVector(_up, e.air || 0)
    quatFromUpForward(_up, e.facing, _q)
    root.current.quaternion.copy(_q)
    const t = e.anim
    let swell = 1
    let tilt = Math.sin(t * 1.5) * 0.08
    if (e.state === 'windup') {
      const k = 1 - Math.max(0, e.t) / 0.75
      swell = 1 + k * 0.35
      tilt = -0.5 * k
    }
    if (e.recoil > 0) tilt = 0.4 * (e.recoil / 0.3)
    if (e.hitT > 0.2) tilt = Math.sin(t * 30) * 0.2
    let sc = e.dead ? Math.max(0, 1 - e.deathT * 2) : 1
    if (e.spawnT < 1) sc *= e.spawnT
    root.current.visible = sc > 0.01
    root.current.scale.setScalar(sc)
    head.current.scale.setScalar(swell)
    stalk.current.rotation.x = tilt
    flashMat.emissive.setRGB(e.flash > 0 ? 1 : 0, e.flash > 0 ? 1 : 0, e.flash > 0 ? 1 : 0)
  })
  return (
    <group ref={root}>
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2
        return (
          <mesh key={i} material={m.leaf} position={[Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55]} rotation={[0, -a, 0.25]} scale={[0.7, 0.08, 0.32]} castShadow>
            <icosahedronGeometry args={[1, 0]} />
          </mesh>
        )
      })}
      <group ref={stalk}>
        <mesh material={m.bark} position={[0, 0.6, 0]} castShadow>
          <cylinderGeometry args={[0.12, 0.22, 1.2, 5]} />
        </mesh>
        <group ref={head} position={[0, 1.45, 0]}>
          <mesh material={flashMat} castShadow>
            <icosahedronGeometry args={[0.55, 0]} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const a = (i / 6) * Math.PI * 2
            return (
              <mesh key={i} material={m.bark} position={[Math.cos(a) * 0.45, 0.12 * (i % 2), Math.sin(a) * 0.45]} rotation={[0, -a, 0]} castShadow>
                <boxGeometry args={[0.2, 0.55, 0.42]} />
              </mesh>
            )
          })}
          <mesh material={m.mouth} position={[0, 0.05, 0.5]}>
            <torusGeometry args={[0.18, 0.06, 4, 8]} />
          </mesh>
          {[[-0.22, 0.28, 0.42, 0.09], [0.2, 0.32, 0.43, 0.07], [0.02, 0.42, 0.38, 0.06], [-0.34, 0.05, 0.36, 0.05], [0.33, 0.1, 0.38, 0.06]].map(([x, y, z, s], i) => (
            <group key={'e' + i} position={[x, y, z]}>
              <mesh material={m.eye} scale={s}>
                <sphereGeometry args={[1, 10, 8]} />
              </mesh>
              <mesh material={m.pupil} position={[0, 0, s * 0.8]} scale={[s * 0.35, s * 0.6, s * 0.2]}>
                <sphereGeometry args={[1, 6, 5]} />
              </mesh>
            </group>
          ))}
        </group>
      </group>
      <HealthBar e={e} m={m} y={2.4} />
    </group>
  )
}

export default function Enemies() {
  const m = useEnemyMats()
  const [list, setList] = useState([])
  const sig = useRef('')
  useEffect(() => {
    spawnCamps()
    setList([...G.enemies])
  }, [])
  useFrame(() => {
    const s = G.enemies.length + ':' + (G.enemies.length ? G.enemies[G.enemies.length - 1].id : 0)
    if (s !== sig.current) {
      sig.current = s
      setList([...G.enemies])
    }
  })
  return (
    <group>
      {list.map((e) => (e.type === 'thornling' ? <Thornling key={e.id} e={e} m={m} /> : <Spitter key={e.id} e={e} m={m} />))}
    </group>
  )
}
