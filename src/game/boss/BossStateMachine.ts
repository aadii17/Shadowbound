// Reusable boss AI (brief §15): a finite state machine shared by every boss.
// States: intro → observe ⇄ approach → move (attack) → recovery → observe,
// plus defensive, stagger, phase transition and defeat. Attack selection is a
// small utility layer: phase-gated moves with cooldowns, an aggression token
// budget, range fit, situational scores, and a "never the same move three
// times in a row" rule. Bosses supply a config (configs/*.ts) whose moves are
// scripted against the BossApi below.
import * as THREE from 'three'
import { G } from '../world'
import { damagePlayer as damagePlayerJs } from '../combat'
import { makeBody, combatMessage, type CombatBody } from '../combat/targets'
import { combatLog } from '../combat/CombatController'
import { cameraFx } from '../camera/cameraFx'
import { timeFx } from '../combat/timeScale'
import { vfx } from '../render/vfx'
import { burst } from '../fx'
import { sfx, sfxVar } from '../audio'
import { telegraph, clearTelegraphs, insideTelegraph, type Telegraph, type TelegraphKind, type TelegraphOpts } from './telegraphs'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export type BossState = 'intro' | 'observe' | 'approach' | 'move' | 'recovery' | 'defensive' | 'stagger' | 'phase' | 'defeat'

export interface BossArena {
  /** height of the walkable surface under (x, z), searching down from `fromY` */
  surfaceY(x: number, z: number, fromY: number): number
  /** true if static geometry blocks the line between two points */
  blocked(a: THREE.Vector3, b: THREE.Vector3): boolean
  /** keep a point inside the arena and out of solid buildings (mutates) */
  clamp(p: THREE.Vector3, radius: number): void
  /** a spot behind cover from `from`, near `near` */
  coverPoint(from: THREE.Vector3, near: THREE.Vector3): THREE.Vector3 | null
  /** circles that are safe from the ultimate (light pools) */
  safeZones: { x: number; z: number; r: number }[]
  center: THREE.Vector3
  radius: number
  groundY: number
  /** 0..1 darkness for the ultimate / phase moods */
  setMood(name: string, k: number): void
  /** damage destructible cover within r of p; true if any piece broke */
  breakAt?(p: THREE.Vector3, r: number, dmg?: number): boolean
}

export interface BossMove {
  id: string
  name: string
  phases: number[]
  /** preferred distance to the player (m) */
  range: [number, number]
  cooldown: number
  /** aggression tokens spent */
  cost: number
  weight: number
  /** recovery (punish) window after the move, seconds */
  recovery: number
  /** the move closes distance itself: start it from any range */
  mobility?: boolean
  ultimate?: boolean
  /** situational multiplier on the weight */
  score?(api: BossApi): number
  start?(api: BossApi): void
  /** return true when finished */
  update(api: BossApi, dt: number): boolean
  /** cleanup if interrupted */
  cancel?(api: BossApi): void
}

export interface BossPhase {
  /** hp fraction at which this phase begins (1, 0.66, 0.33) */
  at: number
  tokenRegen: number
  speed: number
  /** seconds between decisions [min, max] */
  think: [number, number]
  line?: string
  mood?: string
}

export interface BossConfig {
  id: string
  name: string
  title: string
  tagline: string
  maxHp: number
  maxPosture: number
  phases: BossPhase[]
  move: { walk: number; strafe: number; turn: number; gravity: number }
  tokens: { max: number; start: number }
  /** preferred distance to the player while observing [normal, low on tokens] */
  spacing?: [number, number]
  /** decoy behaviour (Veil Clone style shades) */
  decoy?: { fireEvery: number; volley(api: BossApi, s: Shade): void; life: number; update?(api: BossApi, s: Shade, dt: number): void }
  onShadePopped?(api: BossApi, s: Shade): void
  moves: BossMove[]
  defeatLine: string
  /** called every frame with the api (pattern reading, ambient fx) */
  observe?(api: BossApi, dt: number): void
  onPhase?(api: BossApi, phase: number): void
  /** release anything the boss registered (seals, targets) when it is replaced or the arena closes */
  dispose?(boss: BossEntity): void
}

