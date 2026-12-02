import * as THREE from 'three'
import { G } from '../world'
import { input } from '../input'
import { useGame } from '../store'
import { projectTangent, clamp, damp } from '../math'
import { meleeSweep, echoBurst } from '../combat'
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

/** nearest living enemy close in front: used to snap melee swings */
function meleeLockDir(out) {
  const p = G.player
  const ref = p.vel.lengthSq() > 1 ? _tmp.copy(p.vel).normalize() : _tmp.copy(G.cam.viewF)
  projectTangent(ref, p.up).normalize()
  let best = null
  let bd = 1e9
  const test = (pos, r) => {
    _tmp2.copy(pos).sub(p.pos)
    projectTangent(_tmp2, p.up)
    const d = _tmp2.length() - r
    if (d > 3.2) return
    const dot = _tmp2.dot(ref) / Math.max(0.01, _tmp2.length())
    if (dot < 0.1 && d > 0.6) return
    if (d < bd) {
      bd = d
      best = _tmp2.clone().normalize()
    }
  }
  for (const e of G.enemies) if (!e.dead) test(e.pos, e.radius)
  if (G.boss && G.boss.active) test(G.boss.frame.toWorld(0, 0, 0, _bossPos), 2.3)
  if (best) return out.copy(best)
  return out.copy(ref)
}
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
    if (actions.pressed('power1')) st.equip('telekinesis')
    if (actions.pressed('power2')) st.equip('fire')
    if (actions.pressed('power3')) st.equip('frost')
    if (actions.pressed('power4')) st.equip('blink')
    if (actions.pressed('potion')) st.usePotion()

    // ---- dodge ----
    if (dodgeReq && p.dodgeCd <= 0 && p.action !== 'dodge' && p.hurtT <= 0) {
      p.action = 'dodge'
      p.actionT = 0
      p.dodgeDir.copy(wishLen > 0.1 ? _wish : p.facing)
      p.facing.copy(p.dodgeDir)
      p.iframes = Math.max(p.iframes, 0.38)
      p.dodgeCd = 0.55
      sfxVar('dodge', 0.6)
      burst(_tmp.copy(p.pos).addScaledVector(p.up, -0.7), { count: 8, color: '#e8dcc0', kind: 'solid', speed: 2, life: 0.5, size: 0.18, grav: 1 })
    }

    // ---- melee: click = combo, hold still = charge, drag = camera ----
    const holdingTk = !!p.holding
    const attackReq = (input.mouse.tap[0] && !holdingTk) || (actions.pressed('attack') && !holdingTk)
    if (attackReq) {
      if (p.action === 'none' || (p.action === 'attack' && p.actionT > 0.2)) {
        p.combo = p.action === 'attack' || p.comboWindow > 0 ? (p.combo + 1) % 3 : 0
        p.action = 'attack'
        p.actionT = 0
        p.attackHit = false
        meleeLockDir(p.facing)
        p.vel.addScaledVector(p.facing, p.combo === 2 ? 5 : 3)
        sfxVar(p.combo === 2 ? 'swingHeavy' : 'swing', 0.55)
      }
    }
    const charging = (!holdingTk && input.holdingStill(0, 300)) || (actions.held('attack') && p.lmbHeld > 0.3)
    if (actions.held('attack')) p.lmbHeld += dt
    else if (!input.mouse.buttons[0]) p.lmbHeld = 0
    if (charging && (p.action === 'none' || (p.action === 'attack' && p.actionT > 0.3))) {
      p.action = 'charge'
      p.chargeT = 0
    }
    const releasedCharge = input.mouse.up[0] || actions.released('attack')
    if (p.action === 'charge' && (releasedCharge || (!input.mouse.buttons[0] && !actions.held('attack')))) {
      if (p.chargeT >= 0.55) {
        p.action = 'spin'
        p.actionT = 0
        p.attackHit = false
        sfx('swingHeavy', 0.8, 0.8)
      } else p.action = 'none'
    }
    if (p.action === 'charge' && input.mouse.drag[0] >= 7) p.action = 'none'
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

  // ---- action progression ----
  if (p.action === 'attack') {
    p.actionT += dt
    const dur = p.combo === 2 ? 0.5 : 0.36
    const hitAt = p.combo === 2 ? 0.2 : 0.11
    if (!p.attackHit && p.actionT >= hitAt) {
      p.attackHit = true
      const blade = 1 + st.upgrades.blade * 0.2
      const dmg = (p.combo === 2 ? 20 : 12) * blade
      meleeSweep(p.combo === 2 ? 2.7 : 2.4, 0.3, dmg, 'melee', p.combo === 2 ? 7 : 4)
      G.slashes.push({ pos: p.pos.clone(), up: p.up.clone(), facing: p.facing.clone(), t: 0, combo: p.combo })
    }
    if (p.actionT >= dur) {
      p.action = 'none'
      p.comboWindow = 0.3
      if (p.combo === 2) p.comboWindow = 0
    }
  } else if (p.action === 'charge') {
    p.chargeT += dt
    meleeLockDir(_tmp2)
    p.facing.lerp(_tmp2, 1 - Math.exp(-10 * dt)).normalize()
    if (p.chargeT > 0.55 && Math.random() < dt * 30)
      burst(_tmp.copy(p.pos).addScaledVector(p.up, 0.2), { count: 1, color: '#bff8ff', speed: 1.5, life: 0.4, size: 0.12, grav: -2 })
  } else if (p.action === 'spin') {
    p.actionT += dt
    if (!p.attackHit && p.actionT >= 0.12) {
      p.attackHit = true
      const blade = 1 + st.upgrades.blade * 0.2
      meleeSweep(3.3, -1, 32 * blade, 'melee', 9, true)
      G.slashes.push({ pos: p.pos.clone(), up: p.up.clone(), facing: p.facing.clone(), t: 0, combo: 3 })
      burst(_tmp.copy(p.pos), { count: 24, color: '#bff8ff', speed: 7, life: 0.4, size: 0.14, upBias: 0 })
    }
    if (p.actionT >= 0.5) p.action = 'none'
  } else if (p.action === 'dodge') {
    p.actionT += dt
    if (p.actionT >= 0.42) p.action = 'none'
  }

  // ---- locomotion: ground + flight (player/MovementController.ts) ----
  updateMovement(
    dt,
    {
      wish: _wish,
      wishLen,
      sprintHeld: sprinting || (flying && p.shiftT >= tune.tapTime),
      tap: flying && sprintTap,
      jumpPressed: !blocked && actions.pressed('jump'),
      ascend: !blocked && actions.held('jump'),
      descend: !blocked && actions.held('descend') && !p.holding,
      flightToggle: !blocked && actions.pressed('flight'),
      blocked,
    },
    G.aim.dir
  )
}

