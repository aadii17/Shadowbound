import { cameraFx } from './camera/cameraFx'
// Mutable, non-reactive game world shared by systems and render components.
import * as THREE from 'three'

export function makePlayer() {
  return {
    pos: new THREE.Vector3(),
    smooth: new THREE.Vector3(),
    up: new THREE.Vector3(0, 1, 0),
    vel: new THREE.Vector3(), // tangent velocity
    facing: new THREE.Vector3(0, 0, 1),
    vUp: 0,
    grounded: false,
    airT: 0,
    jumpBuf: 0,
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    energyDelay: 0,
    echo: 0,
    iframes: 0,
    dead: false,
    deadT: 0,
    victoryT: 0,
    inWater: false,
    // action state
    action: 'none', // none | attack | charge | spin | dodge | cast | hurt
    actionT: 0,
    combo: 0,
    comboWindow: 0,
    attackHit: false,
    lmbHeld: 0,
    chargeT: 0,
    dodgeDir: new THREE.Vector3(),
    dodgeCd: 0,
    castT: 0,
    hurtT: 0,
    landT: 0,
    shiftT: 0,
    stepPhase: 0,
    stepAcc: 0,
    speed: 0,
    holding: null,
    cooldowns: { telekinesis: 0, fire: 0, frost: 0, blink: 0, special: 0 },
    burnT: 0,
    potionCd: 0,
    // locomotion (player/MovementController.ts, FlightController.ts)
    character: 'ren',
    mode: 'ground', // ground | flight
    jumpsUsed: 0,
    flightEnergy: 100,
    flightEnergyMax: 100,
    flightRegenDelay: 0,
    flightT: 0,
    flightDashT: 0,
    flightDashCd: 0,
    flightDashDir: new THREE.Vector3(0, 0, 1),
    flightDashUp: 0,
    groundedFlightT: 0,
    snapOn: undefined,
    // combat (combat/CombatController.ts)
    weaponSlot: 'melee', // melee | ranged
    attackId: '',
    attackPose: '',
    attackDur: 0.4,
    attackActive: 0.1,
    attackMove: undefined,
    gravityScale: 1,
    airAttacks: 0,
    guarding: false,
    guardT: 9,
    posture: 0,
    postureMax: 100,
    postureCd: 0,
    counterT: 0,
    parryT: 0,
    swapT: 0,
    chargeMax: 0.55,
    perfectUsed: false,
    pendingJumpBoost: 0,
  }
}

export const G = {
  mode: 'menu', // menu | play
  time: 0,
  frozenT: 0,
  player: makePlayer(),
  cam: {
    fwd: new THREE.Vector3(0, 0, 1),
    yaw: 0,
    dist: 5.2,
    pitch: 0.2,
    blend: 0,
    right: new THREE.Vector3(1, 0, 0),
    viewF: new THREE.Vector3(0, 0, 1),
  },
  aim: {
    point: new THREE.Vector3(),
    dir: new THREE.Vector3(0, 0, 1),
    rayO: new THREE.Vector3(),
    rayD: new THREE.Vector3(),
    valid: false,
    tkTarget: null,
  },
  enemies: [],
  projectiles: [],
  tk: [],
  tkSwitches: [],
  interactables: [],
  fireTargets: [],
  pickups: [],
  boss: null,
  phys: { world: null, rapier: null, body: null, collider: null, controller: null },
  camera: null,
  dmgEvents: [],
  slashes: [],
  hitstop: 0,
  nearInteract: null,
  respawnSite: 'glade',
  pendingSpawn: true,
  nextId: 1,
}

if (import.meta.env && import.meta.env.DEV) window.__G = G

export const uid = () => G.nextId++

export function addDamageNumber(pos, amount, kind = 'normal') {
  G.dmgEvents.push({ pos: pos.clone(), amount, kind, t: 0, id: uid() })
  if (G.dmgEvents.length > 40) G.dmgEvents.shift()
}

/** legacy helper; see camera/cameraFx.ts for shake + FOV punch */
export function shake(amount) {
  cameraFx.shake(amount * 0.8)
}

export function register(list, item) {
  list.push(item)
  return () => {
    const i = list.indexOf(item)
    if (i >= 0) list.splice(i, 1)
  }
}
