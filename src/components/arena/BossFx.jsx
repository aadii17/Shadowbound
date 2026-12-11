// Shared renderers for boss hazards (persistent vine lanes, mist zones) and
// boss projectiles (petals, orbs). Pooled; read from arena.boss every frame.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { arena } from '../../game/arena/ArenaManager'
import { hideFromOverride } from '../fx/CombatVfx'

const HAZ_POOL = 12
const SHOT_POOL = 48
const CRES_POOL = 8

const hazFrag = /* glsl */ `
  uniform vec3 uColor; uniform float uTime; uniform float uKind; uniform float uFade;
  varying vec2 vUv;
  void main() {
    float a;
    if (uKind < 0.5) {
      // vine lane: twisting strands across the width, bright edges
      float strands = 0.5 + 0.5 * sin(vUv.y * 60.0 + sin(vUv.x * 12.0 + uTime * 2.0) * 2.0);
      float edge = smoothstep(0.35, 0.5, abs(vUv.x - 0.5));
      a = 0.35 + strands * 0.35 + edge * 0.5;
    } else {
      // mist: soft disc with drifting swirl
      float r = length(vUv * 2.0 - 1.0);
      if (r > 1.0) discard;
      float sw = 0.5 + 0.5 * sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 5.0 + uTime * 1.5 + r * 6.0);
      a = (1.0 - r * r) * (0.35 + sw * 0.25) + smoothstep(0.9, 1.0, r) * 0.4;
    }
    gl_FragColor = vec4(uColor * 1.3, a * uFade);
  }`

export function Hazards() {
  const pool = useMemo(
    () =>
      Array.from({ length: HAZ_POOL }, () => {
        const mat = new THREE.ShaderMaterial({
          uniforms: { uColor: { value: new THREE.Color() }, uTime: { value: 0 }, uKind: { value: 0 }, uFade: { value: 1 } },
          vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader: hazFrag,
          transparent: true,
          depthWrite: false,
          toneMapped: false,
          polygonOffset: true,
          polygonOffsetFactor: -1,
        })
        const m = hideFromOverride(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat))
        m.visible = false
        m.renderOrder = 2
        return m
      }),
    []
  )
  const group = useRef(null)
  useFrame((state) => {
    const g = group.current
    if (!g) return
    if (!g.children.length) g.add(...pool)
    const list = arena.boss?.hazards || []
    let i = 0
    for (const h of list) {
      if (i >= HAZ_POOL) break
      const m = pool[i++]
      const u = m.material.uniforms
      u.uTime.value = state.clock.elapsedTime
      u.uColor.value.copy(h.color)
      u.uFade.value = Math.min(1, h.t / 0.2, (h.dur - h.t) / 0.4)
      m.visible = true
      if (h.kind === 'line') {
        u.uKind.value = 0
        m.scale.set(h.width, h.length, 1)
        m.position.copy(h.pos).addScaledVector(h.dir, h.length / 2)
        m.position.y += 0.02
        m.rotation.set(-Math.PI / 2, 0, Math.atan2(h.dir.x, h.dir.z) + Math.PI)
      } else {
        u.uKind.value = 1
        m.scale.set(h.radius * 2, h.radius * 2, 1)
        m.position.copy(h.pos)
        m.position.y += 0.04
        m.rotation.set(-Math.PI / 2, 0, 0)
      }
    }
    for (; i < HAZ_POOL; i++) pool[i].visible = false
  })
  return <group ref={group} />
}

export function Shots() {
  const meshes = useMemo(() => {
    const geo = new THREE.IcosahedronGeometry(1, 0)
    geo.scale(1, 0.35, 1.6)
    const ball = new THREE.SphereGeometry(1, 12, 10)
    // crescent construct: a flat half-ring facing its travel direction
    const cres = new THREE.TorusGeometry(1, 0.16, 6, 22, Math.PI)
    cres.rotateX(Math.PI / 2)
    cres.scale(1, 0.6, 1)
    return Array.from({ length: SHOT_POOL * 2 + CRES_POOL }, (_, i) => {
      const m = new THREE.Mesh(i < SHOT_POOL ? geo : i < SHOT_POOL * 2 ? ball : cres, new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, side: THREE.DoubleSide }))
      m.visible = false
      m.frustumCulled = false
      return m
    })
  }, [])
  const group = useRef(null)
  const z = useMemo(() => new THREE.Vector3(0, 0, 1), [])
  const d = useMemo(() => new THREE.Vector3(), [])
  useFrame((state) => {
    const g = group.current
    if (!g) return
    if (!g.children.length) g.add(...meshes)
    const list = arena.boss?.shots || []
    let i = 0
    let j = SHOT_POOL
    let c = SHOT_POOL * 2
    for (const s of list) {
      if (s.kind === 'crescent') {
        if (c >= SHOT_POOL * 2 + CRES_POOL) continue
        const m = meshes[c++]
        // hidden while the telegraph is up
        m.visible = !(s.delay > 0)
        m.position.copy(s.pos)
        m.quaternion.setFromUnitVectors(z, d.copy(s.vel).normalize())
        m.scale.setScalar(s.radius * (1 + Math.sin(state.clock.elapsedTime * 30) * 0.05))
        m.material.color.copy(s.color).multiplyScalar(2.2)
        continue
      }
      const round = s.kind === 'orb' || s.kind === 'fox'
      if (round ? j >= SHOT_POOL * 2 : i >= SHOT_POOL) continue
      const m = meshes[round ? j++ : i++]
      m.visible = true
      m.position.copy(s.pos)
      m.quaternion.setFromUnitVectors(z, d.copy(s.vel).normalize())
      if (s.kind === 'fox') m.scale.set(s.radius * 0.7, s.radius * 0.75, s.radius * 2)
      else if (s.kind === 'orb') m.scale.setScalar(s.radius * (0.85 + Math.sin(state.clock.elapsedTime * 12 + j) * 0.12))
      else {
        m.rotateZ(state.clock.elapsedTime * 8 + i)
        m.scale.setScalar(s.radius * 0.8)
      }
      m.material.color.copy(s.color).multiplyScalar(s.kind === 'petal' ? 1.8 : 2.4)
    }
    for (; i < SHOT_POOL; i++) meshes[i].visible = false
    for (; j < SHOT_POOL * 2; j++) meshes[j].visible = false
    for (; c < SHOT_POOL * 2 + CRES_POOL; c++) meshes[c].visible = false
  })
  return <group ref={group} />
}