const _camPos = new THREE.Vector3()
const _pivot = new THREE.Vector3()
const _desired = new THREE.Vector3()
const _look = new THREE.Vector3()
const _menuPos = new THREE.Vector3()
const _menuTarget = new THREE.Vector3()
const _up2 = new THREE.Vector3()
const _camUp = new THREE.Vector3()
const _seg = new THREE.Vector3()

/**
 * Messenger-style follow camera: close behind the shoulder, drag to look,
 * gently swings back behind the player while walking, never clips walls.
 */
export function updateCamera(dt, camera, realDt = dt) {
  const c = G.cam
  const p = G.player
  const st = useGame.getState()
  const up = _up2.copy(p.smooth).normalize()
  projectTangent(c.fwd, up).normalize()
  if (!c.curDist) c.curDist = c.dist
  const active = !st.paused && (st.screen === 'play' || st.screen === 'dead' || st.screen === 'victory') && !st.dialog
  if (active) {
    const sens = st.settings.camSpeed || 1
    c.yaw -= input.mouse.lookX * 0.0045 * sens
    c.pitch = clamp(c.pitch + input.mouse.lookY * 0.0032 * sens, -0.35, 0.95)
    if (actions.held('camLeft')) c.yaw += 1.9 * sens * dt
    if (actions.held('camRight')) c.yaw -= 1.9 * sens * dt
    const look = actions.look()
    if (look.x || look.y) {
      c.yaw -= look.x * 2.6 * sens * dt
      c.pitch = clamp(c.pitch + look.y * 1.8 * sens * dt, -0.35, 0.95)
      input.mouse.lastLook = performance.now()
    }
    if (input.mouse.wheel && !p.holding) c.dist = clamp(c.dist + input.mouse.wheel * 0.004, 2.6, 11)
    // auto-follow: swing gently behind the player while walking (not when walking toward camera)
    const idle = performance.now() - input.mouse.lastLook > 1400
    const sp = p.vel.length()
    if (idle && sp > 2 && p.action !== 'dodge') {
      const vf = _seg.copy(p.vel).normalize()
      const vfCur = _look.copy(c.fwd).applyAxisAngle(up, c.yaw)
      let ang = Math.atan2(_desired.crossVectors(vfCur, vf).dot(up), vfCur.dot(vf))
      if (Math.abs(ang) < 2.2) c.yaw += ang * Math.min(1, dt * 1.1 * (sp / 9))
    }
  }
  c.viewF.copy(c.fwd).applyAxisAngle(up, c.yaw).normalize()
  c.right.crossVectors(c.viewF, up).normalize()

  // pivot at the head, offset over the right shoulder
  _pivot.copy(p.smooth).addScaledVector(up, 0.75).addScaledVector(c.right, 0.5)
  const cp = Math.cos(c.pitch)
  const sp2 = Math.sin(c.pitch)
  // collision: pull the camera in when a wall is between it and the player
  let want = c.dist
  const phys = G.phys
  if (phys.world && phys.rapier && G.mode === 'play') {
    _seg.copy(c.viewF).multiplyScalar(-cp).addScaledVector(up, sp2).normalize()
    const ray = new phys.rapier.Ray(_pivot, _seg)
    const hit = phys.world.castRay(ray, c.dist + 0.3, true, phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS | phys.rapier.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, phys.body || undefined)
    if (hit) want = Math.max(0.8, hit.timeOfImpact - 0.3)
  }
  c.curDist = want < c.curDist ? want : c.curDist + (want - c.curDist) * Math.min(1, dt * 3)
  _desired.copy(_pivot).addScaledVector(c.viewF, -cp * c.curDist).addScaledVector(up, sp2 * c.curDist)
  _look.copy(_pivot).addScaledVector(c.viewF, 6).addScaledVector(up, -0.15)
  c.lookDir = _seg.copy(_look).sub(_desired).normalize().clone()

  if (G.mode === 'menu') c.blend = 0
  else c.blend = Math.min(1, c.blend + Math.min(realDt, 0.1) * 0.5)
  const t = c.blend
  const e = t * t * (3 - 2 * t)

  // menu orbit pose (the whole little planet)
  const ang = G.time * 0.05
  _menuPos.set(Math.cos(ang) * 200, 70, Math.sin(ang) * 200)
  _menuTarget.set(0, 10, 0)
  _camPos.copy(_menuPos).lerp(_desired, e)
  // arc the fly-in so it swoops down onto the street
  if (e > 0 && e < 1) _camPos.addScaledVector(up, Math.sin(e * Math.PI) * 25)
  camera.position.copy(_camPos)
  _camUp.set(0, 1, 0).lerp(up, e).normalize()
  camera.up.copy(_camUp)
  if (c.shake > 0 && st.settings.shake) {
    const s = c.shake * 0.25
    camera.position.x += (Math.random() - 0.5) * s
    camera.position.y += (Math.random() - 0.5) * s
    camera.position.z += (Math.random() - 0.5) * s
  }
  c.shake = Math.max(0, c.shake - dt * 2.2)
  camera.lookAt(_menuTarget.lerp(_look, e))
  const fov = THREE.MathUtils.lerp(38, 62, e)
  if (Math.abs(camera.fov - fov) > 0.01 || camera.near !== 0.2) {
    camera.fov = fov
    camera.near = 0.2
    camera.far = 1200
    camera.updateProjectionMatrix()
  }
  return { up, e }
}
export { damp }