export interface Hazard {
  id: number
  kind: 'line' | 'circle'
  pos: THREE.Vector3
  dir: THREE.Vector3
  length: number
  width: number
  radius: number
  t: number
  dur: number
  tick: number
  tickT: number
  color: THREE.Color
  onTick?: (api: BossApi) => void
  done: boolean
}

export interface BossShot {
  pos: THREE.Vector3
  prev: THREE.Vector3
  vel: THREE.Vector3
  radius: number
  dmg: number
  life: number
  color: THREE.Color
  onHit?: (api: BossApi) => void
  done: boolean
  /** turn toward the player at this rate (rad/s) */
  homing?: number
  /** hang in place this long before flying (orbs gathering) */
  delay?: number
  kind?: 'petal' | 'orb' | 'fox' | 'crescent'
  /** passes through static geometry (crescent constructs carve through cover) */
  pierce?: boolean
  /** called every flying frame */
  onStep?: (api: BossApi, s: BossShot) => void
}

export interface Shade {
  id: number
  pos: THREE.Vector3
  facing: THREE.Vector3
  t: number
  state: 'appear' | 'aim' | 'lunge' | 'fade'
  /** lunge = Ren's Shade Clone; decoy = a stationary look-alike that fires (Kurohana's Veil Clone) */
  kind: 'lunge' | 'decoy'
  life: number
  fireT: number
  delay: number
  dir: THREE.Vector3
  hit: boolean
  dead: boolean
  tele: Telegraph | null
  slot: number
}

export interface BossEntity {
  cfg: BossConfig
  pos: THREE.Vector3
  vel: THREE.Vector3
  facing: THREE.Vector3
  vUp: number
  flying: boolean
  hp: number
  phase: number
  state: BossState
  stateT: number
  move: BossMove | null
  queued: BossMove | null
  moveT: number
  m: Record<string, Any>
  tokens: number
  cooldowns: Record<string, number>
  history: string[]
  thinkT: number
  invulnT: number
  hidden: boolean
  /** 0 = invisible (shadow step) … 1 */
  alpha: number
  flash: number
  body: CombatBody
  pose: { name: string; t: number }
  glow: number
  shades: Shade[]
  /** persistent ground effects (vine lanes, mist) and boss projectiles */
  hazards: Hazard[]
  shots: BossShot[]
  /** rooted by the player's Wisteria Bind: can't walk */
  rootT: number
  defeated: boolean
  defeatT: number
  intro: boolean
  lineQueue: string | null
}

export interface BossApi {
  boss: BossEntity
  arena: BossArena
  dt: number
  /** player state, refreshed every frame */
  player: { pos: THREE.Vector3; vel: THREE.Vector3; altitude: number; flying: boolean; guarding: boolean; guardTime: number; dead: boolean }
  dist: number
  /** horizontal unit vector boss → player */
  toPlayer: THREE.Vector3
  /** recent player attacks in the last n seconds */
  recentAttacks(seconds: number): number
  face(dir: THREE.Vector3, rate?: number): void
  walkTo(target: THREE.Vector3, speed: number): void
  teleport(to: THREE.Vector3): void
  setPose(name: string, t?: number): void
  telegraph(kind: TelegraphKind, pos: THREE.Vector3, opts?: TelegraphOpts): Telegraph
  /** damage the player if `test` says they are inside; returns true on a landed hit */
  hitPlayer(dmg: number, from: THREE.Vector3, knock: number): boolean
  /** arc strike in front of the boss */
  strike(range: number, arcDeg: number, dmg: number, knock: number): boolean
  spawnShade(pos: THREE.Vector3, delay: number, kind?: 'lunge' | 'decoy'): Shade
  /** persistent ground hazard; onTick runs every 	ick s while the player stands inside */
  hazard(kind: 'line' | 'circle', pos: THREE.Vector3, opts: { dir?: THREE.Vector3; length?: number; width?: number; radius?: number; dur: number; tick?: number; color?: THREE.ColorRepresentation; onTick?: (api: BossApi) => void }): Hazard
  shoot(from: THREE.Vector3, vel: THREE.Vector3, opts?: { radius?: number; dmg?: number; life?: number; color?: THREE.ColorRepresentation; onHit?: (api: BossApi) => void; homing?: number; delay?: number; kind?: 'petal' | 'orb' | 'fox' | 'crescent'; pierce?: boolean; onStep?: (api: BossApi, s: BossShot) => void }): BossShot
  say(line: string): void
  phaseScale(a: number, b: number, c: number): number
}

