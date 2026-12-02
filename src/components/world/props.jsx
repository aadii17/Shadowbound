import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { RigidBody, CuboidCollider, CylinderCollider, BallCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { G, register } from '../../game/world'
import { useGame } from '../../game/store'
import { CHESTS, POWERS } from '../../game/data'
import { burst, ring } from '../../game/fx'
import { sfx } from '../../game/audio'
import { groundAt } from '../../game/terrain'
import { mat } from '../materials'

export function Site({ site, children }) {
  const f = site.frame
  return (
    <RigidBody type="fixed" colliders={false} position={f.origin.toArray()} rotation={f.euler}>
      {children}
    </RigidBody>
  )
}

/** local y of the terrain under a local (x,z) of a frame */
export function localGround(frame, x, z) {
  const w = frame.toWorld(x, 0, z)
  const g = groundAt(w)
  return frame.toLocal(g).y
}

export function useInteract(make, deps = []) {
  useEffect(() => {
    const it = make()
    if (!it) return
    return register(G.interactables, it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export function useFireTarget(make, deps = []) {
  useEffect(() => {
    const it = make()
    if (!it) return
    return register(G.fireTargets, it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

// ---------------------------------------------------------------- Waystone
export function Waystone({ frame, cpKey, x, z }) {
  const y = useMemo(() => localGround(frame, x, z), [frame, x, z])
  const active = useGame((s) => s.checkpoint === cpKey)
  const gem = useRef()
  useInteract(
    () => ({
      pos: frame.toWorld(x, y + 0.9, z),
      radius: 2.3,
      prompt: 'Attune to Waystone (rest & save)',
      onInteract: () => {
        const st = useGame.getState()
        st.setCheckpoint(cpKey)
        st.applyStats(true)
        G.player.hp = G.player.maxHp
        G.player.energy = G.player.maxEnergy
        sfx('heal', 0.7)
        sfx('solve', 0.3)
        burst(frame.toWorld(x, y + 2, z), { count: 30, color: '#8ff0ff', color2: '#ffffff', speed: 4, life: 0.9, size: 0.16, grav: -2 })
        st.toast('Waystone attuned', 'Health restored · progress saved', 'save')
      },
    }),
    [frame, x, z, y]
  )
  useFrame((s) => {
    if (!gem.current) return
    gem.current.rotation.y += 0.02
    gem.current.position.y = 2.25 + Math.sin(s.clock.elapsedTime * 2) * 0.1
  })
  return (
    <group position={[x, y, z]}>
      <CylinderCollider args={[0.9, 0.45]} position={[0, 0.9, 0]} />
      <mesh material={mat('stoneDark')} position={[0, 0.12, 0]} receiveShadow>
        <cylinderGeometry args={[0.85, 1, 0.25, 7]} />
      </mesh>
      <mesh material={mat('stone')} position={[0, 1, 0]} castShadow>
        <cylinderGeometry args={[0.28, 0.45, 1.8, 5]} />
      </mesh>
      <mesh material={active ? mat('runeCyan') : mat('runeDim')} position={[0, 1.15, 0]}>
        <torusGeometry args={[0.39, 0.05, 4, 10]} />
      </mesh>
      <mesh ref={gem} material={active ? mat('runeCyan') : mat('runeGold')} position={[0, 2.25, 0]} scale={[0.22, 0.34, 0.22]}>
        <octahedronGeometry args={[1, 0]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- Lore stone
export function LoreStone({ frame, id, x, z, rot = 0 }) {
  const y = useMemo(() => localGround(frame, x, z), [frame, x, z])
  const read = useGame((s) => !!s.lore[id])
  useInteract(
    () => ({ pos: frame.toWorld(x, y + 0.8, z), radius: 2.2, prompt: 'Read inscription', onInteract: () => useGame.getState().readLore(id) }),
    [frame, id, x, z, y]
  )
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]}>
      <CuboidCollider args={[0.65, 0.8, 0.2]} position={[0, 0.8, 0]} />
      <mesh material={mat('stoneMoss')} position={[0, 0.8, 0]} rotation={[0.06, 0, 0.03]} castShadow receiveShadow>
        <boxGeometry args={[1.3, 1.7, 0.35]} />
      </mesh>
      <mesh material={mat('moss')} position={[0.1, 1.68, 0]} scale={[0.8, 0.25, 0.3]}>
        <icosahedronGeometry args={[0.6, 0]} />
      </mesh>
      {[0.35, 0.65, 0.95, 1.25].map((h, i) => (
        <mesh key={i} material={read ? mat('runeDim') : mat('runeGold')} position={[(i % 2) * 0.1 - 0.05, h, 0.19]}>
          <boxGeometry args={[0.7 - i * 0.08, 0.06, 0.02]} />
        </mesh>
      ))}
    </group>
  )
}

// ---------------------------------------------------------------- Chest
export function Chest({ frame, id, x, y = null, z, rot = 0, show = true }) {
  const gy = useMemo(() => (y === null ? localGround(frame, x, z) : y), [frame, x, y, z])
  const opened = useGame((s) => !!s.chests[id])
  const lid = useRef()
  const glow = useRef()
  useInteract(
    () =>
      show && {
        pos: frame.toWorld(x, gy + 0.5, z),
        radius: 2,
        prompt: 'Open chest',
        enabled: () => !useGame.getState().chests[id],
        onInteract: () => {
          const st = useGame.getState()
          if (st.chests[id]) return
          st.markChest(id)
          sfx('chest', 0.8)
          const wp = frame.toWorld(x, gy + 0.9, z)
          burst(wp, { count: 40, color: '#ffe9a0', color2: '#ffffff', speed: 5, life: 1, size: 0.18, grav: -1 })
          const def = CHESTS[id]
          const got = []
          setTimeout(() => {
            for (const l of def.loot) {
              if (l.potion) {
                st.addPotion(l.potion)
                got.push(`${l.potion}× Healing Draught`)
              }
              if (l.heartbloom) st.addHeartbloom()
              if (l.fragment) st.collectFragment(l.fragment)
              if (l.xp) {
                st.addXp(l.xp)
                got.push(`${l.xp} XP`)
              }
            }
            if (got.length) st.toast(def.label, got.join(' · '), 'loot')
            st.save()
          }, 350)
        },
      },
    [frame, id, x, z, gy, show]
  )
  useFrame((_, dt) => {
    if (lid.current) lid.current.rotation.x = THREE.MathUtils.damp(lid.current.rotation.x, opened ? -1.9 : 0, 6, dt)
    if (glow.current) glow.current.visible = !opened
  })
  if (!show) return null
  return (
    <group position={[x, gy, z]} rotation={[0, rot, 0]}>
      <CuboidCollider args={[0.55, 0.4, 0.38]} position={[0, 0.4, 0]} />
      <mesh material={mat('wood')} position={[0, 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.1, 0.6, 0.75]} />
      </mesh>
      <mesh material={mat('gold')} position={[0, 0.3, 0]}>
        <boxGeometry args={[1.14, 0.12, 0.79]} />
      </mesh>
      <group ref={lid} position={[0, 0.6, -0.37]}>
        <mesh material={mat('woodDark')} position={[0, 0.15, 0.37]} castShadow>
          <cylinderGeometry args={[0.38, 0.38, 1.1, 6, 1, false, 0, Math.PI]} />
        </mesh>
        <mesh material={mat('gold')} position={[0, 0.15, 0.74]} rotation={[0, 0, Math.PI / 2]}>
          <boxGeometry args={[0.2, 0.12, 0.06]} />
        </mesh>
      </group>
      <mesh ref={glow} material={mat('runeGold')} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 0.9, 16]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- Ancient fragment
export function Fragment({ frame, id, x, y, z }) {
  const got = useGame((s) => !!s.fragments[id])
  const ref = useRef()
  const wp = useMemo(() => frame.toWorld(x, y, z), [frame, x, y, z])
  useFrame((s, dt) => {
    if (got || !ref.current) return
    const t = s.clock.elapsedTime
    ref.current.rotation.y += dt * 1.5
    ref.current.position.y = y + 0.6 + Math.sin(t * 2.2) * 0.15
    if (Math.random() < dt * 8) burst(wp.clone().addScaledVector(frame.dir, 0.6), { count: 1, color: '#9fffe0', speed: 1, life: 0.9, size: 0.1, grav: -1.5 })
    if (useGame.getState().screen === 'play' && G.player.pos.distanceTo(wp) < 1.6 && !G.player.dead) {
      useGame.getState().collectFragment(id)
      burst(wp, { count: 40, color: '#9fffe0', color2: '#fff3b0', speed: 6, life: 1, size: 0.2 })
      ring(wp.clone().addScaledVector(frame.dir, -0.4), frame.dir, { radius: 3, dur: 0.6, color: '#9fffe0' })
    }
  })
  if (got) return null
  return (
    <group ref={ref} position={[x, y + 0.6, z]}>
      <mesh material={mat('runeGold')} scale={[0.22, 0.48, 0.22]}>
        <octahedronGeometry args={[1, 0]} />
      </mesh>
      <mesh material={mat('runeCyan')} scale={[0.13, 0.3, 0.13]} position={[0.28, -0.12, 0]} rotation={[0, 0, 0.5]}>
        <octahedronGeometry args={[1, 0]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- Bramble (burnable obstacle)
const brambleGeo = (() => {
  const g = []
  return g
})()
export function Bramble({ frame, id, x, y = 0, z, w = 2.4, h = 2.2, d = 1.2, rot = 0 }) {
  const burned = useGame((s) => !!s.burned[id])
  const [burning, setBurning] = useState(false)
  const t = useRef(0)
  const group = useRef()
  const vines = useMemo(() => {
    const out = []
    let s = id.length * 7
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 9; i++)
      out.push({ p: [(r() - 0.5) * w, 0.3 + r() * h * 0.7, (r() - 0.5) * d], rot: [r() * 3, r() * 3, r() * 3], s: 0.35 + r() * 0.4 })
    return out
  }, [id, w, h, d])
  const center = useMemo(() => frame.toWorld(x, y + h / 2, z), [frame, x, y, z, h])
  useFireTarget(
    () => ({
      pos: center,
      radius: Math.max(w, d) / 2 + 0.6,
      alive: () => !useGame.getState().burned[id] && !group.current?.userData.burning,
      onFire: () => {
        if (group.current) group.current.userData.burning = true
        setBurning(true)
        sfx('ignite', 0.8)
        sfx('burn', 0.6)
      },
      meleeHint: () => {
        if (G._brambleHint && G.time - G._brambleHint < 6) return
        G._brambleHint = G.time
        const st = useGame.getState()
        st.toast('The thorns are too thick to cut', st.powers.fire ? 'Burn them with Fire (2).' : 'Perhaps a flame could clear them…', 'hint')
      },
    }),
    [center, id]
  )
  useFrame((_, dt) => {
    if (!burning || burned) return
    t.current += dt
    if (Math.random() < dt * 40) burst(center.clone().add(new THREE.Vector3((Math.random() - 0.5) * w, (Math.random() - 0.5) * h, (Math.random() - 0.5) * w).applyQuaternion(frame.q)), { count: 1, color: '#ffcf6b', color2: '#ff4a1a', speed: 2, life: 0.6, size: 0.3, grav: -4 })
    if (group.current) {
      const k = Math.max(0, 1 - t.current / 1.3)
      group.current.scale.setScalar(0.3 + 0.7 * k)
    }
    if (t.current > 1.3) {
      burst(center, { count: 30, color: '#3a2a2a', kind: 'solid', speed: 4, life: 1, size: 0.2, grav: 2 })
      useGame.getState().markBurned(id)
      useGame.getState().save()
    }
  })
  if (burned) return null
  return (
    <group position={[x, y, z]} rotation={[0, rot, 0]}>
      <CuboidCollider args={[w / 2, h / 2, d / 2]} position={[0, h / 2, 0]} />
      <group ref={group}>
        {vines.map((v, i) => (
          <mesh key={i} position={v.p} rotation={v.rot} material={burning ? mat('runeOrange') : i % 3 ? mat('corrupt') : mat('barkDark')} castShadow>
            <torusKnotGeometry args={[v.s, 0.07, 24, 4, 2, 3]} />
          </mesh>
        ))}
        {vines.slice(0, 6).map((v, i) => (
          <mesh key={'s' + i} position={[v.p[0], v.p[1] + 0.3, v.p[2]]} rotation={v.rot} material={mat('crystalPurple')} scale={0.6}>
            <coneGeometry args={[0.07, 0.4, 4]} />
          </mesh>
        ))}
      </group>
    </group>
  )
}
void brambleGeo

// ---------------------------------------------------------------- Power shrine
export function Shrine({ frame, power, x, z, cpKey }) {
  const has = useGame((s) => !!s.powers[power])
  const orb = useRef()
  const beam = useRef()
  const color = POWERS[power].color
  const orbMat = useMemo(() => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.5, toneMapped: false, flatShading: true }), [color])
  const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending }), [color])
  useInteract(
    () => ({
      pos: frame.toWorld(x, 1, z),
      radius: 2.8,
      prompt: `Touch the shrine of ${POWERS[power].name}`,
      enabled: () => !useGame.getState().powers[power],
      onInteract: () => {
        const st = useGame.getState()
        if (st.powers[power]) return
        G.frozenT = 1.4
        G.player.castT = 1.4
        const wp = frame.toWorld(x, 1.8, z)
        burst(wp, { count: 80, color, color2: '#ffffff', speed: 7, life: 1.4, size: 0.22, grav: 0 })
        ring(frame.toWorld(x, 0.15, z), frame.dir, { radius: 6, dur: 1, color })
        setTimeout(() => {
          st.unlockPower(power)
          if (cpKey) st.setCheckpoint(cpKey)
          useGame.getState().openDialog({
            title: `${POWERS[power].name} awakened`,
            text: `${POWERS[power].desc}\n\nIn combat: ${POWERS[power].combat}\nIn the world: ${POWERS[power].puzzle}\n\nPress Q or the number keys to switch powers.`,
          })
        }, 900)
      },
    }),
    [frame, power, x, z]
  )
  useFrame((s, dt) => {
    const t = s.clock.elapsedTime
    if (orb.current) {
      orb.current.rotation.y += dt
      orb.current.rotation.x += dt * 0.6
      orb.current.position.y = 1.9 + Math.sin(t * 1.6) * 0.15
      orb.current.visible = !has
    }
    if (beam.current) {
      beam.current.visible = !has
      beam.current.material.opacity = 0.12 + Math.sin(t * 3) * 0.05
    }
  })
  return (
    <group position={[x, 0, z]}>
      <CylinderCollider args={[0.25, 2.2]} position={[0, 0.25, 0]} />
      <CylinderCollider args={[0.6, 0.5]} position={[0, 1.0, 0]} />
      <mesh material={mat('stoneLight')} position={[0, 0.25, 0]} receiveShadow castShadow>
        <cylinderGeometry args={[2.2, 2.4, 0.5, 8]} />
      </mesh>
      <mesh material={has ? mat('runeDim') : orbMat} position={[0, 0.51, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.5, 1.7, 8]} />
      </mesh>
      <mesh material={mat('stone')} position={[0, 1.0, 0]} castShadow>
        <cylinderGeometry args={[0.35, 0.5, 1, 6]} />
      </mesh>
      {[0, 1, 2, 3].map((i) => {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4
        return (
          <group key={i} position={[Math.cos(a) * 1.9, 0.5, Math.sin(a) * 1.9]}>
            <mesh material={mat('stone')} position={[0, 0.8, 0]} castShadow>
              <boxGeometry args={[0.35, 1.6, 0.35]} />
            </mesh>
            <mesh material={has ? mat('runeDim') : orbMat} position={[0, 1.7, 0]} scale={0.14}>
              <octahedronGeometry args={[1, 0]} />
            </mesh>
          </group>
        )
      })}
      <mesh ref={orb} material={orbMat} position={[0, 1.9, 0]}>
        <icosahedronGeometry args={[0.38, 0]} />
      </mesh>
      <mesh ref={beam} material={beamMat} position={[0, 6, 0]}>
        <cylinderGeometry args={[0.5, 0.9, 12, 8, 1, true]} />
      </mesh>
    </group>
  )
}

// ---------------------------------------------------------------- Brazier
export function Brazier({ frame, x, z, rings, lit, onLight, label }) {
  const flame = useRef()
  const wp = useMemo(() => frame.toWorld(x, 1.5 + rings * 0.22, z), [frame, x, z, rings])
  const litRef = useRef(lit)
  litRef.current = lit
  useFireTarget(
    () => ({
      pos: wp,
      radius: 0.9,
      alive: () => !litRef.current,
      onFire: () => onLight(),
    }),
    [wp, onLight]
  )
  useFrame((s, dt) => {
    if (!flame.current) return
    flame.current.visible = lit
    if (lit) {
      const t = s.clock.elapsedTime
      flame.current.scale.set(1 + Math.sin(t * 17) * 0.08, 1 + Math.sin(t * 11 + 1) * 0.18, 1 + Math.cos(t * 13) * 0.08)
      if (Math.random() < dt * 14) burst(wp.clone().addScaledVector(frame.dir, 0.3), { count: 1, color: '#ffd27a', color2: '#ff5a1f', speed: 1, life: 0.7, size: 0.16, grav: -4 })
    }
  })
  const top = 0.25 + rings * 0.22
  return (
    <group position={[x, 0, z]}>
      <CylinderCollider args={[top / 2 + 0.6, 0.55]} position={[0, top / 2 + 0.6, 0]} />
      {Array.from({ length: rings }).map((_, i) => (
        <mesh key={i} material={i % 2 ? mat('stoneDark') : mat('stone')} position={[0, 0.11 + i * 0.22, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.85 - i * 0.08, 0.9 - i * 0.08, 0.2, 8]} />
        </mesh>
      ))}
      <mesh material={mat('stone')} position={[0, top + 0.4, 0]} castShadow>
        <cylinderGeometry args={[0.18, 0.28, 0.8, 6]} />
      </mesh>
      <mesh material={mat('iron')} position={[0, top + 0.95, 0]} castShadow>
        <cylinderGeometry args={[0.55, 0.25, 0.35, 8]} />
      </mesh>
      {Array.from({ length: rings }).map((_, i) => {
        const a = (i / rings) * Math.PI * 2
        return (
          <mesh key={'d' + i} material={lit ? mat('runeOrange') : mat('runeGold')} position={[Math.cos(a) * 0.57, top + 0.95, Math.sin(a) * 0.57]} scale={0.07}>
            <octahedronGeometry args={[1, 0]} />
          </mesh>
        )
      })}
      <group ref={flame} position={[0, top + 1.2, 0]}>
        <mesh material={mat('runeOrange')}>
          <coneGeometry args={[0.32, 0.9, 6]} />
        </mesh>
        <mesh material={mat('runeGold')} position={[0, -0.1, 0]} scale={0.6}>
          <coneGeometry args={[0.3, 0.8, 6]} />
        </mesh>
      </group>
      {label}
    </group>
  )
}

// ---------------------------------------------------------------- Telekinesis object
export function TkObject({ id, kind = 'block', position, quaternion, size = 1.2, homeLeash = 0, onReady }) {
  const body = useRef()
  const mesh = useRef()
  const glow = useRef()
  const objRef = useRef(null)
  const euler = useMemo(() => {
    const e = new THREE.Euler().setFromQuaternion(quaternion || new THREE.Quaternion())
    return [e.x, e.y, e.z]
  }, [quaternion])
  useEffect(() => {
    const o = {
      id,
      kind,
      body: body.current,
      radius: kind === 'block' ? size * 0.75 : size * 0.6,
      mass: 0,
      held: false,
      thrown: 0,
      home: position.clone(),
      homeLeash,
      consumed: false,
      consumedT: 0,
      hitSet: new Set(),
      respawn() {
        const b = body.current
        if (!b) return
        b.setEnabled(true)
        b.setTranslation(o.home, true)
        b.setLinvel({ x: 0, y: 0, z: 0 }, true)
        b.setAngvel({ x: 0, y: 0, z: 0 }, true)
        o.consumed = false
        o.held = false
        o.thrown = 0
        if (G.player.holding === o) G.player.holding = null
        if (mesh.current) mesh.current.visible = true
        burst(o.home, { count: 20, color: '#8ff0ff', speed: 3, life: 0.6, size: 0.15, grav: -1 })
      },
      shatter() {
        const b = body.current
        if (!b) return
        const t = b.translation()
        burst(new THREE.Vector3(t.x, t.y, t.z), { count: 30, color: '#8a8070', color2: '#cfc6b0', kind: 'solid', speed: 7, life: 0.9, size: 0.26, grav: 12 })
        o.consumed = true
        o.consumedT = 4
        o.held = false
        if (G.player.holding === o) G.player.holding = null
        b.setEnabled(false)
        if (mesh.current) mesh.current.visible = false
      },
    }
    objRef.current = o
    onReady && onReady(o)
    return register(G.tk, o)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useFrame(() => {
    const o = objRef.current
    if (!o || !glow.current) return
    const hl = G.aim.tkTarget === o || o.held
    glow.current.visible = hl || o.thrown > 0
  })
  const half = size / 2
  return (
    <RigidBody ref={body} type="dynamic" colliders={false} position={position.toArray()} rotation={euler} linearDamping={0.5} angularDamping={1.4} ccd canSleep={false}>
      {kind === 'block' ? <CuboidCollider args={[half, half, half]} friction={1.2} density={1.2} /> : <BallCollider args={[size * 0.55]} friction={0.9} density={1.4} />}
      <group ref={mesh}>
        {kind === 'block' ? (
          <>
            <mesh material={mat('stone')} castShadow receiveShadow>
              <boxGeometry args={[size, size, size]} />
            </mesh>
            {[1, -1].map((s) => (
              <mesh key={s} material={mat('runeCyan')} position={[0, 0, (half + 0.005) * s]}>
                <planeGeometry args={[size * 0.5, size * 0.08]} />
              </mesh>
            ))}
            {[1, -1].map((s) => (
              <mesh key={'x' + s} material={mat('runeCyan')} position={[(half + 0.005) * s, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
                <planeGeometry args={[size * 0.08, size * 0.5]} />
              </mesh>
            ))}
          </>
        ) : (
          <>
            <mesh material={mat('stoneDark')} castShadow receiveShadow>
              <dodecahedronGeometry args={[size * 0.6, 0]} />
            </mesh>
            <mesh material={mat('runeOrange')} scale={size * 0.66} rotation={[0.5, 0.3, 0]}>
              <torusGeometry args={[0.85, 0.04, 3, 12]} />
            </mesh>
          </>
        )}
        <mesh ref={glow} visible={false} scale={kind === 'block' ? size * 1.15 : size * 1.4}>
          <icosahedronGeometry args={[kind === 'block' ? 0.75 : 0.5, 1]} />
          <meshBasicMaterial color="#8ff0ff" transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
    </RigidBody>
  )
}
