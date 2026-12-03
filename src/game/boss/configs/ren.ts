// Boss 01 — Ren Arata, tactical shadow fighter (brief §7, REF-01).
// Patient and defensive, then sudden ambushes; teaches the core rules:
// read telegraphs, dodge lines, parry swings, punish recovery, use cover.
// Tunables are at the top; move scripts use the BossApi.
import * as THREE from 'three'
import { G } from '../../world'
import { useGame } from '../../store'
import { sfx, sfxVar } from '../../audio'
import { burst } from '../../fx'
import { vfx } from '../../render/vfx'
import { cameraFx } from '../../camera/cameraFx'
import { insideTelegraph } from '../telegraphs'
import type { BossApi, BossConfig, BossMove } from '../BossStateMachine'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export const REN_TUNING = {
  maxHp: 1300,
  maxPosture: 140,
  combo: { dmg: 10, range: 2.6, arc: 120, times: [0.45, 0.85, 1.35] },
  umbral: { dmg: 18, speed: 28, telegraph: [0.8, 0.7, 0.55], maxLen: 15 },
  step: { behind: 2.2, punishDmg: 12, windup: 0.38 },
  snare: { dmg: 12, radius: 2.1, root: 1.0, telegraph: 1.0 },
  shades: { count: [0, 2, 3], dmg: 10 },
  ambush: { dmg: 16, radius: 3.6, hover: 0.55, dive: 30 },
  eclipse: { dmg: 40, rise: 14, charge: 3.6, firstDelay: 4 },
}
const T = REN_TUNING

const UP = new THREE.Vector3(0, 1, 0)
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()

function shadowPuff(pos: THREE.Vector3, k = 1) {
  burst(_v.copy(pos).addScaledVector(UP, 0.9), { count: Math.round(20 * k), color: '#1a1238', color2: '#6a4cff', speed: 3.5 * k, life: 0.6, size: 0.24, grav: -1.5, upBias: 0.3 })
  vfx.shockwave(_w.copy(pos).addScaledVector(UP, 0.04), UP, 1.6 * k, '#6a4cff', 0.35)
}

/** where to put the boss behind / beside the player, on the surface they stand on */
function behindPlayer(api: BossApi, dist: number, side = 0) {
  const p = api.player.pos
  const pf = (G.player as Any).facing as THREE.Vector3
  _v.copy(pf).setY(0)
  if (_v.lengthSq() < 1e-4) _v.copy(api.toPlayer)
  _v.normalize()
  const out = p.clone().addScaledVector(_v, -dist).add(new THREE.Vector3(-_v.z, 0, _v.x).multiplyScalar(side))
  out.y = api.arena.surfaceY(out.x, out.z, p.y + 1.5)
  return out
}

// ---------------------------------------------------------------- moves
const slashCombo: BossMove = {
  id: 'combo',
  name: 'Shadow Blade',
  phases: [1, 2, 3],
  range: [0, 2.8],
  cooldown: 2.4,
  cost: 2,
  weight: 1.3,
  recovery: 0.8,
  update(api, dt) {
    const b = api.boss
    const m = b.m
    const speed = api.phaseScale(1, 1.05, 1.2)
    const t = b.moveT * speed
    const times = T.combo.times
    m.i = m.i ?? 0
    api.face(api.toPlayer, 6)
    // glow + pose the wind-up before each swing (readable; parry on the flash)
    const next = times[m.i]
    if (next !== undefined) {
      const lead = next - t
      b.glow = lead < 0.25 ? 1 : 0.3
      api.setPose(m.i % 2 === 0 ? 'slashR' : 'slashL', Math.max(0, 1 - lead / 0.35))
      if (lead <= 0.25 && !m['cue' + m.i]) {
        m['cue' + m.i] = true
        sfx('ui', 0.4, 2.2) // parry cue
      }
      if (t >= next) {
        b.vel.copy(api.toPlayer).multiplyScalar(5)
        api.strike(T.combo.range, T.combo.arc, T.combo.dmg + (b.phase - 1) * 2, 6)
        m.i++
      }
    }
    if (api.dist > 1.6) b.vel.addScaledVector(api.toPlayer, 2.5)
    return t >= times[times.length - 1] + 0.35
  },
}