// combat.js is untyped; its optional source param defaults to null
const damagePlayer = damagePlayerJs as unknown as (amount: number, from: THREE.Vector3 | null, knock?: number, source?: unknown) => boolean
const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)
let shadeId = 1

export function createBoss(cfg: BossConfig, spawn: THREE.Vector3, facing: THREE.Vector3): BossEntity {
  return {
    cfg,
    pos: spawn.clone(),
    vel: new THREE.Vector3(),
    facing: facing.clone().setY(0).normalize(),
    vUp: 0,
    flying: false,
    hp: cfg.maxHp,
    phase: 1,
    state: 'intro',
    stateT: 0,
    move: null,
    queued: null,
    moveT: 0,
    m: {},
    tokens: cfg.tokens.start,
    cooldowns: {},
    history: [],
    thinkT: 1.2,
    invulnT: 0,
    hidden: false,
    alpha: 1,
    flash: 0,
    body: makeBody(cfg.maxPosture, new THREE.Vector3(), true),
    pose: { name: 'intro', t: 0 },
    glow: 0,
    shades: [],
    hazards: [],
    shots: [],
    rootT: 0,
    defeated: false,
    defeatT: 0,
    intro: true,
    lineQueue: null,
  }
}

export class BossStateMachine {
  boss: BossEntity
  arena: BossArena
  api: BossApi
  /** source object handed to damagePlayer so parries reach the boss */
  source: { onParried(): void; pos: THREE.Vector3 }

  constructor(boss: BossEntity, arena: BossArena) {
    this.boss = boss
    this.arena = arena
    const self = this
    this.source = {
      pos: boss.pos,
      onParried() {
        const b = self.boss
        b.body.posture += 40
        b.body.postureCd = 2
        if (b.body.posture >= b.body.maxPosture) {
          b.body.posture = 0
          b.body.brokenT = 2.2
        } else if (b.state === 'move' && b.move && !b.move.ultimate) {
          // a parried swing staggers briefly and opens a short punish window
          self.endMove(true, 0.9)
        }
      },
    }
    this.api = this.makeApi()
  }

