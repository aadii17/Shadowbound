// Boss 03 — Kiriko, fast supernatural trickster (brief §7, REF-03).
// Evasive, deceptive, highly mobile: rapidly changes distance, spawns decoys,
// uses curved aerial approaches, and makes the player identify the real target
// (only the real Kiriko has a faint red rim light). Ability family "Fox Shadow":
// Spirit Pounce, Foxfire Orb, Phantom Pack, False Trail; ultimate "Hundred-Tail
// Illusion" (brief spirit-fox form). Tunables at the top.
import * as THREE from 'three'
import { G } from '../../world'
import { useGame } from '../../store'
import { sfx, sfxVar } from '../../audio'
import { burst } from '../../fx'
import { vfx } from '../../render/vfx'
import { cameraFx } from '../../camera/cameraFx'
import type { BossApi, BossConfig, BossMove, Shade } from '../BossStateMachine'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export const KIRIKO_TUNING = {
  maxHp: 1200,
  maxPosture: 110,
  claw: { dmg: 8, range: 2.6, arc: 150, times: [0.3, 0.55, 0.8] },
  step: { dist: [6, 9], time: 0.28 },
  pounce: { dmg: 14, radius: 2.6, arcHeight: 6, flight: 0.75, telegraph: 0.55, chain: [1, 2, 3] },
  orb: { count: [3, 5, 5], dmg: 8, speed: 9, homing: 1.4, gather: 0.7, life: 4.5 },
  pack: { count: [3, 4, 5], dmg: 9, speed: 13, homing: 1.1, telegraph: 0.6 },
  trail: { count: [2, 3, 3], life: 8, fireEvery: 2.6, popDmg: 5, shuffle: 0.6 },
  ult: { laps: 2, lapTime: 3.2, trailDmg: 6, burst: 3, burstDmg: 30, firstDelay: 4 },
}
const T = KIRIKO_TUNING
const UP = new THREE.Vector3(0, 1, 0)
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const FOX = '#ba5dff'
const FIRE = '#9fd8ff'

function foxPuff(pos: THREE.Vector3, k = 1, color = FOX) {
  burst(_v.copy(pos).addScaledVector(UP, 0.9), { count: Math.round(18 * k), color: '#efeaff', color2: color, speed: 3.5 * k, life: 0.6, size: 0.14, grav: -1, upBias: 0.4 })
  vfx.shockwave(_w.copy(pos).addScaledVector(UP, 0.04), UP, 1.5 * k, color, 0.3)
}

function ground(api: BossApi, x: number, z: number, fromY: number) {
  return api.arena.surfaceY(x, z, fromY)
}

// ---------------------------------------------------------------- moves
const claw: BossMove = {
  id: 'claw',
  name: 'Fox Claw',
  phases: [1, 2, 3],
  range: [0, 3],
  cooldown: 2.2,
  cost: 1,
  weight: 1.1,
  recovery: 0.55,
  update(api) {
    const b = api.boss
    const m = b.m
    m.i = m.i ?? 0
    api.face(api.toPlayer, 10)
    const t = b.moveT * api.phaseScale(1, 1.1, 1.25)
    const next = T.claw.times[m.i]
    if (next !== undefined) {
      const lead = next - t
      b.glow = lead < 0.18 ? 1 : 0.3
      api.setPose(m.i % 2 ? 'slashL' : 'slashR', Math.max(0, 1 - lead / 0.25))
      if (lead <= 0.18 && !m['c' + m.i]) {
        m['c' + m.i] = true
        sfx('ui', 0.35, 2.6)
      }
      if (t >= next) {
        b.vel.copy(api.toPlayer).multiplyScalar(6)
        api.strike(T.claw.range, T.claw.arc, T.claw.dmg, 5)
        m.i++
      }
    }
    return t >= T.claw.times[T.claw.times.length - 1] + 0.25
  },
}

