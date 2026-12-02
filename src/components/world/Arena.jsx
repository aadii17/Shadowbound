import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { CuboidCollider, CylinderCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { SITES } from '../../game/layout'
import { G, register } from '../../game/world'
import { useGame } from '../../game/store'
import { createBoss } from '../../game/systems/boss'
import { playMusic, sfx } from '../../game/audio'
import { burst, ring } from '../../game/fx'
import { mat, RAMP } from '../materials'
import { corruptionUniforms } from './Planet'
import { Site, Waystone, LoreStone, TkObject, useInteract, localGround } from './props'
import { Box, Pillar, Torii } from './Sites'

const WALL_R = 12.8

function BossModel({ boss }) {
  const root = useRef()
  const torso = useRef()
  const armL = useRef()
  const armR = useRef()
  const head = useRef()
  const plates = useRef()
  const core = useRef()
  const shield = useRef()
  const barkMat = useMemo(() => new THREE.MeshToonMaterial({ color: '#4a3a38', gradientMap: RAMP, emissive: '#000000' }), [])
  const plateMat = useMemo(() => new THREE.MeshToonMaterial({ color: '#2e2430', gradientMap: RAMP, emissive: '#000000' }), [])
  const coreMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d58cff', emissive: '#9a3ad8', emissiveIntensity: 1.5, flatShading: true, toneMapped: false }), [])
  const eyeMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#ff9adf', emissive: '#ff3ac0', emissiveIntensity: 3, toneMapped: false }), [])
  const leafMat = useMemo(() => new THREE.MeshToonMaterial({ color: '#5a3f7a', gradientMap: RAMP }), [])
  const maskMat = useMemo(() => new THREE.MeshToonMaterial({ color: '#efe9dc', gradientMap: RAMP }), [])
  const redMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#c8323a' }), [])
  const shieldMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uA: { value: 1 } },
        vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
        fragmentShader:
          'uniform float uT; uniform float uA; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(vN, vV)), 2.5); float bands = 0.5+0.5*sin(vN.y*18.0 + uT*3.0); gl_FragColor = vec4(vec3(0.75,0.4,1.0)*(f*1.4 + bands*0.08), (f*0.9 + 0.05)*uA); }',
      }),
    []
  )
  const rootsGeo = useMemo(() => new THREE.ConeGeometry(0.6, 4.5, 5), [])

  useFrame((s, dt) => {
    const b = boss
    const an = b.anim
    const t = s.clock.elapsedTime
    if (!root.current) return
    root.current.visible = b.state !== 'dead' || an.death < 1
    root.current.rotation.y = b.yaw
    const rise = 0.55 + 0.45 * an.rise
    const sink = an.death * 4
    root.current.position.y = -sink - (1 - an.rise) * 1.2
    root.current.scale.setScalar(rise * (1 - an.death * 0.3))
    torso.current.rotation.x = an.kneel * 0.45 + an.roar * -0.25 + Math.sin(t * 1.3) * 0.03 + an.death * 0.5
    torso.current.position.y = 2.1 - an.kneel * 0.7
    const flash = an.flash > 0 ? 1 : 0
    barkMat.emissive.setRGB(flash * 0.8, flash * 0.6, flash * 0.5)
    // arms
    const sway = Math.sin(t * 1.6) * 0.08
    armR.current.rotation.x = -an.arm * 2.2 + an.slam * -1.6 + sway + an.kneel * 0.6
    armR.current.rotation.z = -0.35 - an.arm * 0.5
    armL.current.rotation.x = an.slam * -1.6 - sway + an.kneel * 0.6 - an.roar * 1.2
    armL.current.rotation.z = 0.35 + an.roar * 0.4
    head.current.rotation.x = -an.roar * 0.6 + an.kneel * 0.5
    // bark plates open when exposed
    plates.current.children.forEach((c, i) => {
      const a = c.userData.a
      const open = an.kneel * 0.9 + an.open * 0.35 + an.crack * 0.4
      c.position.set(Math.sin(a) * (1.35 + open), c.userData.y, Math.cos(a) * (1.35 + open))
      c.rotation.set(open * 0.6, a, 0)
    })
    const exposed = b.state === 'exposed'
    coreMat.emissive.set(exposed ? '#ffb347' : b.anim.open > 0.2 ? '#7aff9a' : '#9a3ad8')
    coreMat.emissiveIntensity = exposed ? 3 + Math.sin(t * 10) * 0.8 : 1.4
    core.current.scale.setScalar(exposed ? 1.3 + Math.sin(t * 10) * 0.08 : 1)
    // shield
    shield.current.visible = b.shield && b.state !== 'dormant' && b.state !== 'dying'
    shieldMat.uniforms.uT.value = t
    shieldMat.uniforms.uA.value = 0.6 + 0.4 * Math.sin(t * 2)
  })

  const plateDefs = useMemo(() => Array.from({ length: 7 }).map((_, i) => ({ a: (i / 7) * Math.PI * 2, y: 2.4 + (i % 2) * 0.8 })), [])
  return (
    <group ref={root}>
      {/* roots */}
      {Array.from({ length: 7 }).map((_, i) => {
        const a = (i / 7) * Math.PI * 2
        return <mesh key={i} geometry={rootsGeo} material={barkMat} position={[Math.sin(a) * 2.2, 0.35, Math.cos(a) * 2.2]} rotation={[Math.PI / 2 - 0.15, 0, -a]} castShadow />
      })}
      <group ref={torso} position={[0, 2.1, 0]}>
        <mesh material={barkMat} castShadow>
          <cylinderGeometry args={[1.15, 1.75, 4.4, 7]} />
        </mesh>
        <mesh ref={core} material={coreMat} position={[0, 0.9, 1.15]}>
          <icosahedronGeometry args={[0.6, 0]} />
        </mesh>
        <group ref={plates} position={[0, -2.1, 0]}>
          {plateDefs.map((p, i) => (
            <mesh key={i} material={plateMat} userData={p} castShadow>
              <boxGeometry args={[1.1, 1.3, 0.35]} />
            </mesh>
          ))}
        </group>
        {/* head */}
        <group ref={head} position={[0, 2.8, 0.2]}>
          <mesh material={barkMat} castShadow>
            <dodecahedronGeometry args={[1.0, 0]} />
          </mesh>
          <mesh material={maskMat} position={[0, 0.05, 0.3]} rotation={[Math.PI / 2, 0, 0]} scale={[0.95, 0.75, 1.05]} castShadow>
            <sphereGeometry args={[0.9, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6]} />
          </mesh>
          <mesh material={redMat} position={[0, 0.55, 0.95]} scale={[0.05, 0.3, 0.02]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={redMat} position={[-0.38, -0.2, 0.98]} rotation={[0, 0, 0.3]} scale={[0.04, 0.35, 0.02]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={redMat} position={[0.38, -0.2, 0.98]} rotation={[0, 0, -0.3]} scale={[0.04, 0.35, 0.02]}>
            <boxGeometry args={[1, 1, 1]} />
          </mesh>
          <mesh material={eyeMat} position={[-0.38, 0.1, 1.0]} scale={[0.16, 0.1, 0.1]}>
            <icosahedronGeometry args={[1, 0]} />
          </mesh>
          <mesh material={eyeMat} position={[0.38, 0.1, 1.0]} scale={[0.16, 0.1, 0.1]}>
            <icosahedronGeometry args={[1, 0]} />
          </mesh>
          {[-1, 1].map((sd) => (
            <group key={sd} position={[sd * 0.6, 0.7, 0]} rotation={[0, 0, -sd * 0.6]}>
              <mesh material={barkMat} position={[0, 0.8, 0]}>
                <cylinderGeometry args={[0.08, 0.16, 1.6, 5]} />
              </mesh>
              <mesh material={barkMat} position={[sd * 0.3, 1.3, 0]} rotation={[0, 0, -sd * 0.9]}>
                <cylinderGeometry args={[0.05, 0.09, 0.8, 4]} />
              </mesh>
              <mesh material={leafMat} position={[0, 1.7, 0]} scale={[0.6, 0.45, 0.6]} castShadow>
                <icosahedronGeometry args={[1, 0]} />
              </mesh>
            </group>
          ))}
          <mesh material={leafMat} position={[0, 1.0, -0.2]} scale={[1.1, 0.5, 0.9]} castShadow>
            <icosahedronGeometry args={[1, 0]} />
          </mesh>
        </group>
        {/* arms */}
        {[
          [armL, -1],
          [armR, 1],
        ].map(([ref, sd]) => (
          <group key={sd} ref={ref} position={[sd * 1.45, 1.4, 0]}>
            <mesh material={barkMat} position={[sd * 0.3, -1.1, 0]} rotation={[0, 0, sd * 0.2]} castShadow>
              <cylinderGeometry args={[0.32, 0.45, 2.4, 6]} />
            </mesh>
            <mesh material={barkMat} position={[sd * 0.55, -2.6, 0.35]} rotation={[0.5, 0, sd * 0.1]} castShadow>
              <cylinderGeometry args={[0.2, 0.32, 1.6, 6]} />
            </mesh>
            {[-0.25, 0, 0.25].map((o, k) => (
              <mesh key={k} material={plateMat} position={[sd * 0.55 + o, -3.4, 0.8]} rotation={[1.1, 0, o]}>
                <coneGeometry args={[0.1, 0.8, 4]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <mesh ref={shield} material={shieldMat} position={[0, 3, 0]}>
        <icosahedronGeometry args={[3.7, 2]} />
      </mesh>
    </group>
  )
}

function Anchor({ boss, a, frame }) {
  const bulb = useRef()
  const tendril = useRef()
  const glow = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d58cff', emissive: '#a23ae8', emissiveIntensity: 2.2, flatShading: true, toneMapped: false }), [])
  const tubeGeo = useMemo(() => {
    const c = new THREE.CatmullRomCurve3([new THREE.Vector3(a.x, 0.5, a.z), new THREE.Vector3(a.x * 0.55, 0.9, a.z * 0.55), new THREE.Vector3(a.x * 0.22, 1.6, a.z * 0.22)])
    return new THREE.TubeGeometry(c, 16, 0.14, 5, false)
  }, [a])
  useEffect(
    () =>
      register(G.fireTargets, {
        pos: frame.toWorld(a.x, 1.3, a.z),
        radius: 1.1,
        alive: () => a.alive && boss.active && boss.state !== 'intro',
        onFire: () => boss.burnAnchor(a),
      }),
    [a, boss, frame]
  )
  useFrame((s) => {
    const alive = a.alive && boss.state !== 'dead'
    if (bulb.current) {
      bulb.current.material = alive ? glow : mat('barkDark')
      const k = alive ? (0.7 + 0.3 * a.grow) * (1 + Math.sin(s.clock.elapsedTime * 3 + a.i) * 0.08) : 0.6
      bulb.current.scale.setScalar(k)
    }
    if (tendril.current) tendril.current.visible = alive
    if (alive && a.burnT <= 0 && Math.random() < 0.05 && boss.active) burst(frame.toWorld(a.x, 1.5, a.z), { count: 1, color: '#d58cff', speed: 1, life: 0.8, size: 0.12, grav: -2 })
  })
  return (
    <>
      <group position={[a.x, 0, a.z]}>
        <mesh material={mat('bark')} position={[0, 0.5, 0]} castShadow>
          <coneGeometry args={[0.9, 1.4, 6]} />
        </mesh>
        <mesh ref={bulb} material={glow} position={[0, 1.35, 0]}>
          <icosahedronGeometry args={[0.6, 0]} />
        </mesh>
        <CylinderCollider args={[0.9, 0.7]} position={[0, 0.9, 0]} />
      </group>
      <mesh ref={tendril} geometry={tubeGeo} material={glow} />
    </>
  )
}

function Telegraphs({ boss }) {
  const pool = useRef([])
  const spikes = useRef([])
  const waves = useRef([])
  const geos = useMemo(
    () => ({
      ring: new THREE.RingGeometry(0.9, 1, 40),
      fill: new THREE.CircleGeometry(1, 40),
      sector: new THREE.RingGeometry(2.2, 10.5, 32, 1, -1.15, 2.3),
      sectorEdge: new THREE.RingGeometry(10.2, 10.5, 32, 1, -1.15, 2.3),
    }),
    []
  )
  const mats = useMemo(
    () =>
      Array.from({ length: 10 }).map(() => [
        new THREE.MeshBasicMaterial({ color: '#ff5a3a', transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }),
        new THREE.MeshBasicMaterial({ color: '#ff5a3a', transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false }),
      ]),
    []
  )
  const waveMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#7a4aa0', emissive: '#c27bff', emissiveIntensity: 1.5, flatShading: true }), [])
  useFrame(() => {
    const list = boss.tele
    pool.current.forEach((g, i) => {
      if (!g) return
      const t = list[i]
      g.visible = !!t
      if (!t) return
      const k = t.t / t.dur
      const [outer, inner] = g.children
      mats[i][0].color.set(t.color)
      mats[i][1].color.set(t.color)
      mats[i][0].opacity = 0.5 + 0.5 * Math.abs(Math.sin(t.t * 14))
      g.position.set(t.x, 0.08 + i * 0.004, t.z)
      if (t.type === 'sector') {
        outer.geometry = geos.sectorEdge
        inner.geometry = geos.sector
        g.rotation.set(0, t.a - Math.PI / 2, 0)
        outer.scale.setScalar(1)
        inner.scale.setScalar(1)
        mats[i][1].opacity = 0.12 + k * 0.35
      } else {
        outer.geometry = geos.ring
        inner.geometry = geos.fill
        g.rotation.set(0, 0, 0)
        outer.scale.setScalar(t.r)
        inner.scale.setScalar(Math.max(0.01, t.r * k))
        mats[i][1].opacity = 0.35
      }
    })
    spikes.current.forEach((g, i) => {
      if (!g) return
      const sp = boss.spikes[i]
      g.visible = !!sp
      if (!sp) return
      const k = sp.t < 0.12 ? sp.t / 0.12 : sp.t > 0.8 ? Math.max(0, 1 - (sp.t - 0.8) / 0.3) : 1
      g.position.set(sp.x, 0, sp.z)
      g.scale.set(1, Math.max(0.01, k), 1)
    })
    waves.current.forEach((m, i) => {
      if (!m) return
      const w = boss.waves[i]
      m.visible = !!w
      if (w) m.scale.set(w.r, w.r, 1)
    })
  })
  return (
    <group>
      {mats.map((m, i) => (
        <group key={i} ref={(el) => (pool.current[i] = el)} visible={false}>
          <mesh geometry={geos.ring} material={m[0]} rotation={[-Math.PI / 2, 0, 0]} />
          <mesh geometry={geos.fill} material={m[1]} rotation={[-Math.PI / 2, 0, 0]} />
        </group>
      ))}
      {Array.from({ length: 8 }).map((_, i) => (
        <group key={i} ref={(el) => (spikes.current[i] = el)} visible={false}>
          {[0, 1, 2, 3, 4].map((k) => (
            <mesh key={k} material={k % 2 ? mat('barkDark') : mat('corrupt')} position={[Math.cos(k * 1.3) * 0.6 * (k > 0), 0.9, Math.sin(k * 1.3) * 0.6 * (k > 0)]} rotation={[Math.cos(k) * 0.25, 0, Math.sin(k) * 0.25]} castShadow>
              <coneGeometry args={[k === 0 ? 0.35 : 0.22, k === 0 ? 2.2 : 1.5, 5]} />
            </mesh>
          ))}
        </group>
      ))}
      {Array.from({ length: 3 }).map((_, i) => (
        <mesh key={i} ref={(el) => (waves.current[i] = el)} material={waveMat} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.2, 0]} visible={false}>
          <torusGeometry args={[1, 0.035, 4, 48]} />
        </mesh>
      ))}
    </group>
  )
}

function HeartPortal({ frame }) {
  const ref = useRef()
  useInteract(
    () => ({
      pos: frame.toWorld(0, 1, 0),
      radius: 3,
      prompt: 'Touch the Heart Shard',
      onInteract: () =>
        useGame.getState().openDialog({
          title: 'Heart Shard of Midori Ward',
          text: 'Warm light pulses through the shard, and with it a distant heat: the Ember Peaks are calling.\n\nThe way there is still sealed. The rest of the world will wake in time.\n\n(More regions are coming in a future chapter.)',
        }),
    }),
    [frame]
  )
  useFrame((s, dt) => {
    if (!ref.current) return
    ref.current.rotation.y += dt
    ref.current.position.y = 2 + Math.sin(s.clock.elapsedTime * 1.5) * 0.2
  })
  return (
    <group>
      <group ref={ref} position={[0, 2, 0]}>
        <mesh material={mat('runeGold')} scale={[0.5, 0.9, 0.5]}>
          <octahedronGeometry args={[1, 0]} />
        </mesh>
        <mesh material={mat('runeOrange')} scale={1.4} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1, 0.04, 4, 32]} />
        </mesh>
      </group>
      <CylinderCollider args={[0.3, 1.2]} position={[0, 0.3, 0]} />
      <mesh material={mat('stoneLight')} position={[0, 0.3, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[1.2, 1.5, 0.6, 8]} />
      </mesh>
    </group>
  )
}

export function Arena() {
  const s = SITES.arena
  const f = s.frame
  const boss = useMemo(() => createBoss(f), [f])
  const flags = useGame((st) => st.flags)
  const fight = useGame((st) => st.bossFight)
  const allSeals = flags.p1 && flags.p2 && flags.p3
  const sealed = !allSeals || fight
  const barrier = useRef()

  useEffect(() => {
    G.boss = boss
    corruptionUniforms.uCleanse.value = useGame.getState().flags.bossDefeated ? 1 : 0
    if (useGame.getState().flags.bossDefeated) {
      boss.state = 'dead'
      boss.anim.death = 1
    }
    boss.onDefeat = () => {
      const st = useGame.getState()
      st.setFlag('bossDefeated')
      useGame.setState({ bossFight: false, boss: null })
      st.addXp(400)
      st.toast('The Root Guardian is freed', 'Midori Ward is cleansed', 'puzzle')
      playMusic('victory')
      sfx('unlock', 0.9)
      G.player.victoryT = 0.001
      G.player.hp = G.player.maxHp
      ring(f.toWorld(0, 0.3, 0), f.dir, { radius: 30, dur: 2.5, color: '#fff3b0', width: 1.2 })
      burst(f.toWorld(0, 3, 0), { count: 120, color: '#fff3b0', color2: '#9fffe0', speed: 10, life: 2, size: 0.3, grav: -1 })
      st.save()
      setTimeout(() => {
        useGame.setState({ screen: 'victory' })
      }, 4200)
    }
    return () => {
      if (G.boss === boss) G.boss = null
    }
  }, [boss, f])

  useFrame((st, dt) => {
    if (useGame.getState().flags.bossDefeated && corruptionUniforms.uCleanse.value < 1) corruptionUniforms.uCleanse.value = Math.min(1, corruptionUniforms.uCleanse.value + dt * 0.25)
    if (barrier.current) {
      barrier.current.visible = sealed
      barrier.current.material.opacity = 0.35 + Math.sin(st.clock.elapsedTime * 3) * 0.1
    }
  })

  useInteract(
    () => ({
      pos: f.toWorld(0, 1, -WALL_R - 0.8),
      radius: 2.8,
      prompt: 'Examine the sealed door',
      enabled: () => {
        const fl = useGame.getState().flags
        return !(fl.p1 && fl.p2 && fl.p3)
      },
      onInteract: () => {
        const fl = useGame.getState().flags
        const mark = (b) => (b ? '◆ restored' : '◇ dormant')
        useGame.getState().openDialog({
          title: "The Warden's Door",
          text: `Three sockets are carved into the door.\n\nSeal of Weight (The Sunken Gate): ${mark(fl.p1)}\nSeal of Flame (Circle of Embers): ${mark(fl.p2)}\nSeal of Light (Sunlit Terrace): ${mark(fl.p3)}`,
        })
      },
    }),
    [f]
  )

  const walls = useMemo(() => {
    const out = []
    const n = 24
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      if (Math.abs(a - Math.PI) < 0.2) continue
      out.push({ a, h: 3.2 + ((i * 5) % 3) * 0.5 })
    }
    return out
  }, [])
  const stones = useMemo(
    () => [
      { id: 'heart_a', a: Math.PI * 0.18 },
      { id: 'heart_b', a: Math.PI * 0.82 },
      { id: 'heart_c', a: Math.PI * 1.5 },
    ],
    []
  )
  const barrierMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#b46bff', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), [])

  return (
    <>
      <Site site={s}>
        <mesh material={mat('stoneDark')} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <circleGeometry args={[WALL_R, 24]} />
        </mesh>
        <mesh material={mat('corrupt')} position={[0, 0.04, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[4, 4.4, 24]} />
        </mesh>
        {walls.map((w, i) => (
          <group key={i} position={[Math.sin(w.a) * WALL_R, 0, Math.cos(w.a) * WALL_R]} rotation={[0, w.a, 0]}>
            <Box p={[0, w.h / 2, 0]} s={[3.5, w.h, 0.9]} m={i % 3 ? 'stoneDark' : 'stoneMoss'} />
            {i % 2 === 0 && (
              <mesh material={mat('corrupt')} position={[0, w.h + 0.3, 0]} rotation={[0, 0, 0.4]}>
                <torusKnotGeometry args={[0.5, 0.09, 24, 4, 2, 3]} />
              </mesh>
            )}
          </group>
        ))}
        {/* the Warden's door */}
        <group position={[0, 0, -WALL_R]}>
          <Pillar p={[-2.1, 0, 0]} h={5} r={0.55} m="stoneDark" />
          <Pillar p={[2.1, 0, 0]} h={5} r={0.55} m="stoneDark" />
          <Box p={[0, 5.4, 0]} s={[5.4, 0.8, 1.2]} m="stoneDark" />
          {['p1', 'p2', 'p3'].map((k, i) => (
            <mesh key={k} material={flags[k] ? (i === 0 ? mat('runeCyan') : i === 1 ? mat('runeOrange') : mat('runeGold')) : mat('runeDim')} position={[(i - 1) * 1.3, 5.4, -0.65]} scale={0.28}>
              <octahedronGeometry args={[1, 0]} />
            </mesh>
          ))}
          <mesh ref={barrier} material={barrierMat} position={[0, 2.5, 0]}>
            <planeGeometry args={[3.7, 5]} />
          </mesh>
          {sealed && <CuboidCollider args={[1.85, 2.5, 0.4]} position={[0, 2.5, 0]} />}
        </group>
        {boss.anchors.map((a) => (
          <Anchor key={a.i} boss={boss} a={a} frame={f} />
        ))}
        {!flags.bossDefeated && <CylinderCollider args={[3.5, 2.0]} position={[0, 3.5, 0]} />}
        {!flags.bossDefeated && <BossModel boss={boss} />}
        {flags.bossDefeated && <HeartPortal frame={f} />}
        <Telegraphs boss={boss} />
        <Torii p={[0, localGround(f, 0, -16), -16]} scale={1.2} />
        <Waystone frame={f} cpKey="arena" x={3.8} z={-18.5} />
        <LoreStone frame={f} id="lore_arena" x={-3} z={-16.6} rot={0.3} />
      </Site>
      {!flags.bossDefeated &&
        stones.map((h) => <TkObject key={h.id} id={h.id} kind="boulder" size={1.35} position={f.toWorld(Math.sin(h.a) * 7, 0.9, Math.cos(h.a) * 7)} quaternion={f.q} homeLeash={22} />)}
    </>
  )
}
