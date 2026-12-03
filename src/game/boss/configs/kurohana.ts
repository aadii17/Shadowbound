// Boss 02 — Kurohana Ren, illusionist and battlefield controller (brief §7, REF-02).
// Elegant, deceptive, tactical: creates misleading targets, closes movement
// lanes with vines, keeps ranged pressure, punishes players who chase illusions.
// Ability family "Wisteria Veil": Wisteria Bind, Petal Volley, Veil Clone,
// Sensory Blur; ultimate "Hanging Garden". Tunables at the top.
import * as THREE from 'three'
import { G } from '../../world'
import { useGame } from '../../store'
import { sfx, sfxVar } from '../../audio'
import { burst } from '../../fx'
import { vfx } from '../../render/vfx'
import { cameraFx } from '../../camera/cameraFx'
import { insideTelegraph } from '../telegraphs'
import type { BossApi, BossConfig, BossMove, Shade } from '../BossStateMachine'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export const KUROHANA_TUNING = {
  maxHp: 1150,
  maxPosture: 120,
  lash: { dmg: 9, range: 2.8, arc: 150, times: [0.45, 0.8] },
  step: { min: 10, max: 14 },
  volley: { dmg: 7, speed: 15, count: [5, 7, 7], spread: 0.75, windup: 0.55, volleys: [1, 1, 2] },
  bind: { lanes: [2, 3, 3], telegraph: 0.9, life: 5, dmg: 6, root: 0.8, length: 14, width: 1.5 },
  clone: { count: [2, 3, 3], fireEvery: 2.4, life: 9, decoyDmg: 4, punishRoot: 0.8, punishDmg: 6 },
  blur: { radius: 5, telegraph: 0.8, life: 5, slow: 0.65 },
  garden: { rise: 8, waves: 3, perWave: 8, pillarR: 2.2, pillarDmg: 14, finale: 3.2, finaleDmg: 30, firstDelay: 4 },
}
const T = KUROHANA_TUNING
const UP = new THREE.Vector3(0, 1, 0)
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const LILAC = '#b89cff'
const VIOLET = '#6b4fd7'

function petalPuff(pos: THREE.Vector3, k = 1) {
  burst(_v.copy(pos).addScaledVector(UP, 1), { count: Math.round(22 * k), color: '#e6e0f3', color2: LILAC, speed: 3.5 * k, life: 0.7, size: 0.16, grav: -0.6, upBias: 0.4 })
  vfx.shockwave(_w.copy(pos).addScaledVector(UP, 0.04), UP, 1.6 * k, LILAC, 0.35)
}

function root(api: BossApi, seconds: number, dmg: number, from: THREE.Vector3) {
  if (api.hitPlayer(dmg, from, 0)) {
    const p = G.player as Any
    // brief immunity after each root so lanes / decoys / pillars can't chain-lock the player
    if ((p.rootImmuneT || 0) > 0) return
    p.snaredT = Math.max(p.snaredT || 0, seconds)
    p.rootImmuneT = seconds + 1
    if (p.mode === 'flight') p.mode = 'ground'
  }
}

/** fan of petals from `from` toward the player */
function petalFan(api: BossApi, from: THREE.Vector3, count: number, dmg: number, spread: number, speed: number) {
  const p = api.player.pos
  _v.copy(p).add(_w.set(0, 0.2, 0)).sub(from)
  const base = Math.atan2(_v.x, _v.z)
  const flat = Math.hypot(_v.x, _v.z)
  const pitch = Math.atan2(_v.y, Math.max(flat, 0.1))
  for (let i = 0; i < count; i++) {
    const a = base + (count === 1 ? 0 : (i / (count - 1) - 0.5) * spread)
    const vel = new THREE.Vector3(Math.sin(a) * Math.cos(pitch), Math.sin(pitch), Math.cos(a) * Math.cos(pitch)).multiplyScalar(speed)
    api.shoot(from, vel, { radius: 0.32, dmg, life: 2.6, color: i % 2 ? LILAC : '#f0eaff' })
  }
  sfxVar('spore', 0.45, 0.3)
}

