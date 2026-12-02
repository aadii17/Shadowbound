import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { POOLS, RINGS } from '../../game/fx'
import { G } from '../../game/world'
import { useGame } from '../../game/store'
import { quatFromUpForward } from '../../game/math'
import { POWERS } from '../../game/data'

const _o = new THREE.Object3D()
const _q = new THREE.Quaternion()
const _v = new THREE.Vector3()
const _up = new THREE.Vector3()
const _c = new THREE.Color()

function ParticlePool({ pool, geo, material }) {
  const ref = useRef()
  const count = pool.arr.length
  useFrame(({ camera }) => {
    const m = ref.current
    if (!m) return
    let n = 0
    for (let i = 0; i < count; i++) {
      const p = pool.arr[i]
      if (!p.alive) continue
      const k = 1 - p.life / p.max
      _o.position.copy(p.pos)
      _o.quaternion.copy(camera.quaternion)
      _o.rotateZ(p.rot)
      const s = p.size * (0.4 + 0.6 * k)
      _o.scale.set(s, s, s)
      _o.updateMatrix()
      m.setMatrixAt(n, _o.matrix)
      if (material.blending === THREE.AdditiveBlending) _c.copy(p.color).multiplyScalar(k * 1.6)
      else _c.copy(p.color)
      m.setColorAt(n, _c)
      n++
    }
    m.count = n
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
  })
  const init = (m) => {
    ref.current = m
    if (m && !m.instanceColor) {
      for (let i = 0; i < count; i++) m.setColorAt(i, _c.set('#ffffff'))
      m.count = 0
    }
  }
  return <instancedMesh ref={init} args={[geo, material, count]} frustumCulled={false} />
}

function Particles() {
  const glowGeo = useMemo(() => new THREE.CircleGeometry(1, 6), [])
  const solidGeo = useMemo(() => new THREE.IcosahedronGeometry(0.8, 0), [])
  const glowMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), [])
  const solidMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffffff', flatShading: true, roughness: 0.9 }), [])
  return (
    <>
      <ParticlePool pool={POOLS.glow} geo={glowGeo} material={glowMat} />
      <ParticlePool pool={POOLS.solid} geo={solidGeo} material={solidMat} />
    </>
  )
}

function Rings() {
  const refs = useRef([])
  const geo = useMemo(() => new THREE.RingGeometry(0.85, 1, 48), [])
  const mats = useMemo(() => Array.from({ length: 24 }).map(() => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })), [])
  useFrame(() => {
    refs.current.forEach((m, i) => {
      if (!m) return
      const r = RINGS[i]
      m.visible = !!r
      if (!r) return
      const k = r.t / r.dur
      const e = 1 - Math.pow(1 - k, 3)
      m.position.copy(r.pos)
      quatFromUpForward(r.up, _v.set(1, 0, 0), _q)
      m.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2))
      const s = Math.max(0.01, r.radius * e)
      m.scale.set(s, s, s)
      mats[i].color.copy(r.color).multiplyScalar(1.5 * (1 - k))
    })
  })
  return mats.map((mt, i) => <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={geo} material={mt} visible={false} />)
}

function Slashes() {
  const refs = useRef([])
  const geo = useMemo(() => new THREE.RingGeometry(1.2, 2.5, 24, 1, -1.1, 2.2), [])
  const spinGeo = useMemo(() => new THREE.RingGeometry(1.4, 3.3, 40, 1, 0, Math.PI * 2), [])
  const mats = useMemo(() => Array.from({ length: 6 }).map(() => new THREE.MeshBasicMaterial({ color: '#dffbff', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false })), [])
  useFrame((_, dt) => {
    const list = G.slashes
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].t += dt
      if (list[i].t > 0.2) list.splice(i, 1)
    }
    while (list.length > 6) list.shift()
    refs.current.forEach((m, i) => {
      if (!m) return
      const s = list[i]
      m.visible = !!s
      if (!s) return
      const k = s.t / 0.2
      m.geometry = s.combo === 3 ? spinGeo : geo
      m.position.copy(s.pos).addScaledVector(s.up, s.combo === 2 ? 0.1 : -0.1)
      quatFromUpForward(s.up, s.facing, _q)
      m.quaternion.copy(_q)
      // flatten ring into the tangent plane and point its arc forward
      m.rotateX(-Math.PI / 2)
      m.rotateZ(Math.PI / 2 + (s.combo === 1 ? 0.3 : s.combo === 0 ? -0.3 : 0))
      if (s.combo === 2) m.rotateY(0.4)
      m.scale.setScalar(0.8 + k * 0.35)
      mats[i].opacity = (1 - k) * 0.85
    })
  })
  return mats.map((mt, i) => <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={geo} material={mt} visible={false} />)
}

