import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { RigidBody, CapsuleCollider } from '@react-three/rapier'
import * as THREE from 'three'
import { G } from '../../game/world'
import { useGame } from '../../game/store'
import { quatFromUpForward } from '../../game/math'
import { spawnAtCheckpoint } from '../../game/flow'
import { POWERS } from '../../game/data'
import { RAMP } from '../materials'
import { setupRen, poseBone } from './renRig'

const MODEL_URL = '/models/ren.glb'
useGLTF.preload(MODEL_URL)

const D = THREE.MathUtils.damp
const _q = new THREE.Quaternion()

/** sword + artifact glow, attached to the model's hand bones */
function makeProps() {
  const blade = new THREE.MeshToonMaterial({ color: '#e8f4ff', gradientMap: RAMP, emissive: '#8f7bff', emissiveIntensity: 0 })
  const hilt = new THREE.MeshToonMaterial({ color: '#7f5cff', gradientMap: RAMP })
  const grip = new THREE.MeshToonMaterial({ color: '#0b0c12', gradientMap: RAMP })
  const artifactMat = new THREE.MeshStandardMaterial({ color: '#9ff7ff', emissive: '#4fe0ff', emissiveIntensity: 2.5, toneMapped: false, flatShading: true })
  const sword = new THREE.Group()
  // blade points forward (+Z) from the fist, like a held katana-style sword
  const inner = new THREE.Group()
  inner.rotation.x = Math.PI / 2
  sword.add(inner)
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.012, 12), hilt)
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.11, 8), grip)
  handle.position.y = -0.06
  const bladeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.62, 0.008), blade)
  bladeMesh.position.y = 0.31
  bladeMesh.castShadow = true
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.0215, 0.07, 4), blade)
  tip.position.y = 0.655
  tip.scale.z = 0.35
  inner.add(guard, handle, bladeMesh, tip)
  const artifact = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), artifactMat)
  artifact.scale.set(0.022, 0.022, 0.012)
  return { sword, artifact, blade, artifactMat }
}

let _props = null
const getProps = () => _props || (_props = makeProps())