// ---------------------------------------------------------------- moves
const lash: BossMove = {
  id: 'lash',
  name: 'Wisteria Lash',
  phases: [1, 2, 3],
  range: [0, 3.2],
  cooldown: 2.6,
  cost: 1,
  weight: 1.0,
  recovery: 0.6,
  score(api) {
    return api.dist < 3.2 ? 3 : 0.3
  },
  update(api) {
    const b = api.boss
    const m = b.m
    m.i = m.i ?? 0
    api.face(api.toPlayer, 8)
    const t = b.moveT * api.phaseScale(1, 1.1, 1.2)
    const next = T.lash.times[m.i]
    if (next !== undefined) {
      const lead = next - t
      b.glow = lead < 0.22 ? 1 : 0.3
      api.setPose(m.i === 0 ? 'slashR' : 'slashL', Math.max(0, 1 - lead / 0.3))
      if (lead <= 0.22 && !m['c' + m.i]) {
        m['c' + m.i] = true
        sfx('ui', 0.4, 2.4) // parry cue
      }
      if (t >= next) {
        api.strike(T.lash.range, T.lash.arc, T.lash.dmg, 7)
        m.i++
      }
    }
    return t >= T.lash.times[T.lash.times.length - 1] + 0.3
  },
}

const petalStep: BossMove = {
  id: 'pstep',
  name: 'Petal Step',
  phases: [1, 2, 3],
  range: [0, 60],
  cooldown: 5,
  cost: 1,
  weight: 0.4,
  recovery: 0.5,
  mobility: true,
  score(api) {
    // keeps her distance: retreats when the player closes in, repositions when sight is blocked
    let s = api.dist < 4.5 ? 2.5 : 0.15
    if (api.arena.blocked(_v.copy(api.boss.pos).addScaledVector(UP, 1.2), _w.copy(api.player.pos).addScaledVector(UP, 0.5))) s *= 3
    return s
  },
  start(api) {
    const m = api.boss.m
    m.stage = 'sink'
    m.t0 = 0
    petalPuff(api.boss.pos)
    sfx('tkGrab', 0.45, 1.2)
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    if (m.stage === 'sink') {
      b.alpha = Math.max(0, 1 - m.t0 / 0.28)
      if (m.t0 >= 0.28) {
        b.hidden = true
        // land 10–14 m from the player, on the far side from where they came
        const away = api.toPlayer.clone().negate()
        const a = Math.atan2(away.x, away.z) + (Math.random() - 0.5) * 1.6
        const r = T.step.min + Math.random() * (T.step.max - T.step.min)
        const p = api.player.pos
        m.dest = new THREE.Vector3(p.x - Math.sin(a) * r * -1, 0, p.z - Math.cos(a) * r * -1)
        api.arena.clamp(m.dest, 0.6)
        m.dest.y = api.arena.surfaceY(m.dest.x, m.dest.z, api.arena.groundY + 20)
        api.telegraph('circle', m.dest.clone().setY(m.dest.y + 0.03), { radius: 1.1, dur: 0.3, color: LILAC, cue: false })
        m.stage = 'travel'
        m.t0 = 0
      }
      return false
    }
    if (m.stage === 'travel') {
      if (m.t0 >= 0.3) {
        api.teleport(m.dest)
        b.hidden = false
        b.alpha = 1
        petalPuff(b.pos, 0.8)
        api.face(api.toPlayer, 40)
        return true
      }
      return false
    }
    return true
  },
  cancel(api) {
    api.boss.hidden = false
    api.boss.alpha = 1
  },
}

const petalVolley: BossMove = {
  id: 'volley',
  name: 'Petal Volley',
  phases: [1, 2, 3],
  range: [5, 32],
  cooldown: 3.0,
  cost: 2,
  weight: 1.4,
  recovery: 0.6,
  start(api) {
    api.boss.m.fired = 0
  },
  update(api) {
    const b = api.boss
    const m = b.m
    const volleys = T.volley.volleys[b.phase - 1]
    api.face(api.toPlayer, 7)
    api.setPose('cast', Math.min(1, b.moveT / T.volley.windup))
    b.glow = 0.8
    // each volley: readable wind-up (glow + rising cue) then the fan
    const at = T.volley.windup + m.fired * 0.75
    if (m.fired < volleys && b.moveT >= at - 0.3 && !m['cue' + m.fired]) {
      m['cue' + m.fired] = true
      sfx('tkGrab', 0.35, 2)
    }
    if (m.fired < volleys && b.moveT >= at) {
      const from = _v.copy(b.pos).addScaledVector(UP, 1.3).addScaledVector(b.facing, 0.5).clone()
      petalFan(api, from, T.volley.count[b.phase - 1], T.volley.dmg, T.volley.spread * (m.fired % 2 ? 1.25 : 1), T.volley.speed)
      m.fired++
    }
    if (m.fired >= volleys) b.glow = 0
    return m.fired >= volleys && b.moveT >= at + 0.2
  },
}

