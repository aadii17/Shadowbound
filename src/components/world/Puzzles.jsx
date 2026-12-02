import { useCallback, useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { SITES } from '../../game/layout'
import { G, register } from '../../game/world'
import { useGame } from '../../game/store'
import { sfx } from '../../game/audio'
import { burst, ring } from '../../game/fx'
import { mat } from '../materials'
import { Site, Waystone, LoreStone, Chest, Bramble, Brazier, useInteract } from './props'
import { Box, Pillar } from './Sites'

// =========================================================== Lantern Court (Puzzle 2: order)
// lanterns stand on 1-4 stone rings; light them from fewest rings to most.
const BRAZIERS = [
  { x: 5, z: 0.6, rings: 3 },
  { x: 0.6, z: 5, rings: 1 },
  { x: -5, z: -0.4, rings: 4 },
  { x: -0.4, z: -5, rings: 2 },
]
const ORDER = [1, 3, 0, 2] // indices sorted by ring count

export function EmberCircle() {
  const s = SITES.torches
  const f = s.frame
  const lit = useGame((st) => st.torchLit)
  const p2 = useGame((st) => st.flags.p2)
  const lid = useRef()
  const resetting = useRef(false)

  useEffect(() => {
    if (useGame.getState().flags.p2) useGame.setState({ torchLit: [true, true, true, true] })
  }, [])

  const onLight = useCallback(
    (i) => {
      const st = useGame.getState()
      if (resetting.current || st.torchLit[i]) return
      const next = st.torchLit.slice()
      next[i] = true
      useGame.setState({ torchLit: next })
      sfx('ignite', 0.8)
      const b = BRAZIERS[i]
      burst(f.toWorld(b.x, 1.6 + b.rings * 0.22, b.z), { count: 26, color: '#ffd27a', color2: '#ff5a1f', speed: 4, life: 0.7, size: 0.2, grav: -2 })
      if (st.flags.p2) return
      const count = st.torchLit.filter(Boolean).length
      if (ORDER[count] !== i) {
        // wrong order: the flames gutter out
        resetting.current = true
        setTimeout(() => {
          sfx('wrong', 0.7)
          BRAZIERS.forEach((bb) => burst(f.toWorld(bb.x, 1.8 + bb.rings * 0.22, bb.z), { count: 14, color: '#6a6a6a', kind: 'solid', speed: 2, life: 1, size: 0.25, grav: -2 }))
          useGame.setState({ torchLit: [false, false, false, false] })
          useGame.getState().toast('The flames gutter out', 'The order matters. Count the stone rings beneath each lantern.', 'hint')
          resetting.current = false
        }, 650)
        return
      }
      if (count + 1 === 4) {
        setTimeout(() => {
          const s2 = useGame.getState()
          s2.setFlag('p2')
          sfx('solve', 0.9)
          sfx('gate', 0.6)
          ring(f.toWorld(0, 0.2, 0), f.dir, { radius: 8, dur: 1.2, color: '#ffb347', width: 0.6 })
          burst(f.toWorld(0, 1.5, 0), { count: 60, color: '#ffd27a', color2: '#ffffff', speed: 6, life: 1.2, size: 0.2, grav: -1 })
          s2.toast('The lanterns of the court blaze', 'Seal of Flame restored', 'puzzle')
          s2.addXp(60)
          s2.save()
        }, 500)
      }
    },
    [f]
  )

  const handlers = useMemo(() => BRAZIERS.map((_, i) => () => onLight(i)), [onLight])

  useFrame((_, dt) => {
    if (lid.current) lid.current.position.x = THREE.MathUtils.damp(lid.current.position.x, p2 ? 2.2 : 0, 2, dt)
  })

  return (
    <Site site={s}>
      <mesh material={mat('stoneLight')} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[7.6, 32]} />
      </mesh>
      <mesh material={mat('stoneDark')} position={[0, 0.035, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[6.9, 7.3, 32]} />
      </mesh>
      {BRAZIERS.map((b, i) => (
        <Brazier key={i} frame={f} x={b.x} z={b.z} rings={b.rings} lit={lit[i]} onLight={handlers[i]} />
      ))}
      {/* central altar */}
      <Box p={[0, 0.45, 0]} s={[2.4, 0.9, 1.6]} m="stoneDark" />
      <group ref={lid}>
        <Box p={[0, 1.0, 0]} s={[2.5, 0.2, 1.7]} m="stoneLight" collide={!p2} />
      </group>
      <mesh material={p2 ? mat('runeOrange') : mat('runeDim')} position={[0, 0.5, 0.81]}>
        <boxGeometry args={[1.6, 0.12, 0.02]} />
      </mesh>
      <Chest frame={f} id="chest_torch" x={0} y={0.9} z={0} show={p2} />
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2 + 0.3
        if (Math.abs(a - Math.PI * 1.5) < 0.4) return null
        return <Pillar key={i} p={[Math.cos(a) * 8.6, 0, Math.sin(a) * 8.6]} h={1 + (i % 3) * 0.9} r={0.42} broken={i % 2 === 0} />
      })}
      <Waystone frame={f} cpKey="torches" x={-3.6} z={-7.6} />
      <LoreStone frame={f} id="lore_torches" x={2.8} z={-7.6} rot={-0.2} />
    </Site>
  )
}