  private makeApi(): BossApi {
    const self = this
    const b = this.boss
    const api: BossApi = {
      boss: b,
      arena: this.arena,
      dt: 0,
      player: { pos: new THREE.Vector3(), vel: new THREE.Vector3(), altitude: 0, flying: false, guarding: false, guardTime: 0, dead: false },
      dist: 0,
      toPlayer: new THREE.Vector3(0, 0, 1),
      recentAttacks(seconds) {
        let n = 0
        for (const a of combatLog) if (G.time - a.t <= seconds) n++
        return n
      },
      face(dir, rate = b.cfg.move.turn) {
        _v.copy(dir).setY(0)
        if (_v.lengthSq() < 1e-6) return
        b.facing.lerp(_v.normalize(), 1 - Math.exp(-rate * api.dt)).setY(0).normalize()
      },
      walkTo(target, speed) {
        _v.copy(target).sub(b.pos).setY(0)
        const d = _v.length()
        if (d < 0.05) return
        _v.divideScalar(d)
        // steer around obstacles handled by arena.clamp after the step
        b.vel.copy(_v).multiplyScalar(Math.min(speed, d / Math.max(api.dt, 1e-3)))
        api.face(_v)
      },
      teleport(to) {
        b.pos.copy(to)
        self.arena.clamp(b.pos, 0.6)
        b.vel.set(0, 0, 0)
        b.vUp = 0
      },
      setPose(name, t = 0) {
        b.pose.name = name
        b.pose.t = t
      },
      telegraph(kind, pos, opts) {
        return telegraph(kind, pos, opts)
      },
      hitPlayer(dmg, from, knock) {
        return damagePlayer(Math.round(dmg), from, knock, self.source)
      },
      strike(range, arcDeg, dmg, knock) {
        const p = api.player.pos
        _w.copy(p).sub(b.pos)
        const vert = Math.abs(_w.y)
        _w.y = 0
        const d = _w.length()
        const ok = d < range + 0.4 && vert < 2.2 && (d < 0.6 || _w.normalize().dot(b.facing) > Math.cos(THREE.MathUtils.degToRad(arcDeg / 2)))
        sfxVar('swingHeavy', 0.6, 0.15)
        vfx.spark(_v.copy(b.pos).addScaledVector(UP, 1.1).addScaledVector(b.facing, 1.2), 0.8, '#b9a8ff')
        if (!ok) return false
        return api.hitPlayer(dmg, b.pos, knock)
      },
      hazard(kind, pos, o) {
        const h: Hazard = { id: shadeId++, kind, pos: pos.clone(), dir: (o.dir || new THREE.Vector3(0, 0, 1)).clone().setY(0).normalize(), length: o.length ?? 8, width: o.width ?? 1.6, radius: o.radius ?? 3, t: 0, dur: o.dur, tick: o.tick ?? 1, tickT: 0, color: new THREE.Color(o.color ?? '#9a6bff'), onTick: o.onTick, done: false }
        b.hazards.push(h)
        return h
      },
      shoot(from, vel, o = {}) {
        const s: BossShot = { pos: from.clone(), prev: from.clone(), vel: vel.clone(), radius: o.radius ?? 0.35, dmg: o.dmg ?? 6, life: o.life ?? 3, color: new THREE.Color(o.color ?? '#c8a8ff'), onHit: o.onHit, done: false, homing: o.homing, delay: o.delay, kind: o.kind ?? 'petal', pierce: o.pierce, onStep: o.onStep }
        b.shots.push(s)
        return s
      },
      spawnShade(pos, delay, kind = 'lunge') {
        const s: Shade = { id: shadeId++, pos: pos.clone(), facing: b.facing.clone(), t: 0, state: 'appear', delay, dir: new THREE.Vector3(), hit: false, dead: false, tele: null, slot: b.shades.length % 3, kind, life: b.cfg.decoy?.life ?? 10, fireT: delay + 1.2 }
        b.shades.push(s)
        burst(_v.copy(pos).addScaledVector(UP, 1), { count: 16, color: '#3a2a7a', color2: '#8f7bff', speed: 3, life: 0.6, size: 0.22, grav: -1 })
        sfx('tkGrab', 0.4, 0.7)
        return s
      },
      say(line) {
        b.lineQueue = line
      },
      phaseScale(a, c2, c3) {
        return b.phase === 1 ? a : b.phase === 2 ? c2 : c3
      },
    }
    return api
  }

  setState(s: BossState) {
    this.boss.state = s
    this.boss.stateT = 0
  }

  /** begin the fight after the intro card */
  start() {
    const b = this.boss
    b.intro = false
    this.setState('observe')
    b.thinkT = 0.8
  }

  private enterPhase(n: number) {
    const b = this.boss
    if (b.move) this.endMove(false, 0)
    b.phase = n
    b.invulnT = 2.4
    b.flying = false
    this.setState('phase')
    clearTelegraphs()
    const ph = b.cfg.phases[n - 1]
    if (ph.line) this.api.say(ph.line)
    b.tokens = b.cfg.tokens.max
    this.boss.cfg.onPhase?.(this.api, n)
    combatMessage(n === 2 ? 'PHASE 2' : 'PHASE 3')
    sfx('roar', 0.8, 1.3)
    cameraFx.shake(0.6)
    cameraFx.impact(0.8)
    vfx.shockwave(_v.copy(b.pos).addScaledVector(UP, 0.05), UP, 9, '#6a4cff', 0.8)
    // push the player back
    const p = G.player as Any
    _v.copy(p.pos).sub(b.pos).setY(0)
    if (_v.length() < 7 && _v.lengthSq() > 1e-4) p.vel.addScaledVector(_v.normalize(), 12)
  }