const wisteriaBind: BossMove = {
  id: 'bind',
  name: 'Wisteria Bind',
  phases: [1, 2, 3],
  range: [3, 30],
  cooldown: 9,
  cost: 2,
  weight: 1.0,
  recovery: 0.7,
  score(api) {
    return api.player.vel.lengthSq() > 4 ? 1.6 : 1 // a moving player gets lanes cut off ahead
  },
  start(api) {
    const b = api.boss
    const m = b.m
    const p = api.player.pos
    const n = T.bind.lanes[b.phase - 1]
    // lanes across the player's path: perpendicular to their motion (or to the boss line)
    const along = api.player.vel.lengthSq() > 1 ? api.player.vel.clone().setY(0).normalize() : api.toPlayer.clone()
    const across = new THREE.Vector3(-along.z, 0, along.x)
    m.lanes = []
    for (let i = 0; i < n; i++) {
      const offset = (i - (n - 1) / 2) * 4 + 2.5
      const centre = p.clone().addScaledVector(along, offset)
      const start = centre.clone().addScaledVector(across, -T.bind.length / 2)
      start.y = api.arena.surfaceY(start.x, start.z, p.y + 1) + 0.03
      const tele = api.telegraph('line', start, { dir: across, length: T.bind.length, width: T.bind.width, dur: T.bind.telegraph, color: VIOLET })
      m.lanes.push({ tele, start, made: false })
    }
    sfx('spore', 0.5, 0.5)
  },
  update(api) {
    const b = api.boss
    const m = b.m
    api.setPose('cast', Math.min(1, b.moveT / 0.4))
    api.face(api.toPlayer, 5)
    for (const l of m.lanes) {
      if (l.made || b.moveT < T.bind.telegraph) continue
      l.made = true
      // vines rise; crossing them roots and nicks you every second
      api.hazard('line', l.start, {
        dir: l.tele.dir,
        length: T.bind.length,
        width: T.bind.width,
        dur: T.bind.life,
        tick: 1,
        color: '#5a3fa8',
        onTick: (a) => {
          root(a, T.bind.root, T.bind.dmg, l.start)
          useGame.getState().toast('Bound by wisteria', 'Vines close the lane — go around, or fly over.', 'locked')
        },
      })
      burst(_v.copy(l.start).addScaledVector(l.tele.dir, T.bind.length / 2), { count: 20, color: '#3a2a6a', color2: LILAC, speed: 4, life: 0.6, size: 0.18, upBias: 0.8, grav: 3 })
      // anyone standing in the lane as it rises is caught at once
      if (insideTelegraph(l.tele, api.player.pos) && api.player.altitude < 2.5) root(api, T.bind.root, T.bind.dmg, l.start)
    }
    return b.moveT >= T.bind.telegraph + 0.3
  },
}

const veilClone: BossMove = {
  id: 'veil',
  name: 'Veil Clone',
  phases: [1, 2, 3],
  range: [3, 30],
  cooldown: 14,
  cost: 3,
  weight: 0.9,
  recovery: 0.4,
  start(api) {
    const b = api.boss
    const n = T.clone.count[b.phase - 1]
    const p = api.player.pos
    const m = b.m
    m.spots = []
    for (let i = 0; i < n; i++) {
      const a = Math.atan2(b.pos.x - p.x, b.pos.z - p.z) + ((i + 1) / (n + 1) - 0.5) * Math.PI * 1.5
      const r = 9 + Math.random() * 3
      const pos = new THREE.Vector3(p.x + Math.sin(a) * r, 0, p.z + Math.cos(a) * r)
      api.arena.clamp(pos, 0.6)
      pos.y = api.arena.surfaceY(pos.x, pos.z, api.arena.groundY + 20)
      api.spawnShade(pos, i * 0.15, 'decoy')
      m.spots.push(pos)
    }
    petalPuff(b.pos, 1.2)
    sfx('tkGrab', 0.5, 0.8)
    m.swapped = false
  },
  update(api) {
    const b = api.boss
    const m = b.m
    api.setPose('cast', Math.min(1, b.moveT / 0.4))
    // trade places with one of the copies so the player loses track of the real one
    if (!m.swapped && b.moveT > 0.6 && b.shades.length) {
      m.swapped = true
      const decoys = b.shades.filter((s) => s.kind === 'decoy' && !s.dead)
      const s = decoys[Math.floor(Math.random() * decoys.length)]
      if (s) {
        const tmp = b.pos.clone()
        api.teleport(s.pos)
        s.pos.copy(tmp)
        petalPuff(tmp, 0.6)
        petalPuff(b.pos, 0.6)
      }
    }
    return b.moveT > 0.9
  },
}