const umbralStrike: BossMove = {
  id: 'umbral',
  name: 'Umbral Strike',
  phases: [1, 2, 3],
  range: [3.5, 16],
  cooldown: 4.5,
  cost: 3,
  weight: 1.1,
  recovery: 1.1,
  mobility: true,
  start(api) {
    const m = api.boss.m
    m.strikes = api.boss.phase >= 2 ? 2 : 1
    m.n = 0
    m.stage = 'aim'
    m.t0 = 0
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    if (m.stage === 'aim') {
      if (!m.tele) {
        m.dir = api.toPlayer.clone()
        m.len = Math.min(api.dist + 3, T.umbral.maxLen)
        m.from = b.pos.clone()
        m.tele = api.telegraph('line', b.pos.clone().setY(b.pos.y + 0.03), { dir: m.dir, length: m.len, width: 1.8, dur: T.umbral.telegraph[b.phase - 1] * (m.n > 0 ? 0.75 : 1), color: '#a24cff' })
      }
      api.face(m.dir, 12)
      api.setPose('crouch', Math.min(1, m.t0 / 0.5))
      b.glow = 1
      if (m.t0 >= m.tele.dur) {
        m.stage = 'dash'
        m.t0 = 0
        m.hit = false
        sfxVar('dodge', 0.8, 0.1)
        sfx('tkThrow', 0.5, 0.8)
      }
      return false
    }
    if (m.stage === 'dash') {
      const travelled = m.t0 * T.umbral.speed
      b.vel.copy(m.dir).multiplyScalar(T.umbral.speed)
      api.setPose('dash', 1)
      if (Math.random() < 0.8) burst(_v.copy(b.pos).addScaledVector(UP, 0.9), { count: 2, color: '#2a1a5e', color2: '#8f7bff', speed: 1, life: 0.4, size: 0.25, grav: 0 })
      if (!m.hit && insideTelegraph(m.tele, api.player.pos, 0.2) && api.player.altitude < 2.4 && b.pos.distanceTo(api.player.pos) < 1.8) {
        m.hit = true
        api.hitPlayer(T.umbral.dmg, b.pos, 10)
      }
      if (travelled >= m.len) {
        m.n++
        b.glow = 0
        if (m.n < m.strikes) {
          m.stage = 'aim'
          m.tele = null
          m.t0 = -0.25
        } else return true
      }
      return false
    }
    return m.t0 > 0
  },
}

const shadowStep: BossMove = {
  id: 'step',
  name: 'Shadow Step',
  phases: [1, 2, 3],
  range: [0, 60],
  cooldown: 3.2,
  cost: 1,
  weight: 0.45,
  recovery: 0.5,
  mobility: true,
  score(api) {
    const b = api.boss
    let s = 1
    // punish repeated attacks and turtling (brief: "teleports to punish repeated attacks")
    if (api.recentAttacks(2.5) >= 4) s *= 4
    if (api.player.guardTime > 1.6) s *= 3
    // the player is somewhere the boss can't walk to
    if (api.player.altitude > 2.2 || api.arena.blocked(_v.copy(b.pos).addScaledVector(UP, 1.2), _w.copy(api.player.pos).addScaledVector(UP, 0.5))) s *= 5
    return s
  },
  start(api) {
    const m = api.boss.m
    m.stage = 'sink'
    m.t0 = 0
    m.punish = api.recentAttacks(2.5) >= 4 || api.player.guardTime > 1.2 || Math.random() < api.phaseScale(0.4, 0.6, 0.8)
    shadowPuff(api.boss.pos)
    sfx('tkGrab', 0.5, 0.5)
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    if (m.stage === 'sink') {
      b.alpha = Math.max(0, 1 - m.t0 / 0.3)
      api.setPose('crouch', 1)
      if (m.t0 >= 0.3) {
        b.hidden = true
        m.dest = m.punish ? behindPlayer(api, T.step.behind, (Math.random() - 0.5) * 2) : behindPlayer(api, 6 + Math.random() * 3, (Math.random() - 0.5) * 8)
        api.arena.clamp(m.dest, 0.6)
        m.tele = api.telegraph('circle', m.dest.clone().setY(m.dest.y + 0.03), { radius: 1.1, dur: 0.32, color: '#4b2fb8', cue: false })
        m.stage = 'travel'
        m.t0 = 0
      }
      return false
    }
    if (m.stage === 'travel') {
      if (m.t0 >= 0.32) {
        api.teleport(m.dest)
        b.hidden = false
        b.alpha = 1
        shadowPuff(b.pos, 0.8)
        sfxVar('dodge', 0.6, 0.2)
        api.face(api.toPlayer, 40)
        m.stage = m.punish ? 'windup' : 'done'
        m.t0 = 0
      }
      return false
    }
    if (m.stage === 'windup') {
      api.face(api.toPlayer, 14)
      b.glow = 1
      api.setPose('slashR', Math.min(1, m.t0 / T.step.windup))
      if (m.t0 >= T.step.windup) {
        api.strike(2.8, 130, T.step.punishDmg, 7)
        m.stage = 'done'
        m.t0 = 0
      }
      return false
    }
    b.glow = 0
    return m.t0 > 0.15
  },
  cancel(api) {
    api.boss.hidden = false
    api.boss.alpha = 1
  },
}

