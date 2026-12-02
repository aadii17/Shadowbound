import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider, BallCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { SITES, LANDMARKS, CHECKPOINTS } from '../../game/layout'
import { G, register } from '../../game/world'
import { useGame } from '../../game/store'
import { makeFrame } from '../../game/math'
import { heightAt } from '../../game/terrain'
import { dirFromLatLon } from '../../game/math'
import { sfx } from '../../game/audio'
import { burst, ring } from '../../game/fx'
import { mat, windUniforms } from '../materials'
import { Site, Waystone, LoreStone, Chest, Fragment, Bramble, Shrine, Brazier, TkObject, localGround, useInteract } from './props'

/** a box with a matching collider */
export function Box({ p, s, r = [0, 0, 0], m = 'stone', collide = true, cast = true }) {
  return (
    <group position={p} rotation={r}>
      <mesh material={mat(m)} castShadow={cast} receiveShadow>
        <boxGeometry args={s} />
      </mesh>
      {collide && <CuboidCollider args={[s[0] / 2, s[1] / 2, s[2] / 2]} />}
    </group>
  )
}

export function Pillar({ p, h = 3, r = 0.4, broken = false, m = 'stone' }) {
  return (
    <group position={p}>
      <mesh material={mat('stoneDark')} position={[0, 0.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[r * 2.6, 0.3, r * 2.6]} />
      </mesh>
      <mesh material={mat(m)} position={[0, h / 2, 0]} rotation={[broken ? 0.06 : 0, 0, broken ? 0.05 : 0]} castShadow>
        <cylinderGeometry args={[r * (broken ? 0.95 : 0.9), r, h, 8]} />
      </mesh>
      {!broken && (
        <mesh material={mat('stoneLight')} position={[0, h + 0.15, 0]} castShadow>
          <boxGeometry args={[r * 2.5, 0.3, r * 2.5]} />
        </mesh>
      )}
      {broken && (
        <mesh material={mat('moss')} position={[0, h, 0]} scale={[r * 1.6, 0.25, r * 1.6]}>
          <icosahedronGeometry args={[1, 0]} />
        </mesh>
      )}
      <CylinderCollider args={[h / 2, r]} position={[0, h / 2, 0]} />
    </group>
  )
}

function Vines({ p, len = 2, rot = 0 }) {
  return (
    <group position={p} rotation={[0, rot, 0]}>
      {Array.from({ length: 5 }).map((_, i) => (
        <mesh key={i} material={mat('moss')} position={[(i - 2) * 0.35, -((i * 37) % 5) * 0.12 - len / 2, 0]} scale={[0.12, len * (0.6 + ((i * 13) % 4) * 0.1), 0.06]}>
          <boxGeometry args={[1, 1, 1]} />
        </mesh>
      ))}
    </group>
  )
}

export function Torii({ p, rot = 0, scale = 1 }) {
  return (
    <group position={p} rotation={[0, rot, 0]} scale={scale}>
      {[-1.9, 1.9].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh material={mat('shrineRed')} position={[0, 2.25, 0]} castShadow>
            <cylinderGeometry args={[0.24, 0.3, 4.5, 14]} />
          </mesh>
          <mesh material={mat('barkDark')} position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.36, 0.36, 0.4, 14]} />
          </mesh>
          <CylinderCollider args={[2.25, 0.3]} position={[0, 2.25, 0]} />
        </group>
      ))}
      <mesh material={mat('shrineRed')} position={[0, 3.85, 0]} castShadow>
        <boxGeometry args={[4.8, 0.28, 0.3]} />
      </mesh>
      <mesh material={mat('shrineRed')} position={[0, 4.55, 0]} castShadow>
        <boxGeometry args={[5.6, 0.32, 0.45]} />
      </mesh>
      <mesh material={mat('barkDark')} position={[0, 4.8, 0]} castShadow>
        <boxGeometry args={[6.0, 0.22, 0.55]} />
      </mesh>
      <mesh material={mat('barkDark')} position={[0, 4.2, 0]}>
        <boxGeometry args={[0.5, 0.6, 0.12]} />
      </mesh>
    </group>
  )
}