/** rapid distance changes: a low sideways bound of 6–9 m */
const foxStep: BossMove = {
  id: 'fstep',
  name: 'Fox Step',
  phases: [1, 2, 3],
  range: [0, 40],
  cooldown: 1.8,
  cost: 0.5,
  weight: 0.7,
  recovery: 0.15,
  mobility: true,
  score(api) {
    return api.dist < 3.5 || api.recentAttacks(1.5) >= 2 ? 3 : 0.8
  },
  start(api) {
    const b = api.boss
    const m = b.m
    const side = Math.random() < 0.5 ? -1 : 1
    const away = api.dist < 6 ? -0.6 : 0.4
    const dir = new THREE.Vector3(-api.toPlayer.z * side, 0, api.toPlayer.x * side).addScaledVector(api.toPlayer, away).normalize()
    const d = T.step.dist[0] + Math.random() * (T.step.dist[1] - T.step.dist[0])
    m.from = b.pos.clone()
    m.to = b.pos.clone().addScaledVector(dir, d)
    api.arena.clamp(m.to, 0.6)
    m.to.y = ground(api, m.to.x, m.to.z, b.pos.y + 3)
    foxPuff(b.pos, 0.5)
    sfxVar('dodge', 0.5, 0.2)
  },
  update(api) {
    const b = api.boss
    const m = b.m
    const k = Math.min(1, b.moveT / T.step.time)
    b.flying = true
    b.pos.lerpVectors(m.from, m.to, k)
    b.pos.y += Math.sin(k * Math.PI) * 1.2
    api.setPose('dash', 1)
    api.face(api.toPlayer, 12)
    if (k >= 1) b.flying = false
    return k >= 1
  },
  cancel(api) {
    api.boss.flying = false
  },
}

/** curved aerial approach: leap on an arc and come down claws-first */
const spiritPounce: BossMove = {
  id: 'pounce',
  name: 'Spirit Pounce',
  phases: [1, 2, 3],
  range: [4, 26],
  cooldown: 4.5,
  cost: 2,
  weight: 1.3,
  recovery: 0.9,
  mobility: true,
  start(api) {
    const m = api.boss.m
    m.n = 0
    m.chain = T.pounce.chain[api.boss.phase - 1]
    m.stage = 'crouch'
    m.t0 = 0
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    if (m.stage === 'crouch') {
      api.setPose('crouch', Math.min(1, m.t0 / 0.25))
      api.face(api.toPlayer, 10)
      if (m.t0 >= 0.25) {
        // curve out to one side and land where the player is (locked shortly before landing)
        const p = api.player.pos
        m.from = b.pos.clone()
        m.to = new THREE.Vector3(p.x, ground(api, p.x, p.z, p.y + 0.5), p.z)
        const side = (m.n % 2 ? -1 : 1) * (Math.random() < 0.5 ? 1 : -1)
        const mid = m.from.clone().lerp(m.to, 0.5)
        _v.copy(m.to).sub(m.from).setY(0).normalize()
        m.ctrl = mid.add(new THREE.Vector3(-_v.z * side * 5, T.pounce.arcHeight, _v.x * side * 5))
        m.tele = api.telegraph('circle', m.to.clone().setY(m.to.y + 0.03), { radius: T.pounce.radius, dur: T.pounce.flight + 0.05, color: FOX, follow: () => {
          const q = (G.player as Any).pos
          return new THREE.Vector3(q.x, ground(api, q.x, q.z, q.y + 0.5) + 0.03, q.z)
        }, lockBefore: 0.3 })
        m.stage = 'air'
        m.t0 = 0
        sfx('tkThrow', 0.45, 1.4)
      }
      return false
    }
    if (m.stage === 'air') {
      b.flying = true
      // retarget the landing to the telegraph (which stops following 0.3 s before impact)
      m.to.copy(m.tele.pos)
      const k = Math.min(1, m.t0 / T.pounce.flight)
      const a = (1 - k) * (1 - k)
      const c = 2 * (1 - k) * k
      const d = k * k
      b.pos.set(a * m.from.x + c * m.ctrl.x + d * m.to.x, a * m.from.y + c * m.ctrl.y + d * m.to.y, a * m.from.z + c * m.ctrl.z + d * m.to.z)
      _w.copy(m.to).sub(b.pos).setY(0)
      api.face(_w, 12)
      api.setPose(k < 0.6 ? 'aerial' : 'slam', 1)
      b.glow = 1
      if (k >= 1) {
        b.flying = false
        b.glow = 0
        vfx.shockwave(_v.copy(b.pos).addScaledVector(UP, 0.05), UP, T.pounce.radius * 1.2, FOX, 0.4)
        foxPuff(b.pos, 0.8)
        sfx('slam', 0.55, 1.3)
        cameraFx.shake(0.25)
        _v.copy(api.player.pos).sub(b.pos)
        if (Math.hypot(_v.x, _v.z) < T.pounce.radius && Math.abs(_v.y) < 2.4) api.hitPlayer(T.pounce.dmg, b.pos, 9)
        m.n++
        if (m.n < m.chain) {
          m.stage = 'crouch'
          m.t0 = -0.1
        } else return true
      }
      return false
    }
    return true
  },
  cancel(api) {
    api.boss.flying = false
  },
}