const sensoryBlur: BossMove = {
  id: 'blur',
  name: 'Sensory Blur',
  phases: [2, 3],
  range: [2, 30],
  cooldown: 12,
  cost: 2,
  weight: 0.9,
  recovery: 0.6,
  start(api) {
    const p = api.player.pos.clone()
    p.y = api.arena.surfaceY(p.x, p.z, p.y + 0.5) + 0.03
    api.boss.m.at = p
    api.boss.m.made = false
    api.telegraph('circle', p, { radius: T.blur.radius, dur: T.blur.telegraph, color: '#d9c8ff' })
  },
  update(api) {
    const b = api.boss
    const m = b.m
    api.setPose('cast', Math.min(1, b.moveT / 0.4))
    if (!m.made && b.moveT >= T.blur.telegraph) {
      m.made = true
      api.hazard('circle', m.at, {
        radius: T.blur.radius,
        dur: T.blur.life,
        tick: 0.25,
        color: '#b8a8e8',
        onTick: () => {
          // slowed and dazed inside the mist; telegraphs stay sharp (HUD overlay only softens the edges)
          const p = G.player as Any
          p.slowT = Math.max(p.slowT || 0, 0.4)
          p.blurT = Math.max(p.blurT || 0, 0.45)
        },
      })
      burst(_v.copy(m.at).addScaledVector(UP, 0.6), { count: 26, color: '#d9c8ff', color2: '#ffffff', speed: 3, life: 1.1, size: 0.16, grav: -0.4 })
      sfx('spore', 0.5, 0.4)
    }
    return b.moveT >= T.blur.telegraph + 0.3
  },
}

