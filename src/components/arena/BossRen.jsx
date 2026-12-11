// Boss renderer shared by every boss on the Ren skeleton, driven by the
// BossStateMachine, plus pooled shade / decoy clones. Per-boss visuals below:
// Ren Arata uses the sheet palette; other bosses are placeholders built from
// the same rig + an appearance until their own models exist.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { setupRen } from '../actors/renRig'
import { makeProps } from '../actors/Player'
import { makePoseState, poseTargets, applyPose } from '../actors/renPose'
import { quatFromUpForward } from '../../game/math'
import { arena } from '../../game/arena/ArenaManager'
import { SlashTrail } from '../fx/CombatVfx'
import { applyAppearance } from '../actors/appearanceRig'
import { KUROHANA_LOOK } from '../../game/boss/configs/kurohana'
import { KIRIKO_LOOK } from '../../game/boss/configs/kiriko'
import { KAZUKI_LOOK } from '../../game/boss/configs/kazuki'
import { BossArms } from '../fx/ShadowArms'
import { addOutlines } from '../../game/render/outline'
import { SpiritFox } from './SpiritFox'

// a separate URL gives each boss its own parsed copy of the GLB (the player keeps theirs)
export const BOSS_VISUALS = {
  ren: { url: '/models/ren.glb?boss=ren', look: null, shade: 'ghost', trail: '#8a3cff', sword: true },
  // decoys are full mirror copies; the tell is that only the real Kurohana casts a shadow
  kurohana: { url: '/models/ren.glb?boss=kurohana', look: KUROHANA_LOOK, shade: 'mirror', trail: '#b89cff', sword: false },
  // the real Kiriko carries a faint red rim light; her decoys don't (works at every quality tier)
  kiriko: { url: '/models/ren.glb?boss=kiriko', look: KIRIKO_LOOK, shade: 'mirror', trail: '#ba5dff', sword: false, rim: '#ff4a5a', fox: true },
  // Veil Step afterimages are ghosts; his Umbral Arms construct rises over his shoulders
  kazuki: { url: '/models/ren.glb?boss=kazuki', look: KAZUKI_LOOK, shade: 'ghost', trail: '#d6455a', sword: false, arms: true },
}
export const BOSS_MODEL_URL = BOSS_VISUALS.ren.url
const UP = new THREE.Vector3(0, 1, 0)
const _q = new THREE.Quaternion()
const SHADES = 3
const FAST_POSES = new Set(['slashR', 'slashL', 'dash', 'slam'])