  private endMove(toRecovery: boolean, recovery: number) {
    const b = this.boss
    b.move?.cancel?.(this.api)
    b.move = null
    b.flying = false
    b.hidden = false
    b.alpha = 1
    b.glow = 0
    if (toRecovery) {
      this.setState('recovery')
      b.m.recovery = recovery
    }
  }

  private chooseMove(): BossMove | null {
    const b = this.boss
    const api = this.api
    let best: BossMove | null = null
    let total = 0
    const scored: { m: BossMove; s: number }[] = []
    const last2 = b.history.slice(-2)
    for (const m of b.cfg.moves) {
      if (!m.phases.includes(b.phase)) continue
      if ((b.cooldowns[m.id] || 0) > 0) continue
      if (b.tokens < m.cost) continue
      if (last2.length === 2 && last2[0] === m.id && last2[1] === m.id) continue // never three in a row
      const inRange = api.dist >= m.range[0] && api.dist <= m.range[1]
      const fit = inRange ? 1 : m.mobility ? 0.8 : api.dist < m.range[0] ? 0.15 : 0.45
      const s = m.weight * fit * (m.score ? m.score(api) : 1)
      if (s <= 0.001) continue
      scored.push({ m, s })
      total += s
    }
    if (!scored.length) return null
    // weighted pick, biased toward the best options
    let r = Math.random() * total
    for (const x of scored) {
      r -= x.s
      if (r <= 0) {
        best = x.m
        break
      }
    }
    return best || scored[scored.length - 1].m
  }

  private startMove(m: BossMove) {
    const b = this.boss
    b.move = m
    b.queued = null
    b.moveT = 0
    b.m = {}
    b.tokens -= m.cost
    b.cooldowns[m.id] = m.cooldown
    b.history.push(m.id)
    if (b.history.length > 6) b.history.shift()
    this.setState('move')
    m.start?.(this.api)
  }

  /** player damage into the boss; returns dealt, or -1 when absorbed */
  damage(amount: number, from: THREE.Vector3) {
    const b = this.boss
    if (b.defeated || b.intro || b.invulnT > 0 || b.hidden || b.state === 'phase') return -1
    if (b.state === 'defensive') {
      _v.copy(from).sub(b.pos).setY(0)
      if (_v.lengthSq() < 1e-4 || _v.normalize().dot(b.facing) > 0.2) {
        b.body.posture += amount * 0.6
        sfxVar('hitWeak', 0.6, 0.1)
        return -1
      }
    }
    const mul = b.state === 'recovery' ? 1.3 : b.state === 'stagger' ? 1.5 : 1
    const dealt = Math.max(1, Math.round(amount * mul))
    b.hp = Math.max(0, b.hp - dealt)
    b.flash = 0.15
    return dealt
  }