export default function Player() {
  const body = useRef()
  const root = useRef()
  const model = useRef()
  // invisible "driver" joints: the animation code below poses these exactly as
  // the old hand-built rig did, and their rotations are retargeted onto the bones.
  const hips = useRef()
  const torso = useRef()
  const head = useRef()
  const armL = useRef()
  const armR = useRef()
  const foreR = useRef()
  const legL = useRef()
  const legR = useRef()
  const faceState = useRef({ blinkT: 2.5, blinking: 0 })
  const sway = useRef({ v: 0, x: 0 })

  const gltf = useGLTF(MODEL_URL)
  const props = getProps()
  const rig = useMemo(() => setupRen(gltf.scene, { sword: props.sword, artifact: props.artifact }), [gltf, props])

  useEffect(() => {
    const b = body.current
    if (!b) return
    G.phys.body = b
    G.phys.collider = b.collider(0)
    spawnAtCheckpoint()
    return () => {
      if (G.phys.body === b) {
        G.phys.body = null
        G.phys.collider = null
      }
    }
  }, [])

  useFrame((state, delta) => {
    const p = G.player
    const dt = Math.min(delta, 1 / 30)
    if (!G.phys.collider && body.current) G.phys.collider = body.current.collider(0)
    if (!root.current) return
    root.current.position.copy(p.smooth).addScaledVector(p.up, -0.86)
    quatFromUpForward(p.up, p.facing, _q)
    root.current.quaternion.slerp(_q, 1 - Math.exp(-20 * dt))
    const t = state.clock.elapsedTime
    const st = useGame.getState()
    const sp = p.speed
    const moving = sp > 0.6 && p.grounded
    const run = Math.min(1, sp / 9)
    const ph = p.stepPhase * 2.0

    // ---- target pose (same conventions as before) ----
    let legLx = 0, legRx = 0, armLx = 0, armRx = 0, armLz = 0.12, armRz = -0.12, foreRx = -0.25
    let torsoX = Math.sin(t * 2) * 0.02, torsoY = 0, hipsY = 0.95 + Math.sin(t * 2) * 0.012
    let modelRx = 0, modelRy = 0, scaleY = 1, headX = 0, kneeBias = 0.05
    let swordGlow = 0
    if (moving) {
      const amp = 0.55 + run * 0.45
      legLx = Math.sin(ph) * amp
      legRx = -Math.sin(ph) * amp
      armLx = -Math.sin(ph) * amp * 0.8
      armRx = Math.sin(ph) * amp * 0.6
      hipsY = 0.95 - 0.03 * run + Math.abs(Math.cos(ph)) * 0.06 * (0.5 + run)
      torsoX = 0.08 + run * 0.18
      kneeBias = 0.15 + run * 0.25
    }
    if (p.mode === 'flight') {
      // flight: legs trail with bent knees, arms swept back, lean into travel speed
      const fl = Math.min(1, sp / 17)
      const dashing = p.flightDashT > 0
      legLx = 0.25 + fl * 0.35 + Math.sin(t * 2.2) * 0.06
      legRx = 0.45 + fl * 0.3 - Math.sin(t * 2.2) * 0.06
      armLx = 0.25 + fl * 0.5
      armRx = 0.2 + fl * 0.5
      armLz = 0.55 - fl * 0.3
      armRz = -0.55 + fl * 0.3
      torsoX = 0.05 + fl * 0.35
      modelRx = (dashing ? 0.9 : fl * 0.55) - Math.max(-0.3, Math.min(0.3, p.vUp * 0.04))
      kneeBias = 0.35 + fl * 0.25
      hipsY = 0.95 + Math.sin(t * 2.2) * 0.04
      headX = -fl * 0.25
    } else if (!p.grounded) {
      const rising = p.vUp > 0
      legLx = rising ? -0.9 : -0.35
      legRx = rising ? 0.3 : 0.25
      armLx = -0.5
      armRx = -0.4
      armLz = 0.7
      armRz = -0.7
      torsoX = 0.1
      kneeBias = 0.7
    }
    if (p.landT > 0) {
      scaleY = 1 - p.landT * 0.35
      hipsY -= p.landT * 0.4
      kneeBias = 0.6
    }
    if (p.castT > 0 || p.holding) {
      armLx = -1.45
      armLz = 0.15
      torsoY = 0.25
    }
    if (p.action === 'attack') {
      const k = Math.min(1, p.actionT / (p.combo === 2 ? 0.5 : 0.36))
      const e = 1 - Math.pow(1 - k, 3)
      if (p.combo === 0) {
        armRx = -1.3
        armRz = -1.3 + e * 2.4
        torsoY = 0.7 - e * 1.3
      } else if (p.combo === 1) {
        armRx = -1.3
        armRz = 1.1 - e * 2.4
        torsoY = -0.6 + e * 1.2
      } else {
        armRx = -2.8 + e * 3.4
        armRz = -0.2
        torsoX = -0.25 + e * 0.6
        foreRx = -0.1
      }
      swordGlow = 1 - k
    }
    if (p.action === 'charge') {
      armRx = -0.6
      armRz = -1.6
      torsoY = 0.9
      foreRx = -0.6
      swordGlow = Math.min(1.5, p.chargeT / 0.55) * (0.8 + 0.2 * Math.sin(t * 30))
      hipsY -= 0.12
      kneeBias = 0.5
    }
    if (p.action === 'spin') {
      const k = p.actionT / 0.5
      modelRy = k * Math.PI * 2
      armRx = -1.5
      armRz = -1.5
      swordGlow = 1.6 * (1 - k)
    }
    if (p.action === 'dodge') {
      const k = p.actionT / 0.42
      modelRx = k * Math.PI * 2
      hipsY = 0.7
      legLx = -1.3
      legRx = -1.3
      armLx = -1.2
      armRx = -1.2
      kneeBias = 1.6
    }
    if (p.hurtT > 0) {
      torsoX = -0.35
      headX = -0.3
      armLz = 0.8
      armRz = -0.8
    }
    if (p.dead) {
      const k = Math.min(1, p.deadT / 0.8)
      modelRx = -k * 1.45
      hipsY = 0.95 - k * 0.6
      armLz = 1.2
      armRz = -1.2
    }
    if (p.victoryT > 0) {
      const k = Math.min(1, p.victoryT / 0.6)
      armRx = -2.9 * k
      armRz = -0.1
      armLz = 0.5
      headX = -0.25 * k
      swordGlow = 1.2 * k
      if (p.victoryT < 1.2) modelRy = Math.min(1, p.victoryT / 1.0) * Math.PI * 2
      hipsY += Math.max(0, Math.sin((Math.min(p.victoryT, 1.2) * Math.PI) / 1.2)) * 0.3
    }
    if (p.inWater) hipsY -= 0.05

    // ---- smooth the driver joints ----
    const L = 18
    const fast = p.action === 'attack' ? 40 : L
    legL.current.rotation.x = D(legL.current.rotation.x, legLx, L, dt)
    legR.current.rotation.x = D(legR.current.rotation.x, legRx, L, dt)
    armL.current.rotation.x = D(armL.current.rotation.x, armLx, L, dt)
    armR.current.rotation.x = D(armR.current.rotation.x, armRx, fast, dt)
    armL.current.rotation.z = D(armL.current.rotation.z, armLz, L, dt)
    armR.current.rotation.z = D(armR.current.rotation.z, armRz, fast, dt)
    foreR.current.rotation.x = D(foreR.current.rotation.x, foreRx, L, dt)
    torso.current.rotation.x = D(torso.current.rotation.x, torsoX, 12, dt)
    torso.current.rotation.y = D(torso.current.rotation.y, torsoY, p.action === 'attack' ? 30 : 12, dt)
    head.current.rotation.x = D(head.current.rotation.x, headX, 10, dt)
    hips.current.position.y = D(hips.current.position.y, hipsY, 16, dt)
    hips.current.userData.knee = D(hips.current.userData.knee || 0, kneeBias, 12, dt)
    model.current.rotation.x = p.action === 'dodge' || p.dead ? modelRx : D(model.current.rotation.x, p.mode === 'flight' ? modelRx : 0, p.flightDashT > 0 ? 20 : 8, dt)
    model.current.rotation.y = modelRy
    model.current.position.y = p.action === 'dodge' ? 0.45 : 0
    model.current.scale.y = D(model.current.scale.y, scaleY, 20, dt)

    // ---- retarget onto the skeleton ----
    // old "armL"/"legL" sat on the model's -X side, which is Ren's right (bones *_R)
    const knee = hips.current.userData.knee
    const lL = legL.current.rotation.x
    const lR = legR.current.rotation.x
    poseBone(rig, 'thigh_R', lL, 0, 0)
    poseBone(rig, 'thigh_L', lR, 0, 0)
    poseBone(rig, 'shin_R', Math.max(0, lL) * 1.1 + knee, 0, 0)
    poseBone(rig, 'shin_L', Math.max(0, lR) * 1.1 + knee, 0, 0)
    poseBone(rig, 'foot_R', -Math.max(0, lL) * 0.4 - knee * 0.3, 0, 0)
    poseBone(rig, 'foot_L', -Math.max(0, lR) * 0.4 - knee * 0.3, 0, 0)
    poseBone(rig, 'upper_arm_R', armL.current.rotation.x, 0, armL.current.rotation.z - 0.12)
    poseBone(rig, 'upper_arm_L', armR.current.rotation.x, 0, armR.current.rotation.z + 0.12)
    poseBone(rig, 'forearm_L', foreR.current.rotation.x, 0, 0)
    poseBone(rig, 'forearm_R', p.castT > 0 || p.holding ? -0.2 : -0.15, 0, 0)
    const tx = torso.current.rotation.x
    const ty = torso.current.rotation.y
    poseBone(rig, 'spine', tx * 0.5, ty * 0.5, 0)
    poseBone(rig, 'chest', tx * 0.5, ty * 0.5, 0)
    poseBone(rig, 'neck', head.current.rotation.x * 0.3, 0, 0)
    poseBone(rig, 'head', head.current.rotation.x * 0.7, 0, 0)
    // crouch / bob: lower the whole model by the hip offset, bending the knees to match
    rig.scene.position.y = hips.current.position.y - 0.95

    // fringe sway: damped spring on speed and vertical motion
    const hs = sway.current
    const targetSway = Math.min(1, sp / 9) * 0.35 + (p.grounded || p.mode === 'flight' ? 0 : -Math.sign(p.vUp) * 0.25)
    hs.v += ((targetSway - hs.x) * 60 - hs.v * 9) * dt
    hs.x += hs.v * dt
    poseBone(rig, 'bangs', -hs.x * 0.5 + Math.sin(t * 2.3) * 0.02, 0, 0)

    // blinking
    const fs = faceState.current
    fs.blinkT -= dt
    if (fs.blinkT <= 0) {
      fs.blinking = 0.13
      fs.blinkT = 2 + Math.random() * 3.5
    }
    fs.blinking = Math.max(0, fs.blinking - dt)
    const shut = p.dead || p.hurtT > 0 || fs.blinking > 0
    for (const e of rig.eyes) e.scale.y = D(e.scale.y, shut ? 0.12 : 1, 40, dt)

    // sword glow + artifact tinted by the equipped power
    props.blade.emissiveIntensity = swordGlow * 2.2
    const col = st.equipped ? POWERS[st.equipped].color : '#9ff7ff'
    props.artifactMat.emissive.set(col)
    props.artifactMat.color.set(col)
    props.artifactMat.emissiveIntensity = 1.8 + (p.castT > 0 || p.holding ? 2.5 : 0) + Math.sin(t * 3) * 0.4

    root.current.visible = !(p.iframes > 0 && p.hurtT <= 0 && p.action !== 'dodge' && Math.floor(t * 20) % 2 === 0 && !p.dead) && st.screen !== 'menu' && st.screen !== 'intro'
  })

  return (
    <>
      <RigidBody ref={body} type="kinematicPosition" colliders={false} position={[0, 70, 0]} ccd={false}>
        <CapsuleCollider args={[0.45, 0.36]} />
      </RigidBody>
      <group ref={root}>
        <group ref={model}>
          <primitive object={rig.scene} />
          {/* invisible driver joints */}
          <group ref={hips} position={[0, 0.95, 0]} visible={false}>
            <group ref={legL} />
            <group ref={legR} />
            <group ref={torso}>
              <group ref={head} />
              <group ref={armL} />
              <group ref={armR}>
                <group ref={foreR} />
              </group>
            </group>
          </group>
        </group>
      </group>
    </>
  )
}