// =========================================================== Old Shrine Park
export function Glade() {
  const s = SITES.glade
  const f = s.frame
  const stones = useMemo(() => {
    const out = []
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2
      if (Math.abs(Math.sin(a)) < 0.25 && Math.cos(a) > 0) continue // gap toward the path
      out.push({ x: Math.sin(a) * 7.2, z: Math.cos(a) * 7.2, h: 2 + ((i * 7) % 3) * 0.6, a })
    }
    return out
  }, [])
  return (
    <Site site={s}>
      <mesh material={mat('stoneLight')} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[4.2, 10]} />
      </mesh>
      <Shrine frame={f} power="telekinesis" x={0} z={3.5} cpKey="glade" />
      <Torii p={[0, 0, -6.5]} />
      <Waystone frame={f} cpKey="glade" x={2.4} z={-3} />
      <LoreStone frame={f} id="lore_glade" x={-3.6} z={1.2} rot={0.6} />
      {stones.map((st, i) => (
        <group key={i} position={[st.x, 0, st.z]} rotation={[0, -st.a, 0]}>
          <Box p={[0, st.h / 2, 0]} s={[1.0, st.h, 0.6]} r={[0.05, 0, 0.04]} m={i % 2 ? 'stoneMoss' : 'stone'} />
        </group>
      ))}
    </Site>
  )
}

export function GladeChest() {
  const lm = LANDMARKS.gladeChest
  const f = useMemo(() => makeFrame(lm.lat, lm.lon, 30, heightAt(dirFromLatLon(lm.lat, lm.lon))), [lm])
  return (
    <Site site={{ frame: f }}>
      <Chest frame={f} id="chest_glade" x={0} z={0} />
    </Site>
  )
}