const hangingGarden: BossMove = {
  id: 'garden',
  name: 'Hanging Garden',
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
    b.m.stage = 'rise'
    b.m.t0 = 0
    b.m.wave = 0
    petalPuff(b.pos, 1.3)
    sfx('roar', 0.7, 1.4)
    if (!b.ultTold) {
      b.ultTold = true
      useGame.getState().toast('Hanging Garden!', 'Dodge the falling wisteria — then stand on a white blossom pad.', 'boss')
    }
  },
  update(api, dt) {
    const b = api.boss
    const m = b.m
    m.t0 += dt
    const c = api.arena.center
    if (m.stage === 'rise') {
      b.flying = true
      _v.set(c.x, api.arena.groundY + T.garden.rise, c.z)
      b.pos.lerp(_v, 1 - Math.exp(-4 * dt))
      api.setPose('ultimate', Math.min(1, m.t0 / 0.8))
      api.arena.setMood('eclipse', Math.min(1, m.t0 / 0.8))
      if (m.t0 >= 0.9) {
        m.stage = 'waves'
        m.t0 = 0
      }
      return false
    }
    if (m.stage === 'waves') {
      b.flying = true
      b.invulnT = Math.max(b.invulnT, 0.1)
      b.glow = 1
      api.setPose('ultimate', 1)
      // falling wisteria pillars in staggered rings around the player
      if (m.wave < T.garden.waves && m.t0 >= m.wave * 0.9) {
        const p = api.player.pos
        const k = T.garden.perWave
        const pillars: Any[] = []
        for (let i = 0; i < k; i++) {
          const a = (i / k) * Math.PI * 2 + m.wave * 0.4
          const r = i % 2 ? 4.5 : 0.5 + m.wave * 1.6
          const pos = new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r)
          api.arena.clamp(pos, 1)
          pos.y = api.arena.surfaceY(pos.x, pos.z, api.arena.groundY + 20) + 0.03
          pillars.push(api.telegraph('circle', pos, { radius: T.garden.pillarR, dur: 0.95, color: LILAC, cue: i === 0 }))
        }
        m['w' + m.wave] = pillars
        m.wave++
      }
      for (let w = 0; w < m.wave; w++) {
        const list = m['w' + w]
        if (!list || list.fired) continue
        if (list[0].t >= list[0].dur) {
          list.fired = true
          for (const tl of list) {
            burst(_v.copy(tl.pos).addScaledVector(UP, 0.4), { count: 10, color: '#7a5cc8', color2: '#f0eaff', speed: 4, life: 0.5, size: 0.18, grav: 6, upBias: 1 })
            if (insideTelegraph(tl, api.player.pos) && api.player.altitude < 3) root(api, 0.6, T.garden.pillarDmg, tl.pos)
          }
          sfxVar('spike', 0.6, 0.2)
          cameraFx.shake(0.2)
        }
      }
      if (m.wave >= T.garden.waves && m.t0 >= T.garden.waves * 0.9 + 0.4) {
        m.stage = 'finale'
        m.t0 = 0
        api.telegraph('dome', new THREE.Vector3(c.x, api.arena.groundY + 0.04, c.z), { radius: api.arena.radius, dur: T.garden.finale, color: '#4b2f9a' })
      }
      return false
    }
    if (m.stage === 'finale') {
      b.flying = true
      api.arena.setMood('eclipse', 1)
      if (m.t0 >= T.garden.finale) {
        const p = api.player.pos
        const onPad = api.arena.safeZones.some((z) => Math.hypot(p.x - z.x, p.z - z.z) < z.r) && api.player.altitude < 3
        cameraFx.impact(1)
        cameraFx.shake(0.8)
        sfx('shieldBreak', 0.8, 0.7)
        vfx.shockwave(new THREE.Vector3(c.x, api.arena.groundY + 0.05, c.z), UP, api.arena.radius, LILAC, 0.9)
        if (onPad) useGame.getState().toast('The blossom held.', undefined, 'boss')
        else root(api, 1.2, T.garden.finaleDmg, b.pos)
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

export const KUROHANA_BOSS: BossConfig = {
  id: 'kurohana',
  name: 'Kurohana Ren',
  title: 'The Wisteria Veil',
  tagline: 'Elegant. Deceptive. Every path is hers.',
  maxHp: T.maxHp,
  maxPosture: T.maxPosture,
  phases: [
    { at: 1, tokenRegen: 1.1, speed: 1, think: [0.9, 1.5] },
    { at: 0.66, tokenRegen: 1.5, speed: 1.1, think: [0.7, 1.1], line: 'You keep chasing petals. Shall I give you more?', mood: 'dusk' },
    { at: 0.33, tokenRegen: 1.9, speed: 1.15, think: [0.45, 0.85], line: 'Then let the garden decide.', mood: 'eclipse-ready' },
  ],
  move: { walk: 4.6, strafe: 3.6, turn: 8, gravity: 26 },
  tokens: { max: 6, start: 3 },
  // ranged controller: keeps 10–13 m away
  spacing: [8, 12],
  moves: [lash, petalStep, petalVolley, wisteriaBind, veilClone, sensoryBlur, hangingGarden],
  defeatLine: '…Beautiful. You saw through every veil. Take the bind — use it gently.',
  decoy: {
    fireEvery: T.clone.fireEvery,
    life: T.clone.life,
    volley(api: BossApi, s: Shade) {
      petalFan(api, _v.copy(s.pos).addScaledVector(UP, 1.3).clone(), 3, T.clone.decoyDmg, 0.5, T.volley.speed * 0.9)
    },
  },
  // chasing an illusion is punished: it bursts and binds you
  onShadePopped(api: BossApi, s: Shade) {
    if (s.kind !== 'decoy') return
    // live player position (the api snapshot is from the start of the frame)
    if ((G.player as Any).pos.distanceTo(s.pos) < 3.2) root(api, T.clone.punishRoot, T.clone.punishDmg, s.pos)
    burst(_v.copy(s.pos).addScaledVector(UP, 1), { count: 26, color: '#e6e0f3', color2: LILAC, speed: 5, life: 0.7, size: 0.16, grav: -0.5 })
  },
  observe(api, dt) {
    const b = api.boss as Any
    if (b.phase === 3 && !b.ultArmed && (b.cooldowns.garden || 0) <= 0) {
      b.ultTimer = (b.ultTimer ?? T.garden.firstDelay) - dt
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

/** appearance applied to the shared rig for Kurohana (REF-02 palette); placeholder for her own model */
export const KUROHANA_LOOK = {
  name: 'Kurohana Ren',
  body: { build: 'slim', height: 0.94 },
  face: { skin: '#ead9d0', brows: 'soft', mark: 'mole' },
  hair: { style: 'long', base: '#1a1f2e', highlight: '#6b4fd7' },
  eyes: { shape: 'sharp', iris: '#9a8fb6', highlight: 'double', glow: false },
  outfit: { style: 'haori', coat: '#0b0d17', overlay: '#e6e0f3', trim: '#6b4fd7', pants: '#2e2a45', boots: '#121218', gloves: '#141420' },
  accessories: { earCuff: false, mask: false, ornament: true, foxEars: false, charm: true, back: 'none' },
  aura: { color: '#b89cff', fx: 'none' },
}
