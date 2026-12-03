// Player projectiles (energy bow): travel time, light gravity, optional pierce,
// collision against hittables and static world geometry.
import * as THREE from 'three'
import { G } from '../world'
import { burst, emit } from '../fx'
import { sfxVar } from '../audio'
import { hittables, resolveHit, type Hittable, type HitContext } from './targets'
import type { AttackDef } from './attacks.config'
import { getUp } from '../space'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export interface Bolt {
  id: number
  def: AttackDef
  pos: THREE.Vector3
  prev: THREE.Vector3
  vel: THREE.Vector3
  travelled: number
  hit: Set<string>
  ctx: HitContext
  dead: boolean
}

export const bolts: Bolt[] = []
let nextId = 1
const MAX = 24

const _seg = new THREE.Vector3()
const _c = new THREE.Vector3()
const _q = new THREE.Vector3()
const _up = new THREE.Vector3()
const _zero = new THREE.Vector3()
const _list: Hittable[] = []

export function fireBolt(def: AttackDef, from: THREE.Vector3, dir: THREE.Vector3, ctx: HitContext) {
  const pd = def.projectile!
  if (bolts.length >= MAX) bolts.shift()
  bolts.push({
    id: nextId++,
    def,
    pos: from.clone(),
    prev: from.clone(),
    vel: dir.clone().normalize().multiplyScalar(pd.speed),
    travelled: 0,
    hit: new Set(),
    ctx: { ...ctx, origin: from.clone(), up: ctx.up.clone() },
    dead: false,
  })
}

function segSphere(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, r: number, out: THREE.Vector3) {
  const ab = _seg.copy(b).sub(a)
  const t = THREE.MathUtils.clamp(_q.copy(c).sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1)
  out.copy(a).addScaledVector(ab, t)
  return out.distanceTo(c) <= r
}

export function updateBolts(dt: number) {
  const phys = G.phys as Any
  for (const b of bolts) {
    if (b.dead) continue
    const pd = b.def.projectile!
    b.prev.copy(b.pos)
    getUp(b.pos, _up)
    b.vel.addScaledVector(_up, -pd.gravity * dt)
    b.pos.addScaledVector(b.vel, dt)
    const step = b.pos.distanceTo(b.prev)
    b.travelled += step
    if (Math.random() < 0.8) emit(b.prev, _zero, pd.color, 0.22, pd.radius * 0.9)

    // ---- targets ----
    for (const h of hittables(_list)) {
      if (b.hit.has(h.id)) continue
      h.center(_c)
      if (!segSphere(b.prev, b.pos, _c, h.radius + pd.radius, _q)) continue
      b.hit.add(h.id)
      const contact = _q.clone()
      b.ctx.origin.copy(b.prev)
      resolveHit(h, b.def, b.ctx, contact)
      if (!pd.pierce) {
        b.dead = true
        break
      }
    }
    if (b.dead) continue

    // ---- world ----
    if (phys.world && phys.rapier && step > 1e-4) {
      const dir = _seg.copy(b.pos).sub(b.prev).normalize()
      const ray = new phys.rapier.Ray(b.prev, dir)
      const hit = phys.world.castRay(ray, step, true, phys.rapier.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, phys.body || undefined)
      if (hit) {
        const p = _c.copy(b.prev).addScaledVector(dir, hit.timeOfImpact)
        const body = hit.collider.parent && hit.collider.parent()
        if (body && body.isDynamic && body.isDynamic()) {
          const m = body.mass ? body.mass() : 1
          body.applyImpulse({ x: dir.x * 2.5 * m, y: dir.y * 2.5 * m, z: dir.z * 2.5 * m }, true)
        }
        burst(p, { count: 8, color: pd.color, color2: '#ffffff', speed: 4, life: 0.3, size: 0.1, grav: 4 })
        sfxVar('hitWeak', 0.3, 0.2)
        b.dead = true
        continue
      }
    }
    if (b.travelled > pd.range) {
      burst(b.pos, { count: 5, color: pd.color, speed: 2, life: 0.25, size: 0.08 })
      b.dead = true
    }
  }
  for (let i = bolts.length - 1; i >= 0; i--) if (bolts[i].dead) bolts.splice(i, 1)
}

export function clearBolts() {
  bolts.length = 0
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
if (import.meta.env && import.meta.env.DEV) (window as any).__bolts = bolts