// =========================================================== Sunken Gate (Puzzle 1: weight)
const PLATE = { x: 3.8, z: -5.2 }
export function SunkenGate() {
  const s = SITES.gate
  const f = s.frame
  const p1 = useGame((st) => st.flags.p1)
  const [closed, setClosed] = useState(!p1)
  const gate = useRef()
  const plate = useRef()
  const raise = useRef(p1 ? 1 : 0)
  const blocks = useRef([])
  const holdT = useRef(0)
  const hinted = useRef(false)
  const local = useMemo(() => new THREE.Vector3(), [])
  const blockPos = useMemo(
    () => [
      { id: 'gate_block_a', pos: f.toWorld(-4.6, 0.65, -7.2) },
      { id: 'gate_block_b', pos: f.toWorld(3.2, 0.65, 6.4) },
    ],
    [f]
  )

  useFrame((_, dt) => {
    const st = useGame.getState()
    if (st.screen !== 'play' || st.paused) return
    // what is resting on the plate?
    let byPlayer = false
    let byBlock = false
    f.toLocal(G.player.pos, local)
    if (Math.abs(local.x - PLATE.x) < 0.85 && Math.abs(local.z - PLATE.z) < 0.85 && local.y < 1.6) byPlayer = true
    for (const o of blocks.current) {
      if (!o || !o.body || o.held || o.consumed) continue
      const t = o.body.translation()
      f.toLocal(local.set(t.x, t.y, t.z), local)
      if (Math.abs(local.x - PLATE.x) < 1.0 && Math.abs(local.z - PLATE.z) < 1.0 && local.y < 1.5) byBlock = true
    }
    const pressed = byPlayer || byBlock
    if (!st.flags.p1) {
      if (byBlock) {
        holdT.current += dt
        if (holdT.current > 0.4) {
          st.setFlag('p1')
          sfx('solve', 0.8)
          sfx('gate', 0.8)
          st.toast('The Sunken Gate locks open', 'Seal of Weight restored', 'puzzle')
          st.addXp(50)
          st.save()
        }
      } else holdT.current = 0
      if (byPlayer && !hinted.current) {
        hinted.current = true
        sfx('gate', 0.5)
        st.toast('The gate stirs…', 'It sinks again when the weight is lifted. Something must hold the plate.', 'hint')
      }
    }
    const open = st.flags.p1 || pressed
    const prev = raise.current
    raise.current = open ? Math.min(1, raise.current + dt * 0.9) : Math.max(0, raise.current - dt * 4)
    if (open && prev < 0.05 && raise.current >= 0.05 && !st.flags.p1) sfx('gate', 0.35, 1.2)
    const shouldClose = !open || raise.current < 0.85
    if (shouldClose !== closed) setClosed(shouldClose)
    if (gate.current) gate.current.position.y = 1.7 + raise.current * 3.2
    if (plate.current) plate.current.position.y = pressed || st.flags.p1 ? 0.04 : 0.12
    useGame.setState({ gateOpen: open })
  })

  // courtyard wall layout: front wall z=-1.5 (gate in middle), back z=10.5, sides x=±6.2
  const H = 3.6
  return (
    <>
      <Site site={s}>
        <mesh material={mat('stoneLight')} position={[0, 0.02, 4.5]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[12, 12]} />
        </mesh>
        {/* walls */}
        <Box p={[-3.95, H / 2, -1.5]} s={[4.5, H, 0.9]} />
        <Box p={[3.95, H / 2, -1.5]} s={[4.5, H, 0.9]} />
        <Box p={[0, H + 0.45, -1.5]} s={[4, 0.9, 1.1]} m="stoneLight" />
        <Box p={[0, H / 2, 10.5]} s={[13.3, H, 0.9]} m="stoneMoss" />
        <Box p={[-6.2, H / 2, 4.5]} s={[0.9, H, 12.9]} />
        <Box p={[6.2, H / 2, 4.5]} s={[0.9, H, 12.9]} m="stoneMoss" />
        {[-6.2, 6.2].map((x) => [-1.5, 10.5].map((z) => <Pillar key={x + '_' + z} p={[x, 0, z]} h={4.4} r={0.65} />))}
        <Pillar p={[-1.9, 0, -2.1]} h={4.2} r={0.35} />
        <Pillar p={[1.9, 0, -2.1]} h={4.2} r={0.35} />
        <Vines p={[-3.5, H, -2]} len={1.6} />
        <Vines p={[4.2, H, -2]} len={1.2} />
        <Vines p={[-6.7, H, 3]} len={1.8} rot={Math.PI / 2} />
        {/* gate rune & portcullis */}
        <mesh material={p1 ? mat('runeCyan') : mat('runeGold')} position={[0, H + 0.45, -2.08]}>
          <boxGeometry args={[1.2, 0.18, 0.04]} />
        </mesh>
        <group ref={gate} position={[0, 1.7, -1.5]}>
          {[-1.2, -0.6, 0, 0.6, 1.2].map((x) => (
            <mesh key={x} material={mat('iron')} position={[x, 0, 0]} castShadow>
              <boxGeometry args={[0.14, 3.4, 0.14]} />
            </mesh>
          ))}
          {[-1.1, 0, 1.1].map((y) => (
            <mesh key={y} material={mat('iron')} position={[0, y, 0]}>
              <boxGeometry args={[3.0, 0.12, 0.12]} />
            </mesh>
          ))}
        </group>
        {closed && <CuboidCollider args={[1.6, 1.8, 0.3]} position={[0, 1.8, -1.5]} />}
        {/* pressure plate with a carved square */}
        <mesh material={mat('stoneDark')} position={[PLATE.x, 0.03, PLATE.z]} receiveShadow>
          <boxGeometry args={[1.9, 0.06, 1.9]} />
        </mesh>
        <group ref={plate} position={[PLATE.x, 0.12, PLATE.z]}>
          <mesh material={mat('stoneLight')} receiveShadow castShadow>
            <boxGeometry args={[1.5, 0.12, 1.5]} />
          </mesh>
          <mesh material={p1 ? mat('runeCyan') : mat('runeGold')} position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.45, 0.55, 4, 1, Math.PI / 4]} />
          </mesh>
        </group>
        {/* channel of runes from plate to gate (clue) */}
        {[0.2, 0.4, 0.6, 0.8].map((t) => (
          <mesh key={t} material={p1 ? mat('runeCyan') : mat('runeDim')} position={[PLATE.x * (1 - t) + 1.4 * t, 0.04, PLATE.z * (1 - t) - 2.3 * t]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.12, 6]} />
          </mesh>
        ))}
        {/* high ledge (needs a block as a step) */}
        <Box p={[-4.6, 1.35, 8.7]} s={[2.4, 2.7, 2.6]} m="stoneDark" />
        <Box p={[-4.6, 2.75, 8.7]} s={[2.6, 0.12, 2.8]} m="stoneMoss" collide={false} />
        <Chest frame={f} id="chest_ledge" x={-4.9} y={2.8} z={9.3} rot={Math.PI} />
        <Fragment frame={f} id="frag_ledge" x={-4.0} y={2.8} z={8.1} />
        <Shrine frame={f} power="fire" x={0} z={6.8} cpKey="gate" />
        <Waystone frame={f} cpKey="gate" x={3.4} z={2.4} />
        <LoreStone frame={f} id="lore_gate" x={-2.4} z={-5.6} rot={-0.3} />
        <Pillar p={[-8.5, 0, -6]} h={1.6} r={0.45} broken />
        <Pillar p={[8.8, 0, -3]} h={2.4} r={0.45} broken />
        <Pillar p={[-9.4, 0, 3]} h={1.2} r={0.45} broken />
      </Site>
      {blockPos.map((b, i) => (
        <TkObject key={b.id} id={b.id} kind="block" position={b.pos} quaternion={f.q} size={1.25} onReady={(o) => (blocks.current[i] = o)} homeLeash={40} />
      ))}
    </>
  )
}

