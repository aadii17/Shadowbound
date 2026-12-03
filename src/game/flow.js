// High-level game flow: spawning, respawning, objectives, victory.
import * as THREE from 'three'
import { G, makePlayer } from './world'
import { useGame } from './store'
import { SITES, CHECKPOINTS, regionLabel } from './layout'
import { groundAt } from './terrain'
import { placePlayer } from './systems/player'
import { playMusic, hum } from './audio'
import { clearFx } from './fx'
import { input } from './input'
import { resetLockOn } from './camera/lockOn'
import { cameraFx } from './camera/cameraFx'
import { resetCombat } from './combat/CombatController'
import { combo } from './combat/targets'
import { getLoadout } from './progression/LoadoutManager'
import { abilityReadiness, abilityState, resetAbilities } from './abilities/AbilityManager'
import { ABILITIES } from './abilities/abilities.config'
import { R, northAt, projectTangent, surfDist } from './math'

export function checkpointPos(key) {
  const cp = CHECKPOINTS[key] || CHECKPOINTS.glade
  const f = SITES[cp.site].frame
  const w = f.toWorld(cp.x, 0, cp.z)
  const pos = groundAt(w, 1.2)
  const facing = f.dirToWorld(0, 0, 1)
  return { pos, facing }
}

export function spawnAtCheckpoint() {
  const st = useGame.getState()
  const { pos, facing } = checkpointPos(st.checkpoint)
  placePlayer(pos, facing)
}

export function resetPlayerState() {
  const fresh = makePlayer()
  const p = G.player
  const keep = { maxHp: p.maxHp, maxEnergy: p.maxEnergy, regen: p.regen }
  Object.assign(p, fresh, keep)
  p.hp = p.maxHp
  p.energy = p.maxEnergy
  resetLockOn()
  cameraFx.reset()
  resetCombat()
  resetAbilities()
}

export function respawn() {
  const st = useGame.getState()
  if (G.boss && G.boss.active) G.boss.reset()
  hum(false)
  resetPlayerState()
  G.projectiles.length = 0
  G.pickups.length = 0
  clearFx()
  for (const e of G.enemies) {
    if (e.arena) continue
    e.aggro = false
    e.state = 'idle'
    if (!e.dead) {
      e.hp = e.maxHp
      e.pos.copy(e.home)
    }
  }
  spawnAtCheckpoint()
  G.player.iframes = 2
  input.clear()
  useGame.setState({ screen: 'play', bossFight: false, boss: null })
  playMusic('explore')
}

export function enterPlay(fromIntro = false) {
  G.mode = 'play'
  if (fromIntro) G.cam.blend = 0
  useGame.setState({ screen: 'play' })
  playMusic('explore')
}

export function objective(st) {
  const fr = Object.keys(st.fragments).length
  if (!st.powers.telekinesis) return { text: 'Touch the glowing shrine', site: 'glade', x: 0, z: 3.5 }
  if (!st.flags.p1) return { text: 'Open the Sunken Warehouse', site: 'gate', x: 0, z: -4 }
  if (!st.powers.fire) return { text: 'Claim the power inside the warehouse', site: 'gate', x: 0, z: 7 }
  if (!st.flags.p2) return { text: 'Light the lanterns at Lantern Court', site: 'torches', x: 0, z: 0 }
  if (!st.flags.p3) return { text: 'Guide the light at Mirror Crossing', site: 'mirrors', x: 0, z: 0 }
  if (!st.flags.bossDefeated) return { text: 'Confront the Root Guardian', site: 'arena', x: 0, z: 0 }
  if (fr < 5) return { text: `Seek the hidden fragments (${fr}/5)`, site: null }
  return { text: 'Midori Ward is restored', site: null }
}

const _to = new THREE.Vector3()
const _n = new THREE.Vector3()
let lastObjKey = ''
let objTarget = null

export function updateHudSlow() {
  const st = useGame.getState()
  const p = G.player
  const ob = objective(st)
  const key = ob.text
  if (key !== lastObjKey) {
    lastObjKey = key
    objTarget = ob.site ? SITES[ob.site].frame.toWorld(ob.x, 0, ob.z) : null
  }
  let angle = 0
  let dist = 0
  if (objTarget) {
    _to.copy(objTarget).sub(p.pos)
    projectTangent(_to, p.up)
    angle = Math.atan2(_to.dot(G.cam.right), _to.dot(G.cam.viewF))
    dist = surfDist(p.up, _n.copy(objTarget).normalize())
  }
  northAt(p.up, _n)
  const north = Math.atan2(_n.dot(G.cam.right), _n.dot(G.cam.viewF))
  const area = regionLabel(p.up) || ''
  useGame.setState({ compass: { angle, dist: Math.round(dist), north, label: ob.text, has: !!objTarget }, area })
}

export function updateHudFast() {
  const p = G.player
  const st = useGame.getState()
  const cd = {}
  cd.fire = p.cooldowns.fire / 0.42
  cd.telekinesis = p.cooldowns.telekinesis / 0.6
  useGame.setState({
    hud: {
      hp: p.hp,
      maxHp: p.maxHp,
      energy: p.energy,
      maxEnergy: p.maxEnergy,
      echo: p.echo,
      cd,
      holding: !!p.holding,
      charging: p.action === 'charge' ? Math.min(1, p.chargeT / (p.chargeMax || 0.55)) : 0,
      weapon: p.weaponSlot,
      posture: p.posture,
      postureMax: p.postureMax,
      guarding: p.guarding,
      guardBroken: p.action === 'guardBreak',
      counter: p.counterT > 0,
      combo: combo.count,
      comboDmg: combo.damage,
      combatMsg: combo.msgT > 0 ? combo.lastMsg : '',
      blurred: p.blurT > 0,
      abil: st.arena
        ? getLoadout().map((id) => {
            if (!id) return { id: null }
            const r = abilityReadiness(id)
            return { id, name: ABILITIES[id].displayName, color: ABILITIES[id].color, cd: r.cd, frac: r.frac, afford: r.affordable, casting: abilityState.cast?.def.id === id }
          })
        : null,
      tkTarget: !!G.aim.tkTarget,
      flying: p.mode === 'flight',
      flight: p.flightEnergy,
      flightMax: p.flightEnergyMax,
    },
  })
  // arenas handle defeat themselves (instant retry)
  if (p.dead && p.deadT > 2 && st.screen === 'play' && !st.arena) useGame.setState({ screen: 'dead' })
}

export { R }

if (import.meta.env && import.meta.env.DEV) window.__flow = { checkpointPos, respawn }

