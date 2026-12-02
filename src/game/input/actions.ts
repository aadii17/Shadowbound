// Action layer over the raw keyboard/mouse state in input.js, plus gamepad.
// Gameplay code asks "is `jump` pressed?" instead of checking key codes,
// so every control can be rebound (settings.bindings) per context.
import { input } from '../input'
import { useGame } from '../store'
import {
  DEFAULT_BINDINGS,
  GAMEPAD_BUTTONS,
  GAMEPAD_DEADZONE,
  type Action,
  type BindingMap,
  type Context,
} from './bindings.config'

let context: Context = 'world'
let cachedFrom: unknown = null
let cachedContext: Context | null = null
let resolved: BindingMap = {}

function bindings(): BindingMap {
  const overrides = (useGame.getState().settings as { bindings?: Partial<Record<Context, BindingMap>> }).bindings
  if (overrides !== cachedFrom || cachedContext !== context) {
    cachedFrom = overrides
    cachedContext = context
    resolved = { ...DEFAULT_BINDINGS[context], ...(overrides?.[context] || {}) }
  }
  return resolved
}

const pad = {
  connected: false,
  cur: [] as boolean[],
  prev: [] as boolean[],
  axes: [0, 0, 0, 0],
}

function dz(v: number) {
  return Math.abs(v) < GAMEPAD_DEADZONE ? 0 : (v - Math.sign(v) * GAMEPAD_DEADZONE) / (1 - GAMEPAD_DEADZONE)
}

// mouse pseudo-codes, so mouse buttons can be bound like keys
function codeHeld(c: string) {
  if (c === 'MouseMiddle' || c === 'MouseMiddleTap') return input.mouse.buttons[1]
  return input.held(c)
}
function codePressed(c: string) {
  if (c === 'MouseMiddleTap') return input.mouse.tap[1]
  if (c === 'MouseMiddle') return input.mouse.down[1]
  return input.pressed(c)
}
function codeReleased(c: string) {
  if (c === 'MouseMiddle' || c === 'MouseMiddleTap') return input.mouse.up[1]
  return input.released(c)
}

function padHeld(a: Action, list = pad.cur) {
  const ids = GAMEPAD_BUTTONS[a]
  return !!ids && ids.some((i) => list[i])
}

export const actions = {
  get context() {
    return context
  },
  setContext(c: Context) {
    context = c
  },
  /** poll the gamepad; call once per frame before gameplay reads actions */
  update() {
    pad.prev = pad.cur
    const gp = typeof navigator !== 'undefined' && navigator.getGamepads ? Array.from(navigator.getGamepads()).find((g) => g && g.connected) : null
    pad.connected = !!gp
    if (!gp) {
      pad.cur = []
      pad.axes = [0, 0, 0, 0]
      return
    }
    pad.cur = gp.buttons.map((b) => b.pressed || b.value > 0.5)
    pad.axes = [dz(gp.axes[0] || 0), dz(gp.axes[1] || 0), dz(gp.axes[2] || 0), dz(gp.axes[3] || 0)]
  },
  held(a: Action) {
    const codes = bindings()[a]
    return (!!codes && codes.some(codeHeld)) || padHeld(a)
  },
  pressed(a: Action) {
    const codes = bindings()[a]
    return (!!codes && codes.some(codePressed)) || (padHeld(a) && !padHeld(a, pad.prev))
  },
  released(a: Action) {
    const codes = bindings()[a]
    return (!!codes && codes.some(codeReleased)) || (!padHeld(a) && padHeld(a, pad.prev))
  },
  /** movement intent in camera space: x = right, y = forward, length ≤ 1 */
  move() {
    let x = 0
    let y = 0
    if (this.held('moveForward')) y += 1
    if (this.held('moveBack')) y -= 1
    if (this.held('moveLeft')) x -= 1
    if (this.held('moveRight')) x += 1
    x += pad.axes[0]
    y -= pad.axes[1]
    const l = Math.hypot(x, y)
    if (l > 1) {
      x /= l
      y /= l
    }
    return { x, y }
  },
  /** right stick, for camera look */
  look() {
    return { x: pad.axes[2], y: pad.axes[3] }
  },
  get gamepadConnected() {
    return pad.connected
  },
  /** key codes currently bound to an action (for UI labels) */
  keysFor(a: Action): string[] {
    return bindings()[a] || []
  },
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (import.meta.env && import.meta.env.DEV) (window as any).__actions = actions

/** "KeyF" → "F", "ShiftLeft" → "Shift" … for prompts and the controls screen */
export function keyLabel(code: string) {
  if (code.startsWith('MouseMiddle')) return 'MMB'
  return code
    .replace(/^Key/, '')
    .replace(/^Digit/, '')
    .replace(/(Left|Right)$/, '')
    .replace('Arrow', '')
}