// =========================================================== Mirror Crossing (Puzzle 3: light)
const CELL = 2.5
const cx = (i) => (i - 1.5) * CELL
const EMITTER = { i: -1, j: 1 }
const RECEPTOR = { i: 4, j: -1 }
const MIRRORS = [
  { i: 2, j: 1, reach: true },
  { i: 2, j: 4, reach: true },
  { i: 4, j: 4, reach: false }, // caged: telekinesis only
]
const SOLUTION_PATH = [
  [-1, 1], [2, 1], [2, 4], [4, 4], [4, -1],
]

export function traceBeam(mirrors, emitterFree) {
  if (!emitterFree) return { pts: [], hit: false }
  const pts = [[cx(EMITTER.i), cx(EMITTER.j)]]
  let i = EMITTER.i
  let j = EMITTER.j
  let di = 1
  let dj = 0
  let hit = false
  for (let step = 0; step < 30; step++) {
    i += di
    j += dj
    const mi = MIRRORS.findIndex((m) => m.i === i && m.j === j)
    if (i === RECEPTOR.i && j === RECEPTOR.j) {
      pts.push([cx(i), cx(j)])
      hit = true
      break
    }
    if (mi >= 0) {
      pts.push([cx(i), cx(j)])
      if (mirrors[mi] === 0) [di, dj] = [dj, di] // '/'
      else [di, dj] = [-dj, -di] // '\'
      continue
    }
    if (i < -1 || i > 5 || j < -2 || j > 5) {
      pts.push([cx(i), cx(j)])
      break
    }
  }
  return { pts, hit }
}

function BeamSegments({ pts }) {
  const segs = useMemo(() => {
    const out = []
    for (let k = 0; k < pts.length - 1; k++) {
      const [x0, z0] = pts[k]
      const [x1, z1] = pts[k + 1]
      const len = Math.hypot(x1 - x0, z1 - z0)
      out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, len, rot: Math.atan2(x1 - x0, z1 - z0) })
    }
    return out
  }, [pts])
  const ref = useRef()
  useFrame((s) => {
    if (!ref.current) return
    const k = 1 + Math.sin(s.clock.elapsedTime * 8) * 0.15
    ref.current.children.forEach((c) => c.scale.set(k, 1, k))
  })
  return (
    <group ref={ref}>
      {segs.map((sg, i) => (
        <mesh key={i} material={mat('runeGold')} position={[sg.x, 1.15, sg.z]} rotation={[Math.PI / 2, 0, sg.rot]} scale={[1, 1, 1]}>
          <cylinderGeometry args={[0.07, 0.07, sg.len, 6]} />
        </mesh>
      ))}
    </group>
  )
}

