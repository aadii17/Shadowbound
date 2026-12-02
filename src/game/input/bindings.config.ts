// Rebindable action map (brief §9). Keys are KeyboardEvent.code values, plus the
// pseudo-codes MouseMiddleTap / MouseMiddle (see actions.ts).
// Players' overrides live in settings.bindings and are merged over these.
//
// Contexts: 'world' is the open-world map (preserves the existing controls),
// 'combat' is the brief's arena map, switched on by the ArenaManager (Phase 06).

export type Action =
  | 'moveForward' | 'moveBack' | 'moveLeft' | 'moveRight'
  | 'jump' | 'sprint' | 'dodge' | 'descend' | 'flight'
  | 'interact' | 'cyclePower' | 'power1' | 'power2' | 'power3' | 'power4'
  | 'potion' | 'special' | 'attack' | 'usePower'
  | 'holdRaise' | 'holdLower' | 'camLeft' | 'camRight'
  | 'lockOn' | 'targetPrev' | 'targetNext' | 'debugHitboxes' | 'heavy' | 'ranged' | 'guard' | 'swapWeapon' | 'ultimate'

export type Context = 'world' | 'combat'
export type BindingMap = Partial<Record<Action, string[]>>

export const DEFAULT_BINDINGS: Record<Context, BindingMap> = {
  world: {
    moveForward: ['KeyW', 'ArrowUp'],
    moveBack: ['KeyS', 'ArrowDown'],
    moveLeft: ['KeyA'],
    moveRight: ['KeyD'],
    jump: ['Space'], // jump / double jump; ascend while flying
    sprint: ['ShiftLeft', 'ShiftRight'], // hold: sprint (ground) or boost (flight); tap: dodge (ground) or aerial dash (flight)
    dodge: ['KeyC'],
    // The brief suggests Ctrl, but Ctrl+W (descend + forward) closes the browser tab
    // and cannot be intercepted, so descend defaults to V. Rebind if you prefer.
    descend: ['KeyV'],
    flight: ['KeyF'],
    interact: ['KeyE'],
    cyclePower: ['KeyQ'],
    power1: ['Digit1'],
    power2: ['Digit2'],
    power3: ['Digit3'],
    power4: ['Digit4'],
    potion: ['KeyH'],
    special: ['KeyR'], // Echo Burst (the brief's "ultimate" key)
    attack: ['KeyJ'],
    usePower: ['KeyK'],
    holdRaise: ['KeyR'], // only while holding an object with telekinesis
    holdLower: ['KeyV'],
    camLeft: ['KeyZ', 'ArrowLeft'],
    camRight: ['KeyX', 'ArrowRight'],
    // lock-on (Q is power cycling in the open world); while locked Z / X switch target
    // combat: J / click = light, L / hold click = heavy (hold to charge), G guard (tap just before a hit to parry)
    heavy: ['KeyL'],
    guard: ['KeyG'],
    swapWeapon: ['Tab'],
    debugHitboxes: ['Backquote'],
    lockOn: ['KeyT', 'MouseMiddleTap'],
    targetPrev: ['KeyZ', 'ArrowLeft'],
    targetNext: ['KeyX', 'ArrowRight'],
  },
  // Brief §9 table, used inside arenas from Phase 06 on.
  combat: {
    moveForward: ['KeyW'],
    moveBack: ['KeyS'],
    moveLeft: ['KeyA'],
    moveRight: ['KeyD'],
    jump: ['Space'],
    descend: ['KeyV'],
    sprint: ['ShiftLeft', 'ShiftRight'],
    flight: ['KeyF'],
    lockOn: ['KeyQ', 'MouseMiddleTap'],
    targetPrev: ['ArrowLeft'],
    targetNext: ['ArrowRight'],
    ranged: ['KeyE'],
    guard: ['KeyC', 'AltLeft'],
    dodge: ['KeyG'],
    power1: ['Digit1'],
    power2: ['Digit2'],
    power3: ['Digit3'],
    power4: ['Digit4'],
    ultimate: ['KeyR'],
    swapWeapon: ['Tab'],
    attack: ['KeyJ'],
    heavy: ['KeyL'],
    debugHitboxes: ['Backquote'],
    camLeft: ['ArrowLeft'],
    camRight: ['ArrowRight'],
  },
}

/** standard-mapping gamepad buttons → actions (index per the W3C standard layout) */
export const GAMEPAD_BUTTONS: Partial<Record<Action, number[]>> = {
  jump: [0], // A / Cross
  dodge: [1], // B / Circle
  attack: [2], // X / Square
  heavy: [3], // Y / Triangle (hold to charge)
  interact: [15], // d-pad right
  swapWeapon: [14], // d-pad left
  descend: [4], // LB (in flight)
  guard: [4], // LB (on the ground)
  flight: [5], // RB
  sprint: [6], // LT
  usePower: [7], // RT
  special: [10], // L3
  lockOn: [11], // R3 (flick the right stick to switch target)
  cyclePower: [12], // d-pad up
  potion: [13], // d-pad down
}
export const GAMEPAD_DEADZONE = 0.18
export const GAMEPAD_LOOK_SPEED = 2.6 // rad/s at full stick
