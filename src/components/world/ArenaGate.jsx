// World entrance to the Forgotten Shrine (brief §5: visible landmark): a
// violet-lit torii with a swirling shadow portal near Old Shrine Park.
// Placed procedurally on a ring around the park, on the first clear spot.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { G, register } from '../../game/world'
import { useGame } from '../../game/store'
import { SITES } from '../../game/layout'
import { groundAt } from '../../game/terrain'
import { blockedByCity, insideSite } from '../../game/city'
import { quatFromUpForward, projectTangent } from '../../game/math'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { enterArena } from '../../game/arena/ArenaManager'
import { ARENAS } from '../../game/arena/arena.config'

const BOSS_NAMES = { ren: 'Ren Arata', kurohana: 'Kurohana Ren', kiriko: 'Kiriko', kazuki: 'Kazuki Araya' }

export const ARENA_DEV = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('arena') : null

function findSpot(def) {
  const f = SITES[def.gate.site].frame
  for (const r of def.gate.ring) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + 0.3
      const w = f.toWorld(Math.cos(a) * r, 0, Math.sin(a) * r)
      const dir = w.clone().normalize()
      if (blockedByCity(dir, 3.5)) continue
      if (insideSite && insideSite(dir, -1)) continue
      const pos = groundAt(w, 0)
      // face the park centre
      const center = f.toWorld(0, 0, 0)
      const up = pos.clone().normalize()
      const fwd = projectTangent(center.clone().sub(pos), up).normalize()
      return { pos, up, fwd }
    }
  }
  const pos = groundAt(f.toWorld(0, 0, 13), 0)
  return { pos, up: pos.clone().normalize(), fwd: projectTangent(f.toWorld(0, 0, 0).sub(pos), pos.clone().normalize()).normalize() }
}

export default function ArenaGate({ arenaId = 'shrine' }) {
  const def = ARENAS[arenaId]
  const spot = useMemo(() => findSpot(def), [def])
  const group = useRef(null)
  const swirl = useRef(null)
  const quat = useMemo(() => quatFromUpForward(spot.up, spot.fwd), [spot])
  const mats = useMemo(
    () => ({
      post: createToonMaterial({ color: '#4a2436', shadowTint: '#2a1a3a', rimStrength: 0.3 }),
      beam: createToonMaterial({ color: '#1d1a28', rimStrength: 0.2 }),
      portal: new THREE.MeshBasicMaterial({ color: new THREE.Color(def.gate.color).multiplyScalar(1.6), transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }),
      core: new THREE.MeshBasicMaterial({ color: '#0b0716', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
    }),
    []
  )
  useEffect(() => {
    const item = {
      pos: spot.pos.clone().addScaledVector(spot.up, 1),
      radius: 3.2,
      prompt: 'Enter the ' + def.name + ' — Boss: ' + (BOSS_NAMES[def.boss] || def.boss),
      enabled: () => !useGame.getState().arena && !useGame.getState().loadoutScreen,
      // pre-fight loadout first (ui/LoadoutScreen.jsx), which then enters the arena
      onInteract: () => useGame.setState({ loadoutScreen: { arena: arenaId }, prompt: null }),
    }
    if (import.meta.env.DEV) (window.__gates = window.__gates || {})[arenaId] = item
    if (import.meta.env.DEV && arenaId === 'shrine') window.__gate = item
    return register(G.interactables, item)
  }, [spot, arenaId, def])
  // ?arena=shrine jumps straight in once play has started (testing)
  const auto = useRef(false)
  useFrame((state) => {
    if (swirl.current) swirl.current.rotation.z = state.clock.elapsedTime * 0.8
    if (ARENA_DEV === arenaId && !auto.current && G.mode === 'play' && G.time > 2 && useGame.getState().screen === 'play') {
      auto.current = true
      enterArena(ARENA_DEV)
    }
  })
  return (
    <group ref={group} position={spot.pos} quaternion={quat}>
      {[-1.8, 1.8].map((x) => (
        <mesh key={x} material={mats.post} position={[x, 2.4, 0]} castShadow>
          <cylinderGeometry args={[0.22, 0.26, 4.8, 10]} />
        </mesh>
      ))}
      <mesh material={mats.beam} position={[0, 4.95, 0]} castShadow>
        <boxGeometry args={[5.2, 0.32, 0.42]} />
      </mesh>
      <mesh material={mats.post} position={[0, 4.35, 0]}>
        <boxGeometry args={[4.2, 0.22, 0.3]} />
      </mesh>
      <group position={[0, 2.1, 0]}>
        <mesh material={mats.core}>
          <circleGeometry args={[1.45, 40]} />
        </mesh>
        <mesh ref={swirl} material={mats.portal}>
          <ringGeometry args={[0.9, 1.6, 40, 1, 0, Math.PI * 1.6]} />
        </mesh>
      </group>
      <pointLight color={def.gate.color} intensity={6} distance={10} decay={2} position={[0, 2.2, 0.8]} />
    </group>
  )
}
