// Training dummy (Phase 04). Spawned with ?training in the URL, 5 m in front of
// the player. Health + posture, takes every hit reaction (launch, juggle, slam,
// knockdown), refills after a few seconds without hits. Lockable (T).
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { G, addDamageNumber } from '../../game/world'
import { useGame } from '../../game/store'
import { surfacePoint } from '../../game/terrain'
import { projectTangent, quatFromUpForward } from '../../game/math'
import { registerHittable, makeBody, updateBody } from '../../game/combat/targets'
import { registerLockTarget } from '../../game/camera/lockOn'

export const TRAINING_ENABLED = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('training')

const MAX_HP = 600
const RESET_AFTER = 4

const _up = new THREE.Vector3()
const _f = new THREE.Vector3()
const _v = new THREE.Vector3()

export default function TrainingDummy() {
  const root = useRef(null)
  const body = useRef(null)
  const bars = useRef(null)
  const hpFg = useRef(null)
  const poFg = useRef(null)
  const camera = useThree((s) => s.camera)
  const s = useMemo(
    () => ({
      started: false,
      home: new THREE.Vector3(),
      ground: new THREE.Vector3(),
      facing: new THREE.Vector3(0, 0, 1),
      hp: MAX_HP,
      sinceHit: 99,
      flash: 0,
      tumble: 0,
      body: makeBody(100),
    }),
    []
  )

  useEffect(() => {
    if (import.meta.env.DEV) window.__training = s
    const center = (out) => out.copy(s.ground).addScaledVector(_up.copy(s.ground).normalize(), 1.0 + s.body.air)
    const unHit = registerHittable({
      id: 'training-dummy',
      kind: 'dummy',
      radius: 0.6,
      body: s.body,
      center,
      alive: () => s.started,
      takeDamage: (amount, _el, contact) => {
        s.hp -= amount
        s.sinceHit = 0
        s.flash = 0.15
        addDamageNumber(_v.copy(contact).addScaledVector(_up.copy(contact).normalize(), 0.6), amount, 'normal')
        G.player.echo = Math.min(100, G.player.echo + amount * 0.55)
        if (s.hp <= 0) s.hp = MAX_HP
        return amount
      },
    })
    const unLock = registerLockTarget({ id: 'training-dummy', name: 'Training Dummy', radius: 0.6, point: (out) => center(out), alive: () => s.started })
    return () => {
      unHit()
      unLock()
    }
  }, [s])

  useFrame((_, delta) => {
    const st = useGame.getState()
    if (G.mode !== 'play' || st.screen !== 'play') return
    const p = G.player
    if (!s.started) {
      // wait until the player has actually spawned and landed
      if (G.time < 1.5 || !p.grounded) return
      s.started = true
      _up.copy(p.pos).normalize()
      _f.copy(p.facing)
      projectTangent(_f, _up).normalize()
      surfacePoint(_v.copy(p.pos).addScaledVector(_f, 5).normalize(), 0, s.home)
      s.ground.copy(s.home)
      s.facing.copy(_f).negate()
    }
    const dt = st.paused ? 0 : Math.min(delta, 1 / 30) * (G.timeScale ?? 1)
    const b = s.body
    updateBody(b, dt, s.ground)
    // knockback slides along the ground, then the dummy creeps back to its post
    s.ground.addScaledVector(b.knock, dt)
    b.knock.multiplyScalar(Math.exp(-6 * dt))
    if (b.air <= 0 && b.downT <= 0) s.ground.lerp(s.home, 1 - Math.exp(-0.8 * dt))
    _up.copy(s.ground).normalize()
    surfacePoint(_up, 0, s.ground)
    s.sinceHit += dt
    if (s.sinceHit > RESET_AFTER) s.hp = Math.min(MAX_HP, s.hp + MAX_HP * dt)
    s.flash = Math.max(0, s.flash - dt)

    // face the player
    _f.copy(p.pos).sub(s.ground)
    projectTangent(_f, _up)
    if (_f.lengthSq() > 0.01) s.facing.lerp(_f.normalize(), 1 - Math.exp(-4 * dt)).normalize()

    const r = root.current
    if (!r) return
    r.visible = true
    r.position.copy(s.ground).addScaledVector(_up, b.air)
    quatFromUpForward(_up, s.facing, r.quaternion)
    // tumble while knocked down / airborne, wobble on hits
    const down = b.downT > 0 || b.air > 0.3
    s.tumble += ((down ? 1.25 : 0) - s.tumble) * (1 - Math.exp(-8 * dt))
    if (body.current) {
      body.current.rotation.x = -s.tumble + Math.sin(s.flash * 60) * s.flash * 0.6
      body.current.children[0].material.emissiveIntensity = s.flash > 0 ? 1.2 : b.brokenT > 0 ? 0.5 + 0.5 * Math.sin(b.brokenT * 20) : 0
    }
    if (bars.current) {
      bars.current.position.copy(r.position).addScaledVector(_up, 2.6)
      bars.current.quaternion.copy(camera.quaternion)
      const k = Math.max(0, s.hp / MAX_HP)
      hpFg.current.scale.x = Math.max(0.001, k)
      hpFg.current.position.x = -(1 - k) * 0.6
      const q = b.brokenT > 0 ? 1 : Math.min(1, b.posture / b.maxPosture)
      poFg.current.scale.x = Math.max(0.001, q)
      poFg.current.position.x = -(1 - q) * 0.6
      poFg.current.material.color.set(b.brokenT > 0 ? '#ff7a3a' : '#ffd24a')
    }
  })

  return (
    <>
      <group ref={root} visible={false}>
        <group ref={body} position={[0, 0.05, 0]}>
          <mesh position={[0, 1.0, 0]} castShadow>
            <capsuleGeometry args={[0.42, 0.9, 6, 12]} />
            <meshToonMaterial color="#d9b77a" emissive="#ffffff" emissiveIntensity={0} />
          </mesh>
          <mesh position={[0, 1.95, 0]} castShadow>
            <sphereGeometry args={[0.3, 12, 10]} />
            <meshToonMaterial color="#cfa86a" />
          </mesh>
          <mesh position={[0, 1.2, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.06, 0.06, 1.5, 8]} />
            <meshToonMaterial color="#6b4a2f" />
          </mesh>
          <mesh position={[0, 1.15, 0.43]}>
            <ringGeometry args={[0.12, 0.2, 20]} />
            <meshBasicMaterial color="#d6455a" side={THREE.DoubleSide} />
          </mesh>
        </group>
        <mesh position={[0, 0.25, 0]}>
          <cylinderGeometry args={[0.09, 0.12, 0.5, 8]} />
          <meshToonMaterial color="#6b4a2f" />
        </mesh>
      </group>
      <group ref={bars} renderOrder={10}>
        <mesh renderOrder={10}>
          <planeGeometry args={[1.3, 0.26]} />
          <meshBasicMaterial color="#1a1420" transparent opacity={0.7} depthTest={false} />
        </mesh>
        <mesh ref={hpFg} position={[0, 0.05, 0.001]} renderOrder={11}>
          <planeGeometry args={[1.2, 0.08]} />
          <meshBasicMaterial color="#ff6b7d" depthTest={false} />
        </mesh>
        <mesh ref={poFg} position={[0, -0.06, 0.001]} renderOrder={11}>
          <planeGeometry args={[1.2, 0.06]} />
          <meshBasicMaterial color="#ffd24a" depthTest={false} />
        </mesh>
      </group>
    </>
  )
}