  update(dt: number) {
    const b = this.boss
    const api = this.api
    const cfg = b.cfg
    api.dt = dt
    const p = G.player as Any
    api.player.pos.copy(p.pos)
    api.player.vel.copy(p.vel)
    api.player.altitude = p.pos.y - this.arena.surfaceY(p.pos.x, p.pos.z, p.pos.y + 0.5)
    api.player.flying = p.mode === 'flight'
    api.player.guardTime = p.guarding ? api.player.guardTime + dt : 0
    api.player.guarding = !!p.guarding
    api.player.dead = !!p.dead
    _v.copy(p.pos).sub(b.pos)
    _v.y = 0
    api.dist = _v.length()
    if (api.dist > 1e-3) api.toPlayer.copy(_v).divideScalar(api.dist)

    b.stateT += dt
    b.flash = Math.max(0, b.flash - dt)
    b.invulnT = Math.max(0, b.invulnT - dt)
    for (const k in b.cooldowns) b.cooldowns[k] = Math.max(0, b.cooldowns[k] - dt)
    const ph = cfg.phases[b.phase - 1]
    b.tokens = Math.min(cfg.tokens.max, b.tokens + ph.tokenRegen * dt)
    b.body.postureCd = Math.max(0, b.body.postureCd - dt)
    if (b.body.postureCd <= 0) b.body.posture = Math.max(0, b.body.posture - 14 * dt)
    b.body.brokenT = Math.max(0, b.body.brokenT - dt)
    b.body.staggerT = 0 // super armour: flinches don't interrupt the boss
    b.vel.set(0, 0, 0)
    b.rootT = Math.max(0, b.rootT - dt)

    // ---- defeat / phase / posture break ----
    if (b.hp <= 0 && !b.defeated) {
      b.defeated = true
      if (b.move) this.endMove(false, 0)
      clearTelegraphs()
      for (const s of b.shades) s.dead = true
      this.setState('defeat')
      api.say(cfg.defeatLine)
      timeFx.slowmo(0.2, 1.4)
      cameraFx.impact(1)
      cameraFx.shake(0.8)
      sfx('shieldBreak', 0.9, 0.8)
    }
    if (!b.defeated) {
      const next = cfg.phases[b.phase]
      if (next && b.hp / cfg.maxHp <= next.at && b.state !== 'phase') this.enterPhase(b.phase + 1)
      else if (b.body.brokenT > 0 && b.state !== 'stagger' && b.state !== 'phase' && !(b.move && b.move.ultimate)) {
        if (b.move) this.endMove(false, 0)
        this.setState('stagger')
        api.setPose('stagger')
      }
    }

    cfg.observe?.(api, dt)

    switch (b.state) {
      case 'intro':
        api.face(api.toPlayer, 4)
        api.setPose('intro', b.stateT)
        break
      case 'observe': {
        // spacing: drift around the player at mid range, use cover when out of tokens
        const sp = cfg.spacing ?? [5.5, 9]
        const want = b.tokens < 1.5 ? sp[1] : sp[0]
        if (b.tokens < 1.5 && b.stateT > 0.6) {
          const cover = this.arena.coverPoint(p.pos, b.pos)
          if (cover) api.walkTo(cover, cfg.move.strafe * ph.speed)
        } else {
          const side = _w.set(-api.toPlayer.z, 0, api.toPlayer.x).multiplyScalar(Math.sin(b.stateT * 0.9) > 0 ? 1 : -1)
          const radial = api.dist > want + 1 ? 1 : api.dist < want - 1.5 ? -1 : 0
          _v.copy(side).multiplyScalar(cfg.move.strafe * 0.6).addScaledVector(api.toPlayer, radial * cfg.move.strafe)
          b.vel.copy(_v).multiplyScalar(ph.speed)
        }
        api.face(api.toPlayer)
        api.setPose(b.vel.lengthSq() > 1 ? 'run' : 'stance')
        b.thinkT -= dt
        if (b.thinkT <= 0 && !api.player.dead) {
          b.thinkT = THREE.MathUtils.lerp(ph.think[0], ph.think[1], Math.random())
          const m = this.chooseMove()
          if (m) {
            const inRange = api.dist >= m.range[0] && api.dist <= m.range[1]
            if (inRange || m.mobility) this.startMove(m)
            else {
              b.queued = m
              this.setState('approach')
            }
          }
        }
        break
      }
      case 'approach': {
        const m = b.queued
        if (!m) {
          this.setState('observe')
          break
        }
        const inRange = api.dist >= m.range[0] && api.dist <= m.range[1]
        if (inRange) this.startMove(m)
        else if (b.stateT > 2.5) {
          // can't get there on foot: fall back to a mobility move (shadow step)
          b.queued = null
          const mob = cfg.moves.find((x) => x.mobility && x.phases.includes(b.phase))
          if (mob) this.startMove(mob)
          else this.setState('observe')
        } else {
          if (api.dist > m.range[1]) api.walkTo(p.pos, cfg.move.walk * ph.speed)
          else b.vel.copy(api.toPlayer).multiplyScalar(-cfg.move.walk * ph.speed)
          api.face(api.toPlayer)
          api.setPose('run')
        }
        break
      }
      case 'move': {
        const m = b.move!
        b.moveT += dt
        if (m.update(api, dt)) {
          const rec = m.recovery * (b.phase === 3 ? 0.85 : 1)
          this.endMove(true, rec)
        }
        break
      }
      case 'recovery':
        api.setPose('recover', b.stateT)
        if (b.stateT >= (b.m.recovery ?? 0.6)) {
          this.setState('observe')
          b.thinkT = Math.min(b.thinkT, 0.3)
        }
        break
      case 'defensive':
        api.face(api.toPlayer, 10)
        api.setPose('guard')
        if (b.stateT > 1.1) {
          this.setState('observe')
          b.thinkT = 0
        }
        break
      case 'stagger':
        api.setPose('stagger', b.stateT)
        if (b.body.brokenT <= 0 && b.stateT > 0.6) this.setState('observe')
        break
      case 'phase':
        api.setPose('phase', b.stateT)
        if (b.stateT > 2.2) {
          this.setState('observe')
          b.thinkT = 0.4
        }
        break
      case 'defeat':
        b.defeatT += dt
        api.setPose('defeat', b.defeatT)
        break
    }

    // defensive reaction to sustained pressure while idle
    if ((b.state === 'observe' || b.state === 'approach') && api.dist < 3 && api.recentAttacks(1.2) >= 2 && b.tokens < 2 && Math.random() < dt * 2.5) {
      this.setState('defensive')
    }

    this.integrate(dt)
    this.updateShades(dt)
    this.updateHazards(dt)
    this.updateShots(dt)
  }