const foxfireOrb: BossMove = {
  id: 'orbs',
  name: 'Foxfire Orb',
  phases: [1, 2, 3],
  range: [4, 30],
  cooldown: 5,
  cost: 2,
  weight: 1.1,
  recovery: 0.6,
  start(api) {
    const b = api.boss
    const n = T.orb.count[b.phase - 1]
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const from = b.pos.clone().add(new THREE.Vector3(Math.cos(a) * 1.4, 1.6 + Math.sin(a * 2) * 0.3, Math.sin(a) * 1.4))
      // gather around her, then fly out and curve in (staggered so they can be dodged one by one)
      const vel = new THREE.Vector3(Math.cos(a), 0.25, Math.sin(a)).normalize().multiplyScalar(T.orb.speed)
      api.shoot(from, vel, { radius: 0.4, dmg: T.orb.dmg, life: T.orb.life, color: FIRE, homing: T.orb.homing, delay: T.orb.gather + i * 0.18, kind: 'orb' })
    }
    sfx('ignite', 0.5, 1.6)
  },
  update(api) {
    const b = api.boss
    api.setPose('cast', Math.min(1, b.moveT / 0.4))
    api.face(api.toPlayer, 6)
    b.glow = b.moveT < T.orb.gather ? 1 : 0
    return b.moveT > T.orb.gather + 0.3
  },
}

const phantomPack: BossMove = {
  id: 'pack',
  name: 'Phantom Pack',
  phases: [1, 2, 3],
  range: [5, 30],
  cooldown: 9,
  cost: 3,
  weight: 0.9,
  recovery: 0.7,
  start(api) {
    const b = api.boss
    const n = T.pack.count[b.phase - 1]
    const p = api.player.pos
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(api.toPlayer.x, api.toPlayer.z) + ((i + 0.5) / n - 0.5) * 2.2
      const from = b.pos.clone().add(new THREE.Vector3(Math.sin(a) * 1.5, 0.45, Math.cos(a) * 1.5))
      from.y = ground(api, from.x, from.z, b.pos.y + 2) + 0.45
      const vel = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).multiplyScalar(T.pack.speed)
      api.telegraph('line', from.clone().setY(from.y - 0.42), { dir: vel.clone().normalize(), length: Math.min(api.dist + 2, 14), width: 1, dur: T.pack.telegraph, color: '#efeaff', cue: i === 0 })
      api.shoot(from, vel, { radius: 0.5, dmg: T.pack.dmg, life: 3, color: '#f2eefa', homing: T.pack.homing, delay: T.pack.telegraph, kind: 'fox' })
    }
    sfx('roar', 0.35, 2.2)
    void p
  },
  update(api) {
    api.setPose('cast', Math.min(1, api.boss.moveT / 0.3))
    return api.boss.moveT > T.pack.telegraph + 0.2
  },
}

const falseTrail: BossMove = {
  id: 'trail',
  name: 'False Trail',
  phases: [1, 2, 3],
  range: [3, 30],
  cooldown: 13,
  cost: 3,
  weight: 0.9,
  recovery: 0.4,
  start(api) {
    const b = api.boss
    const n = T.trail.count[b.phase - 1]
    const p = api.player.pos
    const spots: THREE.Vector3[] = []
    for (let i = 0; i <= n; i++) {
      const a = (i / (n + 1)) * Math.PI * 2 + Math.random()
      const r = 8 + Math.random() * 3
      const pos = new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r)
      api.arena.clamp(pos, 0.8)
      pos.y = ground(api, pos.x, pos.z, api.arena.groundY + 20)
      spots.push(pos)
    }
    // the real Kiriko takes one ring spot at random; the others become decoys
    const real = Math.floor(Math.random() * spots.length)
    b.m.realSpot = spots[real]
    spots.forEach((s, i) => i !== real && api.spawnShade(s, i * 0.1, 'decoy'))
    foxPuff(b.pos, 1.3)
    sfx('tkGrab', 0.5, 1.6)
  },
  update(api) {
    const b = api.boss
    const m = b.m
    if (!m.moved && b.moveT > T.trail.shuffle) {
      m.moved = true
      api.teleport(m.realSpot)
      foxPuff(b.pos, 0.8)
    }
    api.setPose('stance')
    return b.moveT > T.trail.shuffle + 0.3
  },
}

