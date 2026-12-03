import * as THREE from 'three'
import { G } from '../world'
import { input } from '../input'
import { useGame } from '../store'
import { projectTangent, clamp, damp } from '../math'
import { echoBurst } from '../combat'
import { updateCombat, combatAllows, cancelAttackFor } from '../combat/CombatController'
import { castSlot, updateAbilities } from '../abilities/AbilityManager'
import { space } from '../space'
import { sfx, sfxVar } from '../audio'
import { burst } from '../fx'
import { updatePowers } from './powers'
import { actions } from '../input/actions'
import { updateMovement, movementTuning } from '../player/MovementController'

const _wish = new THREE.Vector3()
const _tmp = new THREE.Vector3()
const _tmp2 = new THREE.Vector3()
const _dir = new THREE.Vector3()
const _q = new THREE.Quaternion()


export function placePlayer(pos, facing) {
  const p = G.player
  p.pos.copy(pos)
  p.smooth.copy(pos)
  p.up.copy(pos).normalize()
  p.vel.set(0, 0, 0)
  p.vUp = 0
  if (facing) p.facing.copy(facing)
  projectTangent(p.facing, p.up).normalize()
  if (p.facing.lengthSq() < 0.5) p.facing.set(1, 0, 0)
  G.cam.fwd.copy(p.facing)
  G.cam.yaw = 0
  const b = G.phys.body
  if (b) {
    b.setTranslation(pos, true)
    b.setNextKinematicTranslation(pos)
  }
}

/**
 * Third-person aiming: the camera's forward direction is the aim, with a soft
 * auto-aim toward the most centred enemy / fire target in front of the player.
 */
function updateAim() {
  const p = G.player
  const a = G.aim
  const st = useGame.getState()
  const fwd = _tmp.copy(G.cam.viewF)
  projectTangent(fwd, p.up).normalize()
  let best = null
  let bestScore = 1e9
  const consider = (pos, kind, ref, maxD = 22) => {
    _tmp2.copy(pos).sub(p.pos)
    projectTangent(_tmp2, p.up)
    const d = _tmp2.length()
    if (d < 0.5 || d > maxD) return
    const ang = Math.acos(Math.max(-1, Math.min(1, _tmp2.dot(fwd) / d)))
    if (ang > 0.42) return
    const score = ang + d * 0.012
    if (score < bestScore) {
      bestScore = score
      best = { pos, kind, ref }
    }
  }
  for (const e of G.enemies) if (!e.dead && e.spawnT >= 1) consider(e.pos, 'enemy', e)
  if (st.equipped === 'fire') for (const t of G.fireTargets) if (t.alive()) consider(t.pos, 'target', t)
  if (G.boss && G.boss.active) consider(G.boss.frame.toWorld(0, 3, 0, _bossPos), 'boss', G.boss, 26)
  a.target = best
  if (best) {
    _tmp2.copy(best.pos).sub(p.pos)
    projectTangent(_tmp2, p.up)
    a.dir.copy(_tmp2).normalize()
    a.point.copy(best.pos)
  } else {
    a.dir.copy(fwd)
    a.point.copy(p.pos).addScaledVector(fwd, 10)
  }
  a.rayO.copy(G.camera ? G.camera.position : p.pos)
  a.rayD.copy(G.cam.lookDir || fwd)
  a.dist = a.point.distanceTo(p.pos)
}
const _bossPos = new THREE.Vector3()

function nearestInteract() {
  const p = G.player
  let best = null
  let bd = 1e9
  for (const it of G.interactables) {
    if (it.enabled && !it.enabled()) continue
    const d = it.pos.distanceTo(p.pos)
    if (d < (it.radius || 2.2) && d < bd) {
      bd = d
      best = it
    }
  }
  return best
}