  private updateHazards(dt: number) {
    const b = this.boss
    const p = G.player as Any
    for (const h of b.hazards) {
      h.t += dt
      h.tickT -= dt
      if (h.t >= h.dur) h.done = true
      if (h.done || h.tickT > 0 || !h.onTick) continue
      if (insideTelegraph(h as unknown as Telegraph, p.pos) && this.api.player.altitude < 2.5) {
        h.tickT = h.tick
        h.onTick(this.api)
      }
    }
    for (let i = b.hazards.length - 1; i >= 0; i--) if (b.hazards[i].done) b.hazards.splice(i, 1)
  }

  private updateShots(dt: number) {
    const b = this.boss
    const p = G.player as Any
    for (const s of b.shots) {
      if (s.done) continue
      s.prev.copy(s.pos)
      if (s.delay && s.delay > 0) {
        s.delay -= dt
        continue
      }
      if (s.homing) {
        // steer toward the player at a capped turn rate (dodgeable at close range)
        _w.copy(p.pos).sub(s.pos).normalize()
        const speed = s.vel.length()
        _v.copy(s.vel).divideScalar(speed || 1)
        const ang = Math.acos(THREE.MathUtils.clamp(_v.dot(_w), -1, 1))
        if (ang > 1e-3) _v.lerp(_w, Math.min(1, (s.homing * dt) / ang)).normalize()
        s.vel.copy(_v).multiplyScalar(speed)
      }
      s.pos.addScaledVector(s.vel, dt)
      s.life -= dt
      s.onStep?.(this.api, s)
      _v.copy(p.pos).sub(s.pos)
      if (_v.length() < s.radius + 0.55) {
        s.done = true
        if (damagePlayer(s.dmg, s.prev, 3, this.source)) s.onHit?.(this.api)
        burst(s.pos, { count: 8, color: '#' + s.color.getHexString(), color2: '#ffffff', speed: 3, life: 0.3, size: 0.1 })
      } else if (s.life <= 0 || (!s.pierce && this.arena.blocked(s.prev, s.pos))) {
        s.done = true
        burst(s.pos, { count: 5, color: '#' + s.color.getHexString(), speed: 2, life: 0.25, size: 0.08 })
      }
    }
    for (let i = b.shots.length - 1; i >= 0; i--) if (b.shots[i].done) b.shots.splice(i, 1)
  }