// =========================================================== Bramble Hollow (optional cave)
export function BrambleCave() {
  const s = SITES.cave
  const f = s.frame
  const rocks = useMemo(() => {
    const out = []
    for (let k = 0; k < 9; k++) {
      const a = ((-135 + k * 33.75) * Math.PI) / 180
      out.push({ x: Math.sin(a) * 3.0, z: Math.cos(a) * 3.0, r: 1.25 + (k % 3) * 0.12 })
    }
    return out
  }, [])
  return (
    <Site site={s}>
      {rocks.map((r, i) => (
        <group key={i} position={[r.x, 1.0, r.z]}>
          <mesh material={mat(i % 2 ? 'stoneDark' : 'stoneMoss')} scale={[r.r, r.r * 1.15, r.r]} rotation={[i, i * 2, 0]} castShadow receiveShadow>
            <dodecahedronGeometry args={[1, 0]} />
          </mesh>
          <BallCollider args={[r.r]} />
        </group>
      ))}
      <group position={[0, 2.7, 0.3]}>
        <mesh material={mat('stoneMoss')} scale={[3.6, 0.9, 3.6]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 0]} />
        </mesh>
        <CuboidCollider args={[3.1, 0.45, 3.1]} />
      </group>
      <mesh material={mat('moss')} position={[0, 3.4, 0.3]} scale={[2.4, 0.4, 2.4]}>
        <icosahedronGeometry args={[1, 0]} />
      </mesh>
      <Chest frame={f} id="chest_cave" x={0} y={0} z={0.6} rot={Math.PI} />
      <Bramble frame={f} id="br_cave" x={0} z={-2.4} w={2.8} h={2.3} d={1.0} />
    </Site>
  )
}

// =========================================================== Whispering Falls
function Waterfall({ p, w = 2, h = 5 }) {
  const m = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: windUniforms.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader: `uniform float uTime; varying vec2 vUv;
          void main(){
            float s = sin(vUv.x*40.0 + sin(vUv.x*13.0)*2.0) * 0.5 + 0.5;
            float f = fract(vUv.y*3.0 + uTime*1.6 + s*0.4);
            vec3 c = mix(vec3(0.55,0.85,0.95), vec3(1.0), smoothstep(0.6,1.0,f)*0.8);
            float a = 0.75 * smoothstep(0.0,0.12,vUv.x) * smoothstep(1.0,0.88,vUv.x);
            gl_FragColor = vec4(c, a);
          }`,
      }),
    []
  )
  return (
    <mesh position={p} material={m}>
      <planeGeometry args={[w, h, 1, 1]} />
    </mesh>
  )
}