const hundredTail: BossMove = {
  id: 'hundred',
  name: 'Hundred-Tail Illusion',
  phases: [3],
  range: [0, 80],
  cooldown: 26,
  cost: 0,
  weight: 1,
  recovery: 2.6,
  mobility: true,
  ultimate: true,
  score(api) {
    return (api.boss as Any).ultArmed ? 12 : 0
  },
  start(api) {
    const b = api.boss as Any
    b.ultArmed = false
    b.invulnT = 1.2
    b.form = 'fox'
    b.m.stage = 'transform'
    b.m.t0 = 0
    b.m.lastMark = null
    foxPuff(b.pos, 2)
    sfx('roar', 0.8, 1.1)
    cameraFx.impact(0.7)
    if (!b.ultTold) {
      b.ultTold = true
      useGame.getState().toast('Hundred-Tail Illusion!', 'Avoid her foxfire trail, then stand in a lantern’s pool of light.', 'boss')
    }
  },
  update(api, dt) {
    const b = api.boss as Any
    const m = b.m
    m.t0 += dt
    const c = api.arena.center
    if (m.stage === 'transform') {
      api.setPose('crouch', 1)
      if (m.t0 > 0.9) {
        m.stage = 'laps'
        m.t0 = 0
        m.ang = Math.atan2(b.pos.z - c.z, b.pos.x - c.x)
      }
      return false
    }
    if (m.stage === 'laps') {
      b.invulnT = Math.max(b.invulnT, 0.1)
      // the spirit fox circles the arena, leaving burning foxfire behind it
      const R = api.arena.radius * 0.55 + Math.sin(m.t0 * 1.3) * 5
      m.ang += ((Math.PI * 2) / T.ult.lapTime) * dt
      const x = c.x + Math.cos(m.ang) * R
      const z = c.z + Math.sin(m.ang) * R
      const prev = b.pos.clone()
      b.pos.set(x, ground(api, x, z, api.arena.groundY + 25), z)
      _w.copy(b.pos).sub(prev).setY(0)
      if (_w.lengthSq() > 1e-4) b.facing.copy(_w.normalize())
      if (!m.lastMark || m.lastMark.distanceTo(b.pos) > 3) {
        const from = m.lastMark ? m.lastMark.clone() : prev.clone()
        _v.copy(b.pos).sub(from).setY(0)
        const len = _v.length()
        if (len > 0.5) {
          api.hazard('line', from.setY(from.y + 0.03), {
            dir: _v.clone().normalize(),
            length: len + 0.5,
            width: 1.6,
            dur: 4.5,
            tick: 0.5,
            color: FIRE,
            onTick: (a) => a.hitPlayer(T.ult.trailDmg, b.pos, 2),
          })
        }
        m.lastMark = b.pos.clone()
      }
      if (Math.random() < dt * 20) burst(b.pos, { count: 2, color: FIRE, color2: '#ffffff', speed: 1, life: 0.5, size: 0.2, grav: -1 })
      if (m.t0 >= T.ult.laps * T.ult.lapTime) {
        m.stage = 'burst'
        m.t0 = 0
        api.telegraph('dome', new THREE.Vector3(c.x, api.arena.groundY + 0.04, c.z), { radius: api.arena.radius, dur: T.ult.burst, color: '#5a2a9a' })
        api.arena.setMood('eclipse', 1)
      }
      return false
    }
    if (m.stage === 'burst') {
      b.invulnT = Math.max(b.invulnT, 0.1)
      api.setPose('stance')
      if (m.t0 >= T.ult.burst) {
        const p = api.player.pos
        const inLight = api.arena.safeZones.some((z) => Math.hypot(p.x - z.x, p.z - z.z) < z.r) && api.player.altitude < 3
        cameraFx.impact(1)
        cameraFx.shake(0.8)
        sfx('shieldBreak', 0.8, 0.9)
        vfx.shockwave(new THREE.Vector3(c.x, api.arena.groundY + 0.05, c.z), UP, api.arena.radius, FOX, 0.9)
        if (inLight) useGame.getState().toast('The lantern light held.', undefined, 'boss')
        else api.hitPlayer(T.ult.burstDmg, b.pos, 12)
        b.form = null
        foxPuff(b.pos, 1.6)
        m.stage = 'tired'
        m.t0 = 0
      }
      return false
    }
    api.arena.setMood('eclipse', Math.max(0, 1 - m.t0 / 1.2))
    api.setPose('stagger', m.t0)
    return m.t0 > 0.8
  },
  cancel(api) {
    ;(api.boss as Any).form = null
    api.arena.setMood('eclipse', 0)
  },
}