function Mirror({ frame, idx, def, state }) {
  const ref = useRef()
  const toggle = useCallback(() => {
    const st = useGame.getState()
    if (st.flags.p3) return
    st.setMirror(idx, st.mirrors[idx] ? 0 : 1)
    sfx('gate', 0.25, 2.2)
    sfx('ui', 0.5)
  }, [idx])
  const wp = useMemo(() => frame.toWorld(cx(def.i), 1.2, cx(def.j)), [frame, def])
  useInteract(
    () =>
      def.reach && {
        pos: wp,
        radius: 2.1,
        prompt: 'Turn the mirror',
        enabled: () => !useGame.getState().flags.p3,
        onInteract: toggle,
      },
    [wp, toggle]
  )
  useEffect(() => register(G.tkSwitches, { pos: wp, radius: 1.0, onActivate: toggle, enabled: () => !useGame.getState().flags.p3 }), [wp, toggle])
  useFrame((_, dt) => {
    if (!ref.current) return
    const target = state === 0 ? -Math.PI / 4 : Math.PI / 4
    ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, target, 8, dt)
  })
  return (
    <group position={[cx(def.i), 0, cx(def.j)]}>
      <mesh material={mat('stoneDark')} position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.55, 0.65, 0.5, 12]} />
      </mesh>
      <CylinderCollider args={[0.5, 0.5]} position={[0, 0.5, 0]} />
      <group ref={ref} position={[0, 1.15, 0]} rotation={[0, state === 0 ? -Math.PI / 4 : Math.PI / 4, 0]}>
        <mesh material={mat('cloth')} castShadow>
          <boxGeometry args={[1.5, 1.3, 0.14]} />
        </mesh>
        <mesh material={mat('glass')} position={[0, 0, 0.08]}>
          <planeGeometry args={[1.3, 1.1]} />
        </mesh>
        <mesh material={mat('glass')} position={[0, 0, -0.08]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.3, 1.1]} />
        </mesh>
        <mesh material={mat('runeCyan')} position={[0, 0.75, 0]} scale={0.1}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
      </group>
    </group>
  )
}