function Projectiles() {
  const refs = useRef([])
  const fireMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ffe0a0', emissive: '#ff7a2a', emissiveIntensity: 4, toneMapped: false }), [])
  const sporeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d6ff9a', emissive: '#7aff3a', emissiveIntensity: 2.5, toneMapped: false, flatShading: true }), [])
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.22, 0), [])
  useFrame((s) => {
    refs.current.forEach((m, i) => {
      if (!m) return
      const p = G.projectiles[i]
      m.visible = !!p
      if (!p) return
      m.position.copy(p.pos)
      m.material = p.kind === 'fire' ? fireMat : sporeMat
      const k = p.kind === 'fire' ? 1.3 + Math.sin(s.clock.elapsedTime * 40) * 0.2 : 1.4
      m.scale.setScalar(k)
      m.rotation.x += 0.3
      m.rotation.y += 0.2
    })
  })
  return Array.from({ length: 40 }).map((_, i) => <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={geo} material={fireMat} visible={false} />)
}

function Pickups() {
  const refs = useRef([])
  const heal = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b6ffb0', emissive: '#3aff6a', emissiveIntensity: 2.2, toneMapped: false, flatShading: true }), [])
  const energy = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b0f6ff', emissive: '#3adcff', emissiveIntensity: 2.2, toneMapped: false, flatShading: true }), [])
  const geo = useMemo(() => new THREE.OctahedronGeometry(0.2, 0), [])
  useFrame((s) => {
    refs.current.forEach((m, i) => {
      if (!m) return
      const k = G.pickups[i]
      m.visible = !!k
      if (!k) return
      _up.copy(k.pos).normalize()
      m.position.copy(k.pos).addScaledVector(_up, Math.sin(s.clock.elapsedTime * 3 + k.id) * 0.12)
      m.material = k.kind === 'heal' ? heal : energy
      m.rotation.y = s.clock.elapsedTime * 2
    })
  })
  return Array.from({ length: 20 }).map((_, i) => <mesh key={i} ref={(el) => (refs.current[i] = el)} geometry={geo} material={heal} visible={false} />)
}

function AimMarker() {
  const ref = useRef()
  const beam = useRef()
  const target = useRef()
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), [])
  const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#8ff0ff', transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), [])
  useFrame((s) => {
    const st = useGame.getState()
    const p = G.player
    const show = st.screen === 'play' && !st.paused && !p.dead && !!st.equipped
    if (ref.current) {
      ref.current.visible = show
      if (show) {
        _up.copy(G.aim.point).normalize()
        ref.current.position.copy(G.aim.point).addScaledVector(_up, 0.08)
        quatFromUpForward(_up, G.aim.dir, _q)
        ref.current.quaternion.copy(_q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2))
        ref.current.rotateZ(s.clock.elapsedTime)
        mat.color.set(POWERS[st.equipped].color)
        const tk = G.aim.tkTarget
        ref.current.scale.setScalar(tk ? 0.7 : 0.45)
      }
    }
    // TK tether beam
    if (beam.current) {
      const o = p.holding
      beam.current.visible = !!o
      if (o && o.body) {
        const t = o.body.translation()
        const a = _v.copy(p.pos).addScaledVector(p.up, 0.3).addScaledVector(p.facing, 0.4)
        const b = new THREE.Vector3(t.x, t.y, t.z)
        const mid = a.clone().add(b).multiplyScalar(0.5)
        const len = a.distanceTo(b)
        beam.current.position.copy(mid)
        beam.current.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize())
        beam.current.scale.set(1 + Math.sin(s.clock.elapsedTime * 20) * 0.3, len, 1)
      }
    }
    // highlight ring under TK target
    if (target.current) {
      const tk = G.aim.tkTarget
      target.current.visible = !!tk && show
      if (tk) {
        const pos = tk.body ? (() => { const t = tk.body.translation(); return _v.set(t.x, t.y, t.z) })() : _v.copy(tk.pos)
        _up.copy(pos).normalize()
        target.current.position.copy(pos)
        target.current.quaternion.copy(quatFromUpForward(_up, G.cam.viewF, _q))
        target.current.rotateY(s.clock.elapsedTime * 2)
      }
    }
  })
  return (
    <>
      <mesh ref={ref} material={mat} visible={false}>
        <ringGeometry args={[0.7, 0.9, 4]} />
      </mesh>
      <mesh ref={beam} material={beamMat} visible={false}>
        <cylinderGeometry args={[0.05, 0.05, 1, 6, 1, true]} />
      </mesh>
      <group ref={target} visible={false}>
        <mesh material={beamMat} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.0, 0.04, 4, 24]} />
        </mesh>
      </group>
    </>
  )
}

export default function Effects() {
  return (
    <>
      <Particles />
      <Rings />
      <Slashes />
      <Projectiles />
      <Pickups />
      <AimMarker />
    </>
  )
}