export default function BossRen({ boss = 'ren' }) {
  const vis = BOSS_VISUALS[boss] || BOSS_VISUALS.ren
  const gltf = useGLTF(vis.url)
  const props = useMemo(() => makeProps(false), [])
  const rig = useMemo(() => {
    const r = setupRen(gltf.scene, { sword: props.sword, artifact: props.artifact, palette: 'ren' })
    if (vis.look) applyAppearance(r, vis.look)
    return r
  }, [gltf, props, vis])
  const root = useRef(null)
  const light = useRef(null)
  const pose = useRef(makePoseState())
  // shade clones share the rest pose (cloned straight after setup)
  const shades = useMemo(() => {
    const ghost = new THREE.MeshBasicMaterial({ color: '#2a1a62', transparent: true, opacity: 0.6, depthWrite: false })
    const edge = new THREE.MeshBasicMaterial({ color: '#8f7bff', side: THREE.BackSide, transparent: true, opacity: 0.8 })
    return Array.from({ length: SHADES }, () => {
      const scene = cloneSkinned(rig.scene)
      const bones = {}
      scene.traverse((o) => {
        if (o.isBone) bones[o.name] = o
        if (o.isMesh) {
          o.castShadow = false
          if (vis.shade === 'ghost') o.material = o.userData.isOutline ? edge : ghost
        }
      })
      scene.visible = false
      return { scene, rig: { scene, bones, rest: rig.rest }, pose: makePoseState(), mat: ghost }
    })
  }, [rig, vis])

  // red rim tell: a thin additive outline on the real boss only, added after the decoys were cloned
  useEffect(() => {
    if (!vis.rim) return
    const ol = addOutlines(rig.scene, { color: vis.rim, width: 0.0045, exclude: /_outline$|^REN_eye/ })
    ol.material.transparent = true
    ol.material.opacity = 0.7
    ol.material.blending = THREE.AdditiveBlending
    ol.material.depthWrite = false
    return () => ol.remove()
  }, [rig, vis])

  useEffect(() => {
    // Ren holds the sword permanently; Kurohana fights with magic (no blade)
    props.sword.visible = vis.sword
    props.artifact.visible = vis.sword
    props.bow.visible = false
  }, [props, vis])

  useFrame((state, delta) => {
    const b = arena.boss
    const r = root.current
    if (!b || !r) return
    const dt = Math.min(delta, 1 / 20)
    const t = state.clock.elapsedTime
    // ---- boss ----
    // Kiriko's ultimate swaps the humanoid for the spirit fox
    r.visible = !b.hidden && b.form !== 'fox'
    r.position.copy(b.pos)
    // shadow step: sink into the floor as it fades
    r.position.y -= (1 - b.alpha) * 1.6
    quatFromUpForward(UP, b.facing, _q)
    r.quaternion.slerp(_q, 1 - Math.exp(-18 * dt))
    const target = poseTargets(b.pose.name, b.pose.t, t)
    applyPose(rig, pose.current, target, dt, FAST_POSES.has(b.pose.name))
    rig.scene.position.y = -pose.current.drop
    rig.scene.rotation.x = pose.current.tilt
    props.blade.emissiveIntensity = b.glow * 2.6 + (b.flash > 0 ? 1.5 : 0)
    if (light.current) light.current.intensity = b.glow * 5 + (b.flash > 0 ? 3 : 0)
    // painted face: narrowed while fighting, closed when beaten
    rig.face?.setFrame(b.state === 'defeat' ? 'closed' : b.state === 'observe' || b.state === 'intro' ? 'open' : 'focus')

    // ---- shades ----
    for (let i = 0; i < SHADES; i++) {
      const sh = shades[i]
      const s = b.shades.find((x) => x.slot === i && !x.dead)
      sh.scene.visible = !!s
      if (!s) continue
      sh.scene.position.copy(s.pos)
      const fade = s.state === 'appear' ? Math.min(1, s.t / 0.5) : s.state === 'fade' ? Math.max(0, 1 - s.t / 0.4) : 1
      sh.scene.position.y -= (1 - fade) * 1.4
      if (vis.shade === 'ghost') sh.mat.opacity = 0.6 * fade
      quatFromUpForward(UP, s.state === 'lunge' ? s.dir : s.facing, sh.scene.quaternion)
      const name = s.kind === 'decoy' ? (s.fireT < 0.5 ? 'cast' : 'stance') : s.state === 'lunge' ? 'dash' : s.state === 'aim' ? 'crouch' : 'stance'
      applyPose(sh.rig, sh.pose, poseTargets(name, Math.min(1, s.t / 0.4), t), dt, s.state === 'lunge')
    }
  })

  const swinging = () => {
    const b = arena.boss
    return !!b && !b.hidden && (FAST_POSES.has(b.pose.name) || b.state === 'move') && b.glow > 0.5
  }

  return (
    <>
      <group ref={root}>
        <primitive object={rig.scene} />
        <pointLight ref={light} color="#8f6bff" intensity={0} distance={7} decay={2} position={[0, 1.3, 0.4]} />
      </group>
      {shades.map((s, i) => (
        <primitive key={i} object={s.scene} />
      ))}
      {vis.fox && <SpiritFox />}
      {vis.arms && <BossArms />}
      {vis.sword && <SlashTrail active={swinging} base={props.bladeBase} tip={props.bladeTip} color={vis.trail} />}
    </>
  )
}
