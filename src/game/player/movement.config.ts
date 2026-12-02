// Per-character movement tuning (brief §9: one shared framework, tuned per character).
// Speeds in m/s, accelerations as exponential response rates (1/s), times in s.

export interface FlightTuning {
  /** cruise speed / boost speed (Shift held) */
  speed: number
  boostSpeed: number
  /** horizontal response when speeding up / slowing down: lower = more inertia */
  accel: number
  decel: number
  /** vertical speeds and how softly vertical velocity settles (hover) */
  climbSpeed: number
  diveSpeed: number
  verticalDamping: number
  /** initial lift when taking off from the ground */
  takeoffLift: number
  /** aerial dash (tap Shift in flight) */
  dashSpeed: number
  dashTime: number
  dashCooldown: number
  dashCost: number
  /** energy per second: hovering / extra while boosting */
  drainHover: number
  drainBoost: number
  /** soft ceiling above the ground beneath (m) */
  ceiling: number
  /** gentle bob while hovering (m/s amplitude) */
  hoverBob: number
}

export interface MovementTuning {
  walk: number
  sprint: number
  waterMul: number
  groundAccel: number
  airAccel: number
  turnRate: number
  gravity: number
  maxFall: number
  jumpSpeed: number
  doubleJumpSpeed: number
  maxJumps: number
  coyoteTime: number
  jumpBuffer: number
  /** a Shift press shorter than this is a dodge / dash instead of sprint */
  tapTime: number
  flightEnergyMax: number
  /** flight energy regained per second while grounded, after `regenDelay` */
  flightRegen: number
  regenDelay: number
  /** minimum energy needed to take off */
  flightMinEnergy: number
  flight: FlightTuning
}

export const MOVEMENT: Record<string, MovementTuning> = {
  // the player character
  ren: {
    walk: 5.6,
    sprint: 9.2,
    waterMul: 0.6,
    groundAccel: 14,
    airAccel: 5,
    turnRate: 12,
    gravity: 26,
    maxFall: 38,
    jumpSpeed: 9.6,
    doubleJumpSpeed: 8.6,
    maxJumps: 2,
    coyoteTime: 0.1,
    jumpBuffer: 0.15,
    tapTime: 0.2,
    flightEnergyMax: 100,
    flightRegen: 28,
    regenDelay: 0.5,
    flightMinEnergy: 12,
    flight: {
      speed: 9,
      boostSpeed: 17,
      accel: 3.2,
      decel: 1.6,
      climbSpeed: 7,
      diveSpeed: 9,
      verticalDamping: 3,
      takeoffLift: 5,
      dashSpeed: 24,
      dashTime: 0.28,
      dashCooldown: 0.7,
      dashCost: 14,
      drainHover: 5,
      drainBoost: 9,
      ceiling: 55,
      hoverBob: 0.35,
    },
  },
}

export const DEFAULT_CHARACTER = 'ren'
