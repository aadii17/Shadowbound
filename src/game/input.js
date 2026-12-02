// Keyboard / mouse state with per-frame edge detection.
// Mouse model (Messenger-style): click-and-drag rotates the camera; a quick
// click (no drag) is a tap; holding still is a hold.
const keys = new Set()
const pressed = new Set()
const released = new Set()
const mouse = {
  x: 0,
  y: 0,
  nx: 0,
  ny: 0,
  buttons: [false, false, false],
  down: [false, false, false],
  up: [false, false, false],
  tap: [false, false, false],
  downT: [0, 0, 0],
  drag: [0, 0, 0],
  wheel: 0,
  lookX: 0,
  lookY: 0,
  lastLook: 0,
  dragX: 0,
}
export const DRAG_THRESHOLD = 7

let attached = false
let target = null

export const input = {
  keys,
  mouse,
  held: (code) => keys.has(code),
  pressed: (code) => pressed.has(code),
  released: (code) => released.has(code),
  anyHeld: (...codes) => codes.some((c) => keys.has(c)),
  anyPressed: (...codes) => codes.some((c) => pressed.has(c)),
  /** left button is down and has not been dragged: a "hold" */
  holdingStill(button = 0, ms = 280) {
    return mouse.buttons[button] && mouse.drag[button] < DRAG_THRESHOLD && performance.now() - mouse.downT[button] > ms
  },
  endFrame() {
    pressed.clear()
    released.clear()
    mouse.down = [false, false, false]
    mouse.up = [false, false, false]
    mouse.tap = [false, false, false]
    mouse.wheel = 0
    mouse.lookX = 0
    mouse.lookY = 0
    mouse.dragX = 0
  },
  clear() {
    keys.clear()
    pressed.clear()
    released.clear()
    mouse.buttons = [false, false, false]
    mouse.drag = [0, 0, 0]
  },
}

export function attachInput(el) {
  target = el
  if (attached) return
  attached = true
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault()
    if (!keys.has(e.code)) pressed.add(e.code)
    keys.add(e.code)
  })
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code)
    released.add(e.code)
  })
  window.addEventListener('blur', () => input.clear())
  window.addEventListener('mousemove', (e) => {
    const mx = e.movementX || 0
    const my = e.movementY || 0
    if (mouse.buttons[0] || mouse.buttons[1]) {
      mouse.lookX += mx
      mouse.lookY += my
      mouse.lastLook = performance.now()
      mouse.dragX += mx
      if (mouse.buttons[0]) mouse.drag[0] += Math.abs(mx) + Math.abs(my)
      if (mouse.buttons[1]) mouse.drag[1] += Math.abs(mx) + Math.abs(my)
      document.body.classList.toggle('dragging', mouse.drag[0] >= DRAG_THRESHOLD || mouse.buttons[1])
    }
    if (mouse.buttons[2]) mouse.drag[2] += Math.abs(mx) + Math.abs(my)
    mouse.x = e.clientX
    mouse.y = e.clientY
    mouse.nx = (e.clientX / window.innerWidth) * 2 - 1
    mouse.ny = -(e.clientY / window.innerHeight) * 2 + 1
  })
  window.addEventListener('mouseup', (e) => {
    if (e.button > 2) return
    if (mouse.buttons[e.button]) {
      mouse.up[e.button] = true
      if (mouse.drag[e.button] < DRAG_THRESHOLD && performance.now() - mouse.downT[e.button] < 300) mouse.tap[e.button] = true
    }
    mouse.buttons[e.button] = false
    document.body.classList.remove('dragging')
  })
  window.addEventListener('contextmenu', (e) => {
    if (target && (e.target === target || target.contains(e.target))) e.preventDefault()
  })
}

/** to be attached on the canvas element so UI clicks don't trigger attacks */
export function onCanvasMouseDown(e) {
  if (e.button > 2) return
  if (e.button === 1) e.preventDefault()
  mouse.buttons[e.button] = true
  mouse.down[e.button] = true
  mouse.downT[e.button] = performance.now()
  mouse.drag[e.button] = 0
}
export function onCanvasWheel(e) {
  mouse.wheel += e.deltaY
}