const shadowSnare: BossMove = {
  id: 'snare',
  name: 'Shadow Snare',
  phases: [1, 2, 3],
  range: [3, 30],
  cooldown: 7,
  cost: 2,
  weight: 0.9,
  recovery: 0.9,
  score(api) {
    return api.dist > 8 ? 1.6 : 1
  },
  start(api) {
    const b = api.boss
    const m = b.m
    m.count = api.phaseScale(1, 3, 3)
    m.gap = api.phaseScale(0, 0.45, 0.35)
    m.spawned = 0
    m.teles = []
    m.t0 = 0
    sfx('spore', 0.5, 0.6)
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    api.face(api.toPlayer, 5)
    api.setPose('cast', Math.min(1, m.t0 / 0.4))
    b.glow = 0.7
    // spawn a chain of snares that track the player and lock in just before they bite
    while (m.spawned < m.count && m.t0 >= m.spawned * m.gap) {
      const tp = api.player.pos.clone()
      tp.y = api.arena.surfaceY(tp.x, tp.z, tp.y + 0.5) + 0.03
      const tele = api.telegraph('circle', tp, {
        radius: T.snare.radius,
        dur: T.snare.telegraph * api.phaseScale(1, 0.95, 0.8),
        color: '#7a32ff',
        follow: () => {
          const q = (G.player as Any).pos.clone()
          q.y = api.arena.surfaceY(q.x, q.z, q.y + 0.5) + 0.03
          return q
        },
        lockBefore: 0.4,
      })
      m.teles.push({ tele, fired: false })
      m.spawned++
    }
    for (const s of m.teles) {
      if (s.fired || s.tele.t < s.tele.dur) continue
      s.fired = true
      vfx.shockwave(s.tele.pos, UP, T.snare.radius * 1.2, '#7a32ff', 0.4)
      burst(_v.copy(s.tele.pos).addScaledVector(UP, 0.3), { count: 18, color: '#120a2a', color2: '#9a6bff', speed: 6, life: 0.5, size: 0.2, grav: 4, upBias: 1 })
      sfxVar('spike', 0.6, 0.15)
      if (insideTelegraph(s.tele, api.player.pos) && api.player.altitude < 2.5) {
        if (api.hitPlayer(T.snare.dmg, s.tele.pos, 0)) {
          const p = G.player as Any
          if ((p.rootImmuneT || 0) > 0) return false
          p.snaredT = T.snare.root
          p.rootImmuneT = T.snare.root + 1
          if (p.mode === 'flight') p.mode = 'ground'
          useGame.getState().toast('Snared!', 'Dodge out of the dark circles before they close.', 'locked')
        }
      }
    }
    const done = m.spawned >= m.count && m.teles.every((s: Any) => s.fired)
    if (done) b.glow = 0
    return done && m.t0 > 0.2
  },
}

const shadeClone: BossMove = {
  id: 'shades',
  name: 'Shade Clone',
  phases: [2, 3],
  range: [2, 26],
  cooldown: 11,
  cost: 3,
  weight: 1.0,
  recovery: 0.4,
  start(api) {
    const b = api.boss
    const n = T.shades.count[b.phase - 1]
    const p = api.player.pos
    const base = Math.atan2(-api.toPlayer.x, -api.toPlayer.z)
    for (let i = 0; i < n; i++) {
      const a = base + ((i + 1) / (n + 1) - 0.5) * Math.PI * 1.4 + Math.PI
      const pos = new THREE.Vector3(p.x + Math.sin(a) * 5, 0, p.z + Math.cos(a) * 5)
      api.arena.clamp(pos, 0.6)
      pos.y = api.arena.surfaceY(pos.x, pos.z, p.y + 1.5)
      api.spawnShade(pos, i * 0.35)
    }
    sfx('roar', 0.35, 1.8)
  },
  update(api) {
    api.setPose('cast', Math.min(1, api.boss.moveT / 0.4))
    api.face(api.toPlayer, 5)
    return api.boss.moveT > 0.7
  },
}