export function SunTerrace() {
  const s = SITES.mirrors
  const f = s.frame
  const mirrors = useGame((st) => st.mirrors)
  const p3 = useGame((st) => st.flags.p3)
  const emitterFree = useGame((st) => !!st.burned.br_sun)
  const beam = useMemo(() => traceBeam(p3 ? [0, 0, 1] : mirrors, emitterFree || p3), [mirrors, emitterFree, p3])
  const receptor = useRef()

  useEffect(() => {
    if (p3) useGame.setState({ mirrors: [0, 0, 1] })
  }, [p3])

  useEffect(() => {
    const st = useGame.getState()
    if (beam.hit && !st.flags.p3) {
      st.setFlag('p3')
      sfx('solve', 0.9)
      sfx('unlock', 0.5)
      const wp = f.toWorld(cx(RECEPTOR.i), 1.4, cx(RECEPTOR.j))
      burst(wp, { count: 70, color: '#fff3b0', color2: '#ffffff', speed: 7, life: 1.3, size: 0.22, grav: -1 })
      ring(f.toWorld(0, 0.2, 0), f.dir, { radius: 9, dur: 1.2, color: '#ffe08a', width: 0.6 })
      st.toast('Dawn floods the crossing', 'Seal of Light restored', 'puzzle')
      st.addXp(70)
      st.save()
    }
  }, [beam.hit, f])

  useFrame((st) => {
    if (receptor.current) {
      receptor.current.rotation.y += 0.02
      const k = p3 ? 1.2 + Math.sin(st.clock.elapsedTime * 4) * 0.1 : 1
      receptor.current.scale.setScalar(k)
    }
  })

  // engraved channels along the true light path (a subtle clue)
  const grooves = useMemo(() => {
    const out = []
    for (let k = 0; k < SOLUTION_PATH.length - 1; k++) {
      const [i0, j0] = SOLUTION_PATH[k]
      const [i1, j1] = SOLUTION_PATH[k + 1]
      const x0 = cx(i0), z0 = cx(j0), x1 = cx(i1), z1 = cx(j1)
      out.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0) + 0.25, d: Math.abs(z1 - z0) + 0.25 })
    }
    return out
  }, [])

  return (
    <Site site={s}>
      <mesh material={mat('stoneLight')} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[17, 17]} />
      </mesh>
      {Array.from({ length: 7 }).map((_, a) =>
        Array.from({ length: 7 }).map((_, b) => (
          <mesh key={a + '_' + b} material={mat((a + b) % 2 ? 'stone' : 'stoneLight')} position={[cx(a - 1), 0.04, cx(b - 1)]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[CELL - 0.12, CELL - 0.12]} />
          </mesh>
        ))
      )}
      {grooves.map((g, i) => (
        <mesh key={i} material={mat('stoneDark')} position={[g.x, 0.05, g.z]} receiveShadow>
          <boxGeometry args={[g.w, 0.01, g.d]} />
        </mesh>
      ))}
      {/* sun lamp emitter, swallowed by thorns */}
      <group position={[cx(EMITTER.i), 0, cx(EMITTER.j)]}>
        <mesh material={mat('stone')} position={[0, 0.45, 0]} castShadow>
          <cylinderGeometry args={[0.5, 0.65, 0.9, 10]} />
        </mesh>
        <CylinderCollider args={[0.45, 0.6]} position={[0, 0.45, 0]} />
        <mesh material={mat('runeGold')} position={[0, 1.15, 0]} scale={[0.35, 0.5, 0.35]}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
      </group>
      <Bramble frame={f} id="br_sun" x={cx(EMITTER.i)} z={cx(EMITTER.j)} w={2.0} h={2.0} d={2.0} />
      {MIRRORS.map((m, i) => (
        <Mirror key={i} frame={f} idx={i} def={m} state={p3 ? [0, 0, 1][i] : mirrors[i]} />
      ))}
      {/* crystal cage around the unreachable mirror */}
      {Array.from({ length: 6 }).map((_, k) => {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6
        return (
          <group key={k} position={[cx(4) + Math.cos(a) * 1.35, 0, cx(4) + Math.sin(a) * 1.35]}>
            <mesh material={mat('crystalPurple')} position={[0, 1.4, 0]} scale={[0.28, 1.5, 0.28]} rotation={[0, a, 0.08]}>
              <octahedronGeometry args={[1, 0]} />
            </mesh>
            <CylinderCollider args={[1.5, 0.3]} position={[0, 1.5, 0]} />
          </group>
        )
      })}
      {/* receptor */}
      <group position={[cx(RECEPTOR.i), 0, cx(RECEPTOR.j)]}>
        <mesh material={mat('stoneDark')} position={[0, 0.4, 0]} castShadow>
          <cylinderGeometry args={[0.6, 0.75, 0.8, 12]} />
        </mesh>
        <CylinderCollider args={[0.4, 0.7]} position={[0, 0.4, 0]} />
        <mesh ref={receptor} material={p3 ? mat('runeGold') : mat('glass')} position={[0, 1.25, 0]}>
          <icosahedronGeometry args={[0.42, 0]} />
        </mesh>
      </group>
      {p3 && (
        <mesh position={[cx(RECEPTOR.i), 12, cx(RECEPTOR.j)]}>
          <cylinderGeometry args={[0.25, 0.5, 22, 8, 1, true]} />
          <meshBasicMaterial color="#ffe9a0" transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      <BeamSegments pts={beam.pts} />
      <Chest frame={f} id="chest_mirror" x={-4.6} y={0.05} z={6.6} rot={Math.PI} show={p3} />
      <Pillar p={[-8, 0, -8]} h={3.4} r={0.45} />
      <Pillar p={[8, 0, -8]} h={3.4} r={0.45} />
      <Pillar p={[-8, 0, 8]} h={2.2} r={0.45} broken />
      <Pillar p={[8.4, 0, 7.6]} h={3.4} r={0.45} />
      <Waystone frame={f} cpKey="mirrors" x={2.4} z={-9} />
      <LoreStone frame={f} id="lore_mirrors" x={-2.8} z={-9.2} rot={0.2} />
      <CuboidCollider args={[0.01, 0.01, 0.01]} position={[0, -5, 0]} />
    </Site>
  )
}
