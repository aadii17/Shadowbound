// Debug view of hitboxes (toggle with ` or open with ?hitboxes):
// yellow = startup, red = active, grey = recovery, green = hurt spheres, blue = player.
// Also renders the energy-bow bolts (always on).
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { hitboxDebug, localToWorld } from '../../game/combat/hitbox'
import { bolts } from '../../game/combat/projectiles'

const COLORS = { startup: '#ffd24a', active: '#ff3b5c', recovery: '#8a8a8a', hurt: '#3bff8a', player: '#4aa8ff' }
const SPHERES = 48
const LINES = 12
const ARC_SEG = 28
const BOLTS = 24

const _a = new THREE.Vector3()
const _b = new THREE.Vector3()
const _p = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _z = new THREE.Vector3(0, 0, 1)

export function HitboxDebug() {
  const group = useRef(null)
  const { spheres, lines } = useMemo(() => {
    const sg = new THREE.SphereGeometry(1, 12, 8)
    const spheres = Array.from({ length: SPHERES }, () => {
      const m = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ wireframe: true, transparent: true, opacity: 0.7, depthTest: false }))
      m.renderOrder = 20
      m.visible = false
      return m
    })
    const lines = Array.from({ length: LINES }, () => {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ARC_SEG + 3) * 3), 3))
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9, depthTest: false }))
      l.renderOrder = 21
      l.frustumCulled = false
      l.visible = false
      return l
    })
    return { spheres, lines }
  }, [])

  useFrame(() => {
    const g = group.current
    if (!g) return
    if (!g.children.length) g.add(...spheres, ...lines)
    let si = 0
    let li = 0
    const on = hitboxDebug.enabled
    if (on) {
      for (const s of hitboxDebug.shapes) {
        const col = COLORS[s.phase]
        const h = s.h
        if (h.shape === 'sphere' && si < SPHERES) {
          const m = spheres[si++]
          const c = s.phase === 'hurt' || s.phase === 'player' ? _p.copy(s.origin) : localToWorld(s, h.offset, _p)
          m.position.copy(c)
          m.scale.setScalar(h.radius ?? 1)
          m.material.color.set(col)
          m.visible = true
        } else if (h.shape === 'capsule' && si + 1 < SPHERES && li < LINES) {
          const a = localToWorld(s, h.from, _a)
          const b = localToWorld(s, h.to, _b)
          for (const c of [a, b]) {
            const m = spheres[si++]
            m.position.copy(c)
            m.scale.setScalar(h.radius ?? 0.5)
            m.material.color.set(col)
            m.visible = true
          }
          const l = lines[li++]
          const arr = l.geometry.attributes.position.array
          arr.fill(0)
          for (let i = 0; i < ARC_SEG + 3; i++) {
            const c = i < (ARC_SEG + 3) / 2 ? a : b
            arr[i * 3] = c.x
            arr[i * 3 + 1] = c.y
            arr[i * 3 + 2] = c.z
          }
          l.geometry.attributes.position.needsUpdate = true
          l.material.color.set(col)
          l.visible = true
        } else if (h.shape === 'arc' && li < LINES) {
          // sector outline in the attacker's tangent plane: centre → arc → centre
          const l = lines[li++]
          const arr = l.geometry.attributes.position.array
          const base = localToWorld(s, h.offset, _a)
          const half = THREE.MathUtils.degToRad((h.arc ?? 120) / 2)
          const r = h.range ?? 2.5
          const put = (i, v) => {
            arr[i * 3] = v.x
            arr[i * 3 + 1] = v.y
            arr[i * 3 + 2] = v.z
          }
          put(0, base)
          for (let i = 0; i <= ARC_SEG; i++) {
            const t = -half + (2 * half * i) / ARC_SEG
            _b.copy(base).addScaledVector(s.fwd, Math.cos(t) * r).addScaledVector(s.right, Math.sin(t) * r)
            put(i + 1, _b)
          }
          put(ARC_SEG + 2, base)
          l.geometry.attributes.position.needsUpdate = true
          l.material.color.set(col)
          l.visible = true
        }
      }
    }
    for (let i = si; i < SPHERES; i++) spheres[i].visible = false
    for (let i = li; i < LINES; i++) lines[i].visible = false
  })
  return <group ref={group} />
}

export function Bolts() {
  const group = useRef(null)
  const meshes = useMemo(() => {
    const geo = new THREE.CylinderGeometry(0.05, 0.05, 1, 6)
    geo.rotateX(Math.PI / 2)
    return Array.from({ length: BOLTS }, () => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#8ff7ff', toneMapped: false }))
      m.visible = false
      m.frustumCulled = false
      return m
    })
  }, [])
  useFrame(() => {
    const g = group.current
    if (!g) return
    if (!g.children.length) g.add(...meshes)
    let i = 0
    for (const b of bolts) {
      if (i >= BOLTS) break
      const m = meshes[i++]
      const pd = b.def.projectile
      m.visible = true
      m.position.copy(b.pos)
      m.quaternion.copy(_q.setFromUnitVectors(_z, _a.copy(b.vel).normalize()))
      m.scale.set(pd.radius * 2.5, pd.radius * 2.5, pd.length)
      m.material.color.set(pd.color)
    }
    for (; i < BOLTS; i++) meshes[i].visible = false
  })
  return <group ref={group} />
}