export function updatePlayer(dt) {
  const p = G.player
  const st = useGame.getState()
  const phys = G.phys
  if (!phys.body || !phys.controller) return
  const blocked = !!st.dialog || p.dead || p.victoryT > 0 || G.frozenT > 0

  // ---- timers ----
  p.iframes = Math.max(0, p.iframes - dt)
  p.hurtT = Math.max(0, p.hurtT - dt)
  p.castT = Math.max(0, p.castT - dt)
  p.landT = Math.max(0, p.landT - dt)
  p.dodgeCd = Math.max(0, p.dodgeCd - dt)
  p.comboWindow = Math.max(0, p.comboWindow - dt)
  p.potionCd = Math.max(0, p.potionCd - dt)
  p.snaredT = Math.max(0, (p.snaredT || 0) - dt)
  p.slowT = Math.max(0, (p.slowT || 0) - dt)
  p.rootImmuneT = Math.max(0, (p.rootImmuneT || 0) - dt)
  p.blurT = Math.max(0, (p.blurT || 0) - dt)
  p.jumpBuf = Math.max(0, p.jumpBuf - dt)
  for (const k in p.cooldowns) p.cooldowns[k] = Math.max(0, p.cooldowns[k] - dt)
  if (p.dead) p.deadT += dt
  if (p.victoryT > 0) p.victoryT += dt

  // energy regen
  p.energyDelay = Math.max(0, p.energyDelay - dt)
  if (p.energyDelay <= 0 && !p.holding) p.energy = Math.min(p.maxEnergy, p.energy + (p.regen || 9) * dt)

  updateAim()

  // ---- input -> wish direction (camera relative, keyboard or left stick) ----
  const mvIn = blocked ? { x: 0, y: 0 } : actions.move()
  _wish.set(0, 0, 0).addScaledVector(G.cam.viewF, mvIn.y).addScaledVector(G.cam.right, mvIn.x)
  projectTangent(_wish, p.up)
  const wishLen = Math.min(1, _wish.length())
  if (wishLen > 0.01) _wish.normalize()

  // sprint key: hold = sprint (ground) / boost (flight); tap = dodge (ground) / aerial dash (flight)
  const tune = movementTuning()
  if (actions.held('sprint')) p.shiftT += dt
  const sprintTap = actions.released('sprint') && p.shiftT > 0 && p.shiftT < tune.tapTime
  if (!actions.held('sprint')) p.shiftT = 0
  const flying = p.mode === 'flight'
  const dodgeReq = !flying && (sprintTap || actions.pressed('dodge'))
  const sprinting = p.shiftT >= tune.tapTime && wishLen > 0.1
  if (!blocked) {
    // ---- power selection ----
    if (actions.pressed('cyclePower')) st.cyclePower()
    // 1–4: world powers on the globe, loadout abilities inside arenas (abilities/AbilityManager.ts)
    const slotKeys = ['power1', 'power2', 'power3', 'power4']
    if (space.mode === 'arena') {
      slotKeys.forEach((k, i) => actions.pressed(k) && castSlot(i, _wish, wishLen))
    } else {
      if (actions.pressed('power1')) st.equip('telekinesis')
      if (actions.pressed('power2')) st.equip('fire')
      if (actions.pressed('power3')) st.equip('frost')
      if (actions.pressed('power4')) st.equip('blink')
    }
    if (actions.pressed('potion')) st.usePotion()

    // ---- dodge ----
    if (dodgeReq && p.dodgeCd <= 0 && p.action !== 'dodge' && p.hurtT <= 0 && combatAllows('dodge')) {
      cancelAttackFor('dodge')
      p.action = 'dodge'
      p.perfectUsed = false
      p.actionT = 0
      p.dodgeDir.copy(wishLen > 0.1 ? _wish : p.facing)
      p.facing.copy(p.dodgeDir)
      p.iframes = Math.max(p.iframes, 0.38)
      p.dodgeCd = 0.55
      sfxVar('dodge', 0.6)
      burst(_tmp.copy(p.pos).addScaledVector(p.up, -0.7), { count: 8, color: '#e8dcc0', kind: 'solid', speed: 2, life: 0.5, size: 0.18, grav: 1 })
    }

    // melee / ranged attacks, guard, weapon swap: combat/CombatController.ts (updateCombat below)
    // ---- special ----
    // Echo Burst lives on the brief's ultimate key; that key raises a held object instead
    if (actions.pressed('special') && !p.holding) {
      if (p.echo >= 100) {
        p.castT = 0.6
        echoBurst()
      } else {
        st.toast('Echo not charged', 'Deal damage to fill the Echo orb.', 'locked')
      }
    }

    // ---- interact ----
    const near = nearestInteract()
    if (G.nearInteract !== near) {
      G.nearInteract = near
      useGame.setState({ prompt: near ? near.prompt : null })
    } else if (near && st.prompt !== near.prompt) useGame.setState({ prompt: near.prompt })
    if (near && actions.pressed('interact')) near.onInteract()
  } else if (G.nearInteract) {
    G.nearInteract = null
    useGame.setState({ prompt: null })
  }

  if (!blocked) updatePowers(dt)

  updateAbilities(dt)
  // ---- combat (frame-timed attacks from combat/attacks.config.ts) ----
  updateCombat(dt, blocked, _wish, wishLen)
  if (p.action === 'dodge') {
    p.actionT += dt
    if (p.actionT >= 0.42) p.action = 'none'
  }

  // ---- locomotion: ground + flight (player/MovementController.ts) ----
  // jumping out of an attack needs an open cancel window (a launcher's jump follows the enemy up)
  let jumpOk = !blocked && actions.pressed('jump')
  if (jumpOk && !combatAllows('jump')) jumpOk = false
  else if (jumpOk && (p.action === 'attack' || p.action === 'charge' || p.guarding)) cancelAttackFor('jump')
  updateMovement(
    dt,
    {
      wish: _wish,
      wishLen,
      sprintHeld: sprinting || (flying && p.shiftT >= tune.tapTime),
      tap: flying && sprintTap,
      jumpPressed: jumpOk,
      ascend: !blocked && actions.held('jump'),
      descend: !blocked && actions.held('descend') && !p.holding,
      flightToggle: !blocked && actions.pressed('flight'),
      blocked,
    },
    G.aim.dir
  )
  if (p.pendingJumpBoost) {
    if (p.vUp > 0) p.vUp = Math.max(p.vUp, p.pendingJumpBoost)
    p.pendingJumpBoost = 0
  }
}

// camera lives in game/camera/CameraRig.ts (Phase 03)
export { updateCamera } from '../camera/CameraRig'
export { damp }