export function Falls() {
  const s = SITES.falls
  const f = s.frame
  const ref = useRef()
  const poolMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#6fd0e0', transparent: true, opacity: 0.8, roughness: 0.1, flatShading: true }), [])
  useFrame((_, dt) => {
    if (Math.random() < dt * 20) burst(f.toWorld((Math.random() - 0.5) * 1.6, 0.3, 2.6), { count: 1, color: '#e6fbff', speed: 2, life: 0.6, size: 0.18, grav: 5, upBias: 1 })
  })
  return (
    <Site site={s}>
      <group ref={ref} />
      {/* cliff core + climbable ledges */}
      <Box p={[0, 2.5, 4.6]} s={[6, 5, 3.2]} m="stoneDark" />
      <Box p={[4.1, 0.5, 2.4]} s={[1.7, 1, 1.7]} m="stoneMoss" />
      <Box p={[4.4, 1.0, 4.3]} s={[1.6, 2, 1.6]} m="stone" />
      <Box p={[4.2, 1.5, 6.3]} s={[1.6, 3, 1.6]} m="stoneMoss" />
      <Box p={[2.2, 2.0, 7.0]} s={[1.6, 4, 1.4]} m="stone" />
      {[[-2.4, 5.2, 4.2, 1.2], [1.8, 5.1, 5.6, 1.0], [-3.4, 1.5, 3.4, 1.4], [3.2, 4.6, 3.6, 0.9]].map(([x, y, z, r], i) => (
        <mesh key={i} material={mat(i % 2 ? 'stoneMoss' : 'stone')} position={[x, y, z]} scale={r} rotation={[i, i * 1.3, 0]} castShadow>
          <dodecahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
      <mesh material={mat('moss')} position={[0, 5.05, 4.6]} scale={[2.6, 0.3, 1.4]}>
        <icosahedronGeometry args={[1, 0]} />
      </mesh>
      <Waterfall p={[0, 2.6, 2.95]} w={2} h={5} />
      <mesh material={poolMat} position={[0, 0.08, 1.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[2.2, 12]} />
      </mesh>
      {Array.from({ length: 10 }).map((_, i) => {
        const a = (i / 10) * Math.PI * 2
        return (
          <mesh key={i} material={mat('stone')} position={[Math.cos(a) * 2.3, 0.12, 1.4 + Math.sin(a) * 2.3]} scale={[0.35, 0.22, 0.35]} castShadow>
            <dodecahedronGeometry args={[1, 0]} />
          </mesh>
        )
      })}
      <Fragment frame={f} id="frag_falls" x={-1} y={5.1} z={4.6} />
      <Waystone frame={f} cpKey="falls" x={-2.8} z={-3.5} />
      <LoreStone frame={f} id="lore_falls" x={2.8} z={-2} rot={-0.4} />
    </Site>
  )
}

// =========================================================== River arch + scattered ruins
export function Landmarks() {
  const arch = useMemo(() => {
    const lm = LANDMARKS.riverArch
    const d = dirFromLatLon(lm.lat, lm.lon)
    return makeFrame(lm.lat, lm.lon, 70, Math.max(heightAt(d), -0.2))
  }, [])
  const statue = useMemo(() => {
    const d = dirFromLatLon(46, 16)
    return makeFrame(46, 16, 200, heightAt(d) - 0.6)
  }, [])
  return (
    <>
      <Site site={{ frame: arch }}>
        <Pillar p={[-2.2, -0.3, 0]} h={4} r={0.5} m="stoneMoss" />
        <Pillar p={[2.2, -0.3, 0]} h={4} r={0.5} />
        <Box p={[0, 4.0, 0]} s={[5.6, 0.8, 1.2]} m="stoneLight" />
        <Vines p={[0, 3.6, 0.65]} len={1.2} />
        <Fragment frame={arch} id="frag_river" x={0} y={0.4} z={0} />
      </Site>
      <Site site={{ frame: statue }}>
        {/* a half-buried giant stone face: an old Keeper */}
        <group rotation={[0.25, 0, 0.12]}>
          <mesh material={mat('stone')} position={[0, 1.6, 0]} scale={[2.2, 2.6, 2]} castShadow receiveShadow>
            <dodecahedronGeometry args={[1, 0]} />
          </mesh>
          <mesh material={mat('stoneDark')} position={[-0.7, 2.2, 1.75]} scale={[0.5, 0.2, 0.2]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={mat('stoneDark')} position={[0.7, 2.2, 1.75]} scale={[0.5, 0.2, 0.2]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={mat('stoneLight')} position={[0, 1.6, 2.0]} scale={[0.35, 0.8, 0.4]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={mat('moss')} position={[0.3, 3.8, 0]} scale={[1.8, 0.5, 1.6]}>
            <icosahedronGeometry args={[1, 0]} />
          </mesh>
          <mesh material={mat('runeCyan')} position={[0, 3.0, 1.7]} scale={0.18}>
            <octahedronGeometry args={[1, 0]} />
          </mesh>
          <BallCollider args={[2.1]} position={[0, 1.6, 0]} />
        </group>
      </Site>
    </>
  )
}

export { CHECKPOINTS, register, ring, localGround, useInteract, useEffect }
