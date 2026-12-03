// Kiriko's full white spirit-fox form (REF-03 "Fox Form") for Hundred-Tail
// Illusion. Placeholder built from primitives until a real quadruped exists:
// white body, red markings, one huge tail with a violet tip, running cycle.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { addOutlines } from '../../game/render/outline'
import { quatFromUpForward } from '../../game/math'
import { arena } from '../../game/arena/ArenaManager'
import { emit } from '../../game/fx'

const UP = new THREE.Vector3(0, 1, 0)
const _q = new THREE.Quaternion()
const _v = new THREE.Vector3()
const _z = new THREE.Vector3()

export function SpiritFox() {
  const root = useRef(null)
  const legs = useRef([])
  const tail = useRef(null)
  const { group } = useMemo(() => {
    const fur = createToonMaterial({ color: '#f2eefa', shadowTint: '#8f80c8', rimStrength: 0.6, rimColor: '#ba5dff' })
    const mark = new THREE.MeshBasicMaterial({ color: new THREE.Color('#cf3e5b').multiplyScalar(1.4), toneMapped: false })
    const tip = createToonMaterial({ color: '#ba5dff', emissive: '#6b2fd0', emissiveIntensity: 0.8, shadowTint: '#5a2a9a' })
    const g = new THREE.Group()
    const part = (geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => {
      const m = new THREE.Mesh(geo, mat)
      m.position.set(...pos)
      m.rotation.set(...rot)
      m.scale.set(...scale)
      m.castShadow = true
      g.add(m)
      return m
    }
    part(new THREE.SphereGeometry(0.5, 16, 12), fur, [0, 1.0, 0], [0, 0, 0], [0.75, 0.7, 1.5]) // body
    part(new THREE.SphereGeometry(0.42, 14, 10), fur, [0, 1.25, 0.65], [0, 0, 0], [0.9, 0.95, 1]) // chest
    part(new THREE.SphereGeometry(0.3, 14, 10), fur, [0, 1.62, 1.05], [0, 0, 0], [0.9, 0.85, 1.05]) // head
    part(new THREE.ConeGeometry(0.16, 0.42, 10), fur, [0, 1.56, 1.42], [Math.PI / 2, 0, 0]) // snout
    for (const s of [-1, 1]) {
      part(new THREE.ConeGeometry(0.1, 0.32, 6), fur, [s * 0.17, 1.95, 0.98], [-0.1, 0, -s * 0.2]) // ears
      part(new THREE.BoxGeometry(0.03, 0.03, 0.22), mark, [s * 0.14, 1.7, 1.28], [0, s * 0.4, 0]) // face markings
      part(new THREE.TorusGeometry(0.16, 0.018, 6, 16, Math.PI), mark, [s * 0.38, 1.05, -0.1], [0, s * Math.PI / 2, 0]) // flank swirl
    }
    for (const [x, z] of [
      [-0.22, 0.6],
      [0.22, 0.6],
      [-0.22, -0.55],
      [0.22, -0.55],
    ]) {
      const leg = new THREE.Group()
      leg.position.set(x, 0.95, z)
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.06, 0.9, 8), fur)
      l.position.y = -0.45
      l.castShadow = true
      leg.add(l)
      g.add(leg)
      legs.current.push(leg)
    }
    // one huge tail: tapered spheres along an S-curve, white fading to violet
    const t = new THREE.Group()
    t.position.set(0, 1.15, -0.75)
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.4, -0.6), new THREE.Vector3(0, 1.0, -0.9), new THREE.Vector3(0, 1.6, -0.6)])
    for (let i = 0; i < 9; i++) {
      const k = i / 8
      const p = curve.getPoint(k)
      const r = 0.16 + Math.sin(Math.PI * Math.min(1, k * 1.2)) * 0.3
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), k > 0.72 ? tip : fur)
      m.position.copy(p)
      m.castShadow = true
      t.add(m)
    }
    g.add(t)
    tail.current = t
    g.scale.setScalar(1.35)
    addOutlines(g, { width: 0.003 })
    return { group: g }
  }, [])

  useFrame((state, delta) => {
    const r = root.current
    const b = arena.boss
    if (!r || !b) return
    const on = b.form === 'fox'
    r.visible = on
    if (!on) return
    const t = state.clock.elapsedTime
    r.position.copy(b.pos)
    quatFromUpForward(UP, b.facing, _q)
    r.quaternion.slerp(_q, 1 - Math.exp(-14 * Math.min(delta, 1 / 20)))
    // gallop
    const ph = t * 14
    legs.current.forEach((l, i) => (l.rotation.x = Math.sin(ph + (i < 2 ? 0 : Math.PI) + (i % 2) * 0.6) * 0.8))
    if (tail.current) tail.current.rotation.y = Math.sin(t * 3) * 0.25
    if (Math.random() < 0.6) emit(_v.copy(b.pos).addScaledVector(UP, 1.2 + Math.random()), _z.set(0, 0.6, 0), '#9fd8ff', 0.6, 0.18)
  })
  return (
    <group ref={root} visible={false}>
      <primitive object={group} />
    </group>
  )
}