const aerialAmbush: BossMove = {
  id: 'ambush',
  name: 'Aerial Ambush',
  phases: [1, 2, 3],
  range: [0, 40],
  cooldown: 8,
  cost: 3,
  weight: 0.5,
  recovery: 1.3,
  mobility: true,
  score(api) {
    const b = api.boss
    if (api.player.altitude > 3 || api.player.flying) return 4
    return b.phase === 1 ? 0.2 : 1
  },
  start(api) {
    const m = api.boss.m
    m.stage = 'rise'
    m.t0 = 0
    shadowPuff(api.boss.pos)
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    if (m.stage === 'rise') {
      b.alpha = Math.max(0, 1 - m.t0 / 0.25)
      if (m.t0 >= 0.25) {
        const p = api.player.pos
        const above = new THREE.Vector3(p.x + api.toPlayer.x * -2, Math.max(p.y + 6, api.arena.groundY + 7), p.z + api.toPlayer.z * -2)
        api.teleport(above)
        b.flying = true
        b.alpha = 1
        shadowPuff(b.pos, 0.7)
        m.stage = 'hover'
        m.t0 = 0
      }
      return false
    }
    if (m.stage === 'hover') {
      b.flying = true
      api.setPose('aerial', 1)
      b.glow = 1
      // lock the dive point where the player is, show it on the ground
      if (!m.target || m.t0 < T.ambush.hover - 0.2) {
        m.target = api.player.pos.clone()
        const gy = api.arena.surfaceY(m.target.x, m.target.z, m.target.y + 0.5)
        m.groundTarget = new THREE.Vector3(m.target.x, gy + 0.03, m.target.z)
      }
      if (!m.tele) m.tele = api.telegraph('circle', m.groundTarget, { radius: T.ambush.radius, dur: T.ambush.hover + 0.25, color: '#a24cff', follow: () => m.groundTarget, lockBefore: 0.2 })
      _v.copy(m.target).sub(b.pos).setY(0)
      api.face(_v, 10)
      if (m.t0 >= T.ambush.hover) {
        m.stage = 'dive'
        m.t0 = 0
        m.dir = m.groundTarget.clone().sub(b.pos).normalize()
        sfx('tkThrow', 0.6, 0.6)
      }
      return false
    }
    if (m.stage === 'dive') {
      b.flying = true
      api.setPose('slam', 1)
      b.pos.addScaledVector(m.dir, T.ambush.dive * dt)
      // a flying player along the dive path gets caught too
      if (!m.hit && b.pos.distanceTo(api.player.pos) < 1.8) {
        m.hit = true
        api.hitPlayer(T.ambush.dmg, b.pos, 9)
      }
      const gy = api.arena.surfaceY(b.pos.x, b.pos.z, b.pos.y + 0.5)
      if (b.pos.y <= gy + 0.05 || m.t0 > 1.2) {
        b.pos.y = gy
        b.flying = false
        b.glow = 0
        vfx.shockwave(_v.copy(b.pos).addScaledVector(UP, 0.05), UP, T.ambush.radius * 1.3, '#a24cff', 0.5)
        burst(_v.copy(b.pos), { count: 26, color: '#2a2036', color2: '#9a6bff', kind: 'solid', speed: 7, life: 0.7, size: 0.22, grav: 10, upBias: 0.6 })
        sfx('slam', 0.8)
        cameraFx.shake(0.45)
        _v.copy(api.player.pos).sub(b.pos)
        if (!m.hit && Math.hypot(_v.x, _v.z) < T.ambush.radius && Math.abs(_v.y) < 2.5) api.hitPlayer(T.ambush.dmg, b.pos, 12)
        return true
      }
      return false
    }
    return true
  },
  cancel(api) {
    api.boss.flying = false
    api.boss.alpha = 1
  },
}

