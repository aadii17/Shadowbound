import { Suspense, useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Physics, useRapier } from '@react-three/rapier'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { G } from '../game/world'
import { input, onCanvasMouseDown, onCanvasWheel } from '../game/input'
import { updatePlayer, updateCamera } from '../game/systems/player'
import { actions } from '../game/input/actions'
import { updateTkObjects, updateProjectiles, updatePickups } from '../game/systems/powers'
import { updateEnemies } from '../game/systems/enemies'
import { updateParticles } from '../game/fx'
import { updateHudFast, updateHudSlow } from '../game/flow'
import { windUniforms } from './materials'
import World from './World'
import PostStack from './fx/PostStack'
import PerfProbe from './fx/PerfProbe'
import { SlashTrail, HitSparks, Shockwaves } from './fx/CombatVfx'
import { tier, tierDpr } from '../game/render/quality.config'
import { vfx } from '../game/render/vfx'
import { timeFx } from '../game/combat/timeScale'
import ArenaRoot from './arena/ArenaRoot'
import { updateArena } from '../game/arena/ArenaManager'
import LockDummy, { DUMMY_ENABLED } from './debug/LockDummy'
import TrainingDummy, { TRAINING_ENABLED } from './debug/TrainingDummy'
import { HitboxDebug, Bolts } from './debug/CombatDebug'
import { PlayerArms } from './fx/ShadowArms'

function GameLoop() {
  const { world, rapier } = useRapier()
  const camera = useThree((s) => s.camera)
  const scene = useThree((s) => s.scene)
  const acc = useRef({ fast: 0, slow: 0 })

  useEffect(() => {
    G.phys.world = world
    G.phys.rapier = rapier
    G.camera = camera
    const ctl = world.createCharacterController(0.06)
    ctl.setUp({ x: 0, y: 1, z: 0 })
    ctl.setMaxSlopeClimbAngle((52 * Math.PI) / 180)
    ctl.setMinSlopeSlideAngle((58 * Math.PI) / 180)
    ctl.enableAutostep(0.38, 0.25, false)
    ctl.enableSnapToGround(0.45)
    ctl.setSlideEnabled(true)
    ctl.setApplyImpulsesToDynamicBodies(true)
    if (ctl.setCharacterMass) ctl.setCharacterMass(40)
    G.phys.controller = ctl
    return () => {
      world.removeCharacterController(ctl)
      G.phys.controller = null
    }
  }, [world, rapier, camera])

  useFrame((state, delta) => {
    actions.update()
    const st = useGame.getState()
    let dt = Math.min(delta, 1 / 30)
    windUniforms.uTime.value += dt
    const running = st.screen === 'play' && !st.paused
    G.mode = st.screen === 'menu' || st.screen === 'intro' ? 'menu' : 'play'
    // hit-stop / slow-mo (combat/timeScale.ts); legacy G.hitstop requests are forwarded
    if (G.hitstop > 0) {
      timeFx.hitstop(G.hitstop)
      G.hitstop = 0
    }
    G.timeScale = running ? timeFx.step(Math.min(delta, 0.1)) : 1
    dt *= G.timeScale
    if (running || st.screen === 'dead' || st.screen === 'victory') {
      G.time += dt
      G.frozenT = Math.max(0, G.frozenT - dt)
      updatePlayer(dt)
      if (st.arena) {
        // the globe's systems pause while a boss arena is active
        updateArena(dt)
      } else if (!st.dialog) {
        updateTkObjects(dt)
        updateEnemies(dt)
        if (G.boss) G.boss.update(dt)
        updateProjectiles(dt)
        updatePickups(dt)
      }
      updateParticles(dt)
      const a = acc.current
      a.fast += dt
      a.slow += dt
      if (a.fast > 0.066) {
        a.fast = 0
        updateHudFast()
      }
      if (a.slow > 0.25) {
        a.slow = 0
        updateHudSlow()
        useGame.setState({ playTime: st.playTime + 0.25 })
      }
    } else if (!st.paused) {
      G.time += dt
      updateParticles(dt)
    }
    // fog adapts to the camera mode (orbiting menu camera vs. close follow camera)
    if (scene.fog && !st.arena) {
      const e = G.cam.blend
      scene.fog.near = THREE.MathUtils.lerp(200, 55, e)
      scene.fog.far = THREE.MathUtils.lerp(520, 170, e)
    }
    updateCamera(st.paused ? 0 : dt, camera, delta)
    input.endFrame()
  }, -1)
  return null
}

function Effects() {
  const quality = useGame((s) => s.settings.quality)
  const toneMap = useGame((s) => s.settings.toneMap || 'agx')
  return <PostStack quality={quality} toneMap={toneMap} />
}

/** the player's slash trail takes the appearance's aura colour */
function PlayerTrail() {
  const color = useGame((s) => s.appearance?.aura?.color)
  return <SlashTrail active={playerSwinging} color={color} />
}

/** slash trail emits while the katana is mid-swing */
const playerSwinging = () => {
  const p = G.player
  return p.action === 'attack' && p.weaponSlot !== 'ranged' && p.actionT < p.attackDur * 0.8
}
export default function Game() {
  const quality = useGame((s) => s.settings.quality)
  vfx.particleScale = tier(quality).particles
  const worldKey = useGame((s) => s.worldKey)
  const paused = useGame((s) => s.paused || (s.screen !== 'play' && s.screen !== 'dead' && s.screen !== 'victory'))
  return (
    <div className="canvas-wrap" onMouseDown={onCanvasMouseDown} onWheel={onCanvasWheel} onContextMenu={(e) => e.preventDefault()}>
      <Canvas
        shadows={tier(quality).shadows ? 'percentage' : false}
        dpr={tierDpr(quality)}
        camera={{ fov: 38, near: 0.2, far: 1200, position: [190, 70, 0] }}
        gl={{ antialias: quality === 'low', powerPreference: 'high-performance', toneMapping: THREE.NoToneMapping }}
      >
        <color attach="background" args={['#8fdccf']} />
        <fog attach="fog" args={['#b2e8dc', 60, 170]} />
        <Suspense fallback={null}>
          <Physics gravity={[0, 0, 0]} timeStep="vary" paused={paused}>
            <GameLoop />
            <World key={worldKey} />
            {DUMMY_ENABLED && <LockDummy />}
            {TRAINING_ENABLED && <TrainingDummy />}
            <ArenaRoot />
            <HitboxDebug />
            <Bolts />
            <PlayerTrail />
            <PlayerArms />
            <HitSparks />
            <Shockwaves />
          </Physics>
        </Suspense>
        <Effects />
        <PerfProbe />
      </Canvas>
    </div>
  )
}
