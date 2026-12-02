// Camera / lock-on test target (Phase 03). Mounted only with ?dummy in the URL.
// It drifts in a small circle and teleports every few seconds through a cycle
// of awkward spots: far away, straight overhead, behind the camera, high and
// to the side, and below the player while flying.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { G } from '../../game/world'
import { useGame } from '../../game/store'
import { surfacePoint } from '../../game/terrain'
import { projectTangent, quatFromUpForward } from '../../game/math'
import { registerLockTarget } from '../../game/camera/lockOn'

export const DUMMY_ENABLED = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('dummy')

const TELEPORT_EVERY = 4
// [sideways metres, forward metres, height above ground]; 'overhead' is relative to the player
/** @type {Array<[number, number, number] | 'overhead'>} */
const SPOTS = [
  [0, 10, 1.5],
  [-6, 30, 2],
  'overhead',
  [0, -9, 1.5],
  [14, 6, 22],
  [5, 4, 0.5],
]

const _up = new THREE.Vector3()
const _f = new THREE.Vector3()
const _r = new THREE.Vector3()
const _d = new THREE.Vector3()

export default function LockDummy() {
  const group = useRef(null)
  const s = useMemo(
    () => ({ pos: new THREE.Vector3(), base: new THREE.Vector3(), t: 0, spot: -1, phase: 0, teleports: 0, started: false }),
    []
  )
  useEffect(() => {
    if (import.meta.env.DEV) window.__dummy = s
    return registerLockTarget({
      id: 'dummy',
      name: 'Test Dummy',
      radius: 0.8,
      point: (out) => out.copy(s.pos),
      alive: () => s.started,
    })
  }, [s])

  const teleport = () => {
    const p = G.player
    s.spot = (s.spot + 1) % SPOTS.length
    const spot = SPOTS[s.spot]
    _up.copy(p.pos).normalize()
    if (spot === 'overhead') {
      s.base.copy(p.pos).addScaledVector(_up, 16)
    } else {
      // relative to the camera's horizontal frame so "behind" really is behind the camera
      _f.copy(G.cam.viewF)
      projectTangent(_f, _up).normalize()
      _r.crossVectors(_f, _up).normalize()
      _d.copy(p.pos).addScaledVector(_r, spot[0]).addScaledVector(_f, spot[1]).normalize()
      surfacePoint(_d, spot[2] + 0.9, s.base)
    }
    s.pos.copy(s.base)
    s.teleports++
  }

  useFrame((_, delta) => {
    const st = useGame.getState()
    if (G.mode !== 'play' || st.paused || st.screen !== 'play') return
    const dt = Math.min(delta, 1 / 30)
    if (!s.started) {
      s.started = true
      teleport()
    }
    s.t += dt
    if (s.t >= TELEPORT_EVERY) {
      s.t -= TELEPORT_EVERY
      teleport()
    }
    // drift in a 3 m circle around the current spot
    s.phase += dt * 0.9
    _up.copy(s.base).normalize()
    _f.set(0, 0, 1)
    projectTangent(_f, _up)
    if (_f.lengthSq() < 1e-4) _f.set(1, 0, 0)
    _f.normalize()
    _r.crossVectors(_f, _up)
    s.pos.copy(s.base).addScaledVector(_f, Math.cos(s.phase) * 3).addScaledVector(_r, Math.sin(s.phase) * 3)
    const g = group.current
    if (g) {
      g.visible = true
      g.position.copy(s.pos)
      quatFromUpForward(_up, _f, g.quaternion)
    }
  })

  return (
    <group ref={group} visible={false}>
      <mesh castShadow>
        <capsuleGeometry args={[0.45, 0.9, 6, 12]} />
        <meshToonMaterial color="#ff5fa2" />
      </mesh>
      <mesh position={[0, 0.35, 0.38]}>
        <boxGeometry args={[0.5, 0.12, 0.1]} />
        <meshBasicMaterial color="#20141c" />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.95, 0]}>
        <ringGeometry args={[0.7, 0.85, 32]} />
        <meshBasicMaterial color="#ffd1e6" side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}