export const KIRIKO_BOSS: BossConfig = {
  id: 'kiriko',
  name: 'Kiriko',
  title: 'The Illusion Fox',
  tagline: 'Quick. Playful. Look for the red glow.',
  maxHp: T.maxHp,
  maxPosture: T.maxPosture,
  phases: [
    { at: 1, tokenRegen: 1.3, speed: 1.1, think: [0.6, 1.1] },
    { at: 0.66, tokenRegen: 1.7, speed: 1.2, think: [0.45, 0.9], line: 'Which one of me did you hit? Try again.', mood: 'dusk' },
    { at: 0.33, tokenRegen: 2.1, speed: 1.3, think: [0.35, 0.7], line: 'Fine. Let me show you my real shape.', mood: 'eclipse-ready' },
  ],
  move: { walk: 6.4, strafe: 5, turn: 11, gravity: 30 },
  tokens: { max: 6, start: 3 },
  spacing: [6, 11],
  moves: [claw, foxStep, spiritPounce, foxfireOrb, phantomPack, falseTrail, hundredTail],
  defeatLine: '…Heh. You found me every time. Here — run like a fox.',
  decoy: {
    fireEvery: T.trail.fireEvery,
    life: T.trail.life,
    // decoys don't stand still: they bound around the player too
    update(api: BossApi, s: Shade, dt: number) {
      const d = s as Any
      d.hop = (d.hop ?? Math.random() * 2) - dt
      if (d.hop <= 0) {
        d.hop = 1.4 + Math.random()
        const p = api.player.pos
        const a = Math.atan2(s.pos.z - p.z, s.pos.x - p.x) + (Math.random() - 0.5) * 1.4
        const r = 6 + Math.random() * 5
        d.goal = new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r)
        api.arena.clamp(d.goal, 0.8)
        d.goal.y = api.arena.surfaceY(d.goal.x, d.goal.z, api.arena.groundY + 20)
      }
      if (d.goal) s.pos.lerp(d.goal, 1 - Math.exp(-4 * dt))
    },
    volley(api: BossApi, s: Shade) {
      const from = s.pos.clone().add(new THREE.Vector3(0, 1.5, 0))
      _v.copy(api.player.pos).sub(from).normalize().multiplyScalar(T.orb.speed)
      api.shoot(from, _v.clone(), { radius: 0.35, dmg: 4, life: 3, color: FIRE, homing: 0.8, kind: 'orb' })
    },
  },
  onShadePopped(api: BossApi, s: Shade) {
    if (s.kind !== 'decoy') return
    // a popped illusion flares foxfire at close range
    burst(_v.copy(s.pos).addScaledVector(UP, 1), { count: 24, color: '#efeaff', color2: FOX, speed: 5, life: 0.6, size: 0.15, grav: -0.5 })
    if ((G.player as Any).pos.distanceTo(s.pos) < 2.5) api.hitPlayer(T.trail.popDmg, s.pos, 5)
  },
  observe(api, dt) {
    const b = api.boss as Any
    if (b.phase === 3 && !b.ultArmed && (b.cooldowns.hundred || 0) <= 0) {
      b.ultTimer = (b.ultTimer ?? T.ult.firstDelay) - dt
      if (b.ultTimer <= 0) {
        b.ultArmed = true
        b.ultTimer = 0
      }
    }
  },
  onPhase(api, n) {
    api.arena.setMood(n === 2 ? 'dusk' : 'eclipse-ready', 1)
  },
}

/** appearance applied to the shared rig for Kiriko (REF-03 palette); placeholder for her own model */
export const KIRIKO_LOOK = {
  name: 'Kiriko',
  body: { build: 'standard', height: 1 },
  face: { skin: '#f2d9cc', brows: 'angled', mark: 'markings' },
  hair: { style: 'tied', base: '#e4e1f0', highlight: '#ba5dff' },
  eyes: { shape: 'sharp', iris: '#ba5dff', highlight: 'double', glow: false },
  outfit: { style: 'haori', coat: '#1b1726', overlay: '#1b1726', trim: '#8b5aed', pants: '#1b1726', boots: '#121016', gloves: '#2d2540' },
  accessories: { earCuff: true, mask: false, ornament: false, foxEars: true, tail: true, charm: true, back: 'none' },
  aura: { color: '#ba5dff', fx: 'none' },
}