const eclipseFall: BossMove = {
  id: 'eclipse',
  name: 'Eclipse Fall',
  phases: [3],
  range: [0, 80],
  cooldown: 24,
  cost: 0,
  weight: 1,
  recovery: 2.6,
  mobility: true,
  ultimate: true,
  score(api) {
    return (api.boss as Any).eclipseArmed ? 12 : 0
  },
  start(api) {
    const b = api.boss
    const m = b.m
    m.stage = 'rise'
    m.t0 = 0
    b.invulnT = 1.2
    ;(b as Any).eclipseArmed = false
    shadowPuff(b.pos, 1.2)
    sfx('roar', 0.9, 0.7)
    if (!(b as Any).eclipseTold) {
      ;(b as Any).eclipseTold = true
      useGame.getState().toast('Eclipse Fall!', 'Stand in a lantern’s light or break line of sight behind cover.', 'boss')
    }
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    if (m.stage === 'rise') {
      b.flying = true
      const c = api.arena.center
      _v.set(c.x, api.arena.groundY + T.eclipse.rise, c.z)
      b.pos.lerp(_v, 1 - Math.exp(-4 * dt))
      api.setPose('ultimate', Math.min(1, m.t0 / 0.8))
      api.arena.setMood('eclipse', Math.min(1, m.t0 / 0.8))
      if (m.t0 >= 0.8) {
        m.stage = 'charge'
        m.t0 = 0
        m.tele = api.telegraph('dome', new THREE.Vector3(c.x, api.arena.groundY + 0.04, c.z), { radius: api.arena.radius, dur: T.eclipse.charge, color: '#3d1a8a' })
      }
      return false
    }
    if (m.stage === 'charge') {
      b.flying = true
      b.invulnT = Math.max(b.invulnT, 0.1)
      b.glow = 1
      api.setPose('ultimate', 1)
      api.arena.setMood('eclipse', 1)
      if (m.t0 >= T.eclipse.charge) {
        // resolve: safe in a light pool or behind cover from the boss
        const p = api.player.pos
        const inLight = api.arena.safeZones.some((z) => Math.hypot(p.x - z.x, p.z - z.z) < z.r) && api.player.altitude < 3
        const hidden = api.arena.blocked(_v.copy(b.pos), _w.copy(p).addScaledVector(UP, 0.6))
        cameraFx.impact(1)
        cameraFx.shake(0.9)
        sfx('shieldBreak', 0.9, 0.5)
        vfx.shockwave(new THREE.Vector3(api.arena.center.x, api.arena.groundY + 0.05, api.arena.center.z), UP, api.arena.radius, '#6a4cff', 0.9)
        if (!inLight && !hidden) api.hitPlayer(T.eclipse.dmg, b.pos, 14)
        else useGame.getState().toast(inLight ? 'The light held.' : 'Hidden from the eclipse.', undefined, 'boss')
        m.stage = 'fall'
        m.t0 = 0
      }
      return false
    }
    if (m.stage === 'fall') {
      b.flying = false
      b.glow = 0
      api.arena.setMood('eclipse', Math.max(0, 1 - m.t0 / 1.2))
      api.setPose('stagger', m.t0)
      return m.t0 > 0.8 && b.pos.y <= api.arena.surfaceY(b.pos.x, b.pos.z, b.pos.y + 0.5) + 0.05
    }
    return true
  },
  cancel(api) {
    api.boss.flying = false
    api.arena.setMood('eclipse', 0)
  },
}

export const REN_BOSS: BossConfig = {
  id: 'ren',
  name: 'Ren Arata',
  title: 'The Shadow Traverse',
  tagline: 'Patient. Precise. Never where you expect.',
  maxHp: T.maxHp,
  maxPosture: T.maxPosture,
  phases: [
    { at: 1, tokenRegen: 1.0, speed: 1, think: [1.0, 1.6] },
    { at: 0.66, tokenRegen: 1.4, speed: 1.1, think: [0.7, 1.2], line: 'Not bad. Let’s see if you can read the shadows.', mood: 'dusk' },
    { at: 0.33, tokenRegen: 1.9, speed: 1.2, think: [0.45, 0.9], line: 'Then watch the light go out.', mood: 'eclipse-ready' },
  ],
  move: { walk: 5.2, strafe: 3.2, turn: 8, gravity: 26 },
  tokens: { max: 6, start: 3 },
  moves: [slashCombo, umbralStrike, shadowStep, shadowSnare, shadeClone, aerialAmbush, eclipseFall],
  defeatLine: '…You read me well. Take it. The shadow is yours now.',
  observe(api, dt) {
    const b = api.boss as Any
    // arm the ultimate a few seconds into phase 3, then on its cooldown
    if (b.phase === 3 && !b.eclipseArmed && (b.cooldowns.eclipse || 0) <= 0) {
      b.eclipseTimer = (b.eclipseTimer ?? T.eclipse.firstDelay) - dt
      if (b.eclipseTimer <= 0) {
        b.eclipseArmed = true
        b.eclipseTimer = 0
      }
    }
  },
  onPhase(api, n) {
    api.arena.setMood(n === 2 ? 'dusk' : 'eclipse-ready', 1)
  },
}