  private integrate(dt: number) {
    const b = this.boss
    if (b.rootT > 0) b.vel.set(0, 0, 0)
    b.pos.addScaledVector(b.vel, dt)
    // keep a little personal space from the player
    const p = G.player as Any
    _v.copy(b.pos).sub(p.pos)
    _v.y = 0
    const d = _v.length()
    if (d < 1.0 && d > 1e-4 && Math.abs(b.pos.y - p.pos.y) < 1.6) b.pos.addScaledVector(_v.divideScalar(d), 1.0 - d)
    this.arena.clamp(b.pos, 0.6)
    const ground = this.arena.surfaceY(b.pos.x, b.pos.z, b.pos.y + 1.2)
    if (b.flying) {
      b.vUp = 0
      if (b.pos.y < ground) b.pos.y = ground
    } else if (b.pos.y > ground + 0.02 || b.vUp > 0) {
      b.vUp -= b.cfg.move.gravity * dt
      b.pos.y += b.vUp * dt
      if (b.pos.y <= ground) {
        b.pos.y = ground
        b.vUp = 0
      }
    } else {
      b.pos.y = ground
      b.vUp = 0
    }
  }

  private updateShades(dt: number) {
    const b = this.boss
    const p = G.player as Any
    for (const s of b.shades) {
      if (s.dead) continue
      s.t += dt
      _v.copy(p.pos).sub(s.pos).setY(0)
      const d = _v.length()
      if (s.kind === 'decoy') {
        // stationary look-alike: faces the player and fires on a rhythm until it expires
        if (d > 1e-3) s.facing.copy(_v).divideScalar(d)
        if (s.state === 'appear' && s.t >= 0.5) s.state = 'aim'
        if (s.state === 'aim') {
          b.cfg.decoy?.update?.(this.api, s, dt)
          s.fireT -= dt
          if (s.fireT <= 0 && b.cfg.decoy) {
            s.fireT = b.cfg.decoy.fireEvery
            b.cfg.decoy.volley(this.api, s)
          }
          if (s.t > s.life) {
            s.state = 'fade'
            s.t = 0
          }
        } else if (s.state === 'fade' && s.t > 0.4) s.dead = true
        continue
      }
      if (s.state === 'appear') {
        if (d > 1e-3) s.facing.copy(_v).divideScalar(d)
        if (s.t >= 0.6 + s.delay) {
          s.state = 'aim'
          s.t = 0
          s.dir.copy(s.facing)
          s.tele = telegraph('line', _w.copy(s.pos).setY(s.pos.y + 0.02), { dir: s.dir, length: Math.min(d + 2.5, 11), width: 1.5, dur: 0.7, color: '#7d5cff' })
        }
      } else if (s.state === 'aim') {
        if (s.t >= 0.7) {
          s.state = 'lunge'
          s.t = 0
          sfxVar('swing', 0.5, 0.2)
        }
      } else if (s.state === 'lunge') {
        s.pos.addScaledVector(s.dir, 22 * dt)
        if (!s.hit && s.pos.distanceTo(p.pos) < 1.4) {
          s.hit = true
          damagePlayer(10, s.pos, 7, this.source)
        }
        if (s.t >= 0.42) {
          s.state = 'fade'
          s.t = 0
        }
      } else if (s.state === 'fade') {
        if (s.t > 0.4) s.dead = true
      }
    }
    for (let i = b.shades.length - 1; i >= 0; i--) if (b.shades[i].dead && b.shades[i].t > 0.4) b.shades.splice(i, 1)
  }

  /** a player hit on a shade pops it */
  popShade(s: Shade) {
    if (s.dead || s.state === 'fade') return
    s.state = 'fade'
    s.t = 0
    if (s.tele) s.tele.done = true
    burst(_v.copy(s.pos).addScaledVector(UP, 1), { count: 22, color: '#2a1f5a', color2: '#b9a8ff', speed: 5, life: 0.6, size: 0.2, grav: -1 })
    sfxVar('enemyDie', 0.5, 0.2)
    this.boss.cfg.onShadePopped?.(this.api, s)
  }
}
