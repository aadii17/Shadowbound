// Particle pools (rendered by components/fx/Particles.jsx)
import * as THREE from 'three'
import { vfx } from './render/vfx'

function makePool(n) {
  const arr = []
  for (let i = 0; i < n; i++)
    arr.push({ alive: false, pos: new THREE.Vector3(), vel: new THREE.Vector3(), life: 0, max: 1, size: 0.2, color: new THREE.Color(), drag: 1, grav: 0, spin: 0, rot: 0 })
  return { arr, next: 0 }
}

export const POOLS = { glow: makePool(900), solid: makePool(500) }
export const RINGS = []

const _v = new THREE.Vector3()
const _up = new THREE.Vector3()

function spawn(pool) {
  const p = pool.arr[pool.next]
  pool.next = (pool.next + 1) % pool.arr.length
  p.alive = true
  return p
}

/**
 * burst of particles.
 * opts: count, color(s), speed, life, size, spread (0..1 hemisphere bias to up), up, grav, drag, kind
 */
export function burst(pos, opts = {}) {
  const {
    count = 12,
    color = '#ffffff',
    color2 = null,
    speed = 4,
    speedVar = 0.6,
    life = 0.6,
    size = 0.18,
    up = null,
    upBias = 0.4,
    grav = 6,
    drag = 2,
    kind = 'glow',
    jitter = 0.1,
    dir = null,
    cone = 1,
  } = opts
  const pool = POOLS[kind]
  const c1 = new THREE.Color(color)
  const c2 = color2 ? new THREE.Color(color2) : c1
  if (up) _up.copy(up)
  else _up.copy(pos).normalize()
  // quality tier scales particle counts (render/quality.config.ts)
  const n = Math.max(1, Math.round(count * vfx.particleScale))
  for (let i = 0; i < n; i++) {
    const p = spawn(pool)
    p.pos.copy(pos)
    p.pos.x += (Math.random() - 0.5) * jitter * 2
    p.pos.y += (Math.random() - 0.5) * jitter * 2
    p.pos.z += (Math.random() - 0.5) * jitter * 2
    _v.set(Math.random() * 2 - 1, Math.random() * 2 - 1, Math.random() * 2 - 1).normalize()
    if (dir) _v.multiplyScalar(cone).add(dir).normalize()
    _v.addScaledVector(_up, upBias).normalize()
    p.vel.copy(_v).multiplyScalar(speed * (1 - speedVar / 2 + Math.random() * speedVar))
    p.life = 0
    p.max = life * (0.7 + Math.random() * 0.6)
    p.size = size * (0.7 + Math.random() * 0.6)
    p.color.copy(c1).lerp(c2, Math.random())
    p.drag = drag
    p.grav = grav
    p.rot = Math.random() * 6
    p.spin = (Math.random() - 0.5) * 8
  }
}

/** a single drifting particle (trails, embers) */
export function emit(pos, vel, color, life = 0.5, size = 0.15, kind = 'glow', grav = 0, drag = 1) {
  const p = spawn(POOLS[kind])
  p.pos.copy(pos)
  p.vel.copy(vel)
  p.life = 0
  p.max = life
  p.size = size
  p.color.set(color)
  p.grav = grav
  p.drag = drag
  p.rot = Math.random() * 6
  p.spin = (Math.random() - 0.5) * 4
}

export function ring(pos, up, { radius = 3, dur = 0.5, color = '#ffffff', width = 0.35 } = {}) {
  RINGS.push({ pos: pos.clone(), up: up.clone().normalize(), t: 0, dur, radius, color: new THREE.Color(color), width })
  if (RINGS.length > 24) RINGS.shift()
}

export function updateParticles(dt) {
  for (const key in POOLS) {
    const arr = POOLS[key].arr
    for (let i = 0; i < arr.length; i++) {
      const p = arr[i]
      if (!p.alive) continue
      p.life += dt
      if (p.life >= p.max) {
        p.alive = false
        continue
      }
      if (p.grav) {
        _up.copy(p.pos).normalize()
        p.vel.addScaledVector(_up, -p.grav * dt)
      }
      p.vel.multiplyScalar(Math.exp(-p.drag * dt))
      p.pos.addScaledVector(p.vel, dt)
      p.rot += p.spin * dt
    }
  }
  for (let i = RINGS.length - 1; i >= 0; i--) {
    RINGS[i].t += dt
    if (RINGS[i].t >= RINGS[i].dur) RINGS.splice(i, 1)
  }
}

export function clearFx() {
  for (const key in POOLS) POOLS[key].arr.forEach((p) => (p.alive = false))
  RINGS.length = 0
}
