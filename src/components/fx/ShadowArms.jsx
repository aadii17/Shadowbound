// Umbral Arms construct (brief §7): two huge shadow arms that rise over the
// shoulders and swing down with each hit. Used by Kazuki (arena.boss.arms) and
// by the player's Umbral Arms ability (abilityState.arms). Placeholder built
// from primitives until a proper construct mesh / VFX exists.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { G } from '../../game/world'
import { arena } from '../../game/arena/ArenaManager'
import { abilityState } from '../../game/abilities/AbilityManager'
import { quatFromUpForward } from '../../game/math'
import { getUp } from '../../game/space'

const _q = new THREE.Quaternion()
const _up = new THREE.Vector3()

function buildArm(shell, core) {
  const arm = new THREE.Group()
  const add = (geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) => {
    const m = new THREE.Mesh(geo, mat)
    m.position.set(...pos)
    m.rotation.set(...rot)
    m.scale.set(...scale)
    m.frustumCulled = false
    arm.add(m)
    return m
  }
  // upper arm → forearm → three claws, pointing along +Z (forward) at rest
  add(new THREE.CylinderGeometry(0.22, 0.3, 1.4, 8), shell, [0, 0, 0.7], [Math.PI / 2, 0, 0])
  add(new THREE.CylinderGeometry(0.14, 0.2, 1.3, 8), shell, [0, 0, 1.95], [Math.PI / 2, 0, 0])
  add(new THREE.CylinderGeometry(0.06, 0.1, 2.5, 6), core, [0, 0, 1.3], [Math.PI / 2, 0, 0])
  for (const x of [-0.18, 0, 0.18]) add(new THREE.ConeGeometry(0.08, 0.7, 5), shell, [x, 0, 2.85], [Math.PI / 2, 0, x * 1.4])
  return arm
}

/** source() → { pos, facing, up, on (0..1), swing (0..1), side (±1), scale } or null */
export function ShadowArms({ source }) {
  const root = useRef(null)
  const { arms, shell, core } = useMemo(() => {
    const shell = new THREE.MeshBasicMaterial({ color: '#160c20', transparent: true, opacity: 0.88, depthWrite: false })
    const core = new THREE.MeshBasicMaterial({ color: new THREE.Color('#d6455a').multiplyScalar(1.8), transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false })
    return { arms: [buildArm(shell, core), buildArm(shell, core)], shell, core }
  }, [])
  useFrame((state, delta) => {
    const r = root.current
    if (!r) return
    const s = source()
    r.visible = !!s && s.on > 0.02
    if (!r.visible) return
    const dt = Math.min(delta, 1 / 20)
    r.position.copy(s.pos)
    quatFromUpForward(s.up, s.facing, _q)
    r.quaternion.copy(_q)
    r.scale.setScalar(s.scale || 1)
    shell.opacity = 0.88 * Math.min(1, s.on)
    core.opacity = 0.9 * Math.min(1, s.on)
    arms.forEach((a, i) => {
      const side = i === 0 ? 1 : -1
      a.position.set(side * 0.95, 1.75, -0.35)
      // the active arm swings from raised to slammed; the other stays coiled
      const active = side === s.side
      const target = active ? THREE.MathUtils.lerp(-1.3, 0.55, s.swing) : -1.0 + Math.sin(state.clock.elapsedTime * 3 + i) * 0.08
      a.rotation.x += (target - a.rotation.x) * (1 - Math.exp(-(active ? 26 : 8) * dt))
      a.rotation.y = -side * 0.35
    })
  })
  return (
    <group ref={root} visible={false}>
      <primitive object={arms[0]} />
      <primitive object={arms[1]} />
    </group>
  )
}

const _bossOut = { pos: new THREE.Vector3(), facing: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), on: 0, swing: 0, side: 1, scale: 1.15 }
/** Kazuki's arms */
export function BossArms() {
  return (
    <ShadowArms
      source={() => {
        const b = arena.boss
        if (!b || !b.arms || b.hidden) return null
        _bossOut.pos.copy(b.pos)
        _bossOut.facing.copy(b.facing)
        _bossOut.on = b.arms.on
        _bossOut.swing = b.arms.swing
        _bossOut.side = b.arms.side
        return _bossOut
      }}
    />
  )
}

const _plOut = { pos: new THREE.Vector3(), facing: new THREE.Vector3(), up: new THREE.Vector3(), on: 0, swing: 0, side: 1, scale: 0.9 }
/** the player's Umbral Arms ability */
export function PlayerArms() {
  return (
    <ShadowArms
      source={() => {
        const a = abilityState.arms
        if (!a) return null
        const p = G.player
        getUp(p.pos, _up)
        _plOut.up.copy(_up)
        // feet: the player's position is the capsule centre
        _plOut.pos.copy(p.pos).addScaledVector(_up, -0.9)
        _plOut.facing.copy(p.facing)
        _plOut.on = a.on
        _plOut.swing = a.swing
        _plOut.side = a.side
        return _plOut
      }}
    />
  )
}
