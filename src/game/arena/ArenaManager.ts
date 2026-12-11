// ArenaManager (brief §5, §8): enter an arena from the world, load it on
// demand, run the intro → fight → victory / defeat flow with instant retry,
// return the player to the exact world spot, and drop the arena's resources.
import * as THREE from 'three'
import { G } from '../world'
import { useGame } from '../store'
import { space } from '../space'
import { input } from '../input'
import { playMusic, sfx } from '../audio'
import { clearFx, burst } from '../fx'
import { placePlayer } from '../systems/player'
import { resetPlayerState } from '../flow'
import { registerHittable, combatMessage } from '../combat/targets'
import { registerLockTarget, resetLockOn } from '../camera/lockOn'
import { timeFx } from '../combat/timeScale'
import { vfx } from '../render/vfx'
import { ARENAS, toArena, type ArenaDef } from './arena.config'
import { SHRINE, type ArenaLayout } from './shrine.layout'
import { GARDEN } from './garden.layout'
import { SPIRITWOOD } from './spiritwood.layout'
import { CITADEL, type CoverPiece } from './citadel.layout'
import { BossStateMachine, createBoss, type BossArena, type BossEntity, type Shade } from '../boss/BossStateMachine'
import { updateTelegraphs, clearTelegraphs } from '../boss/telegraphs'
import { REN_BOSS } from '../boss/configs/ren'
import { KUROHANA_BOSS } from '../boss/configs/kurohana'
import { KIRIKO_BOSS } from '../boss/configs/kiriko'
import { KAZUKI_BOSS } from '../boss/configs/kazuki'
import { unlockAbility } from '../progression/LoadoutManager'
import { resetAbilities } from '../abilities/AbilityManager'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any

export type ArenaPhase = 'idle' | 'loading' | 'intro' | 'countdown' | 'fight' | 'victory' | 'defeat'

const BOSSES = { ren: REN_BOSS, kurohana: KUROHANA_BOSS, kiriko: KIRIKO_BOSS, kazuki: KAZUKI_BOSS }
export const LAYOUTS: Record<string, ArenaLayout> = { shrine: SHRINE, garden: GARDEN, spiritwood: SPIRITWOOD, citadel: CITADEL }

/** live mood values the arena component reads (phase / ultimate lighting) */
export const arenaMood = { dusk: 0, eclipseReady: 0, eclipse: 0 }

export const arena = {
  def: null as ArenaDef | null,
  phase: 'idle' as ArenaPhase,
  phaseT: 0,
  sm: null as BossStateMachine | null,
  boss: null as BossEntity | null,
  bossArena: null as BossArena | null,
  fightTime: 0,
  attempts: 0,
  ret: null as null | { pos: THREE.Vector3; facing: THREE.Vector3; fwd: THREE.Vector3; yaw: number; pitch: number },
  unregister: [] as (() => void)[],
  shadeReg: new Map<number, () => void>(),
  hudT: 0,
  lineT: 0,
  /** destructible cover for this attempt (rebuilt on retry); coverVer bumps when a piece breaks */
  cover: [] as (CoverPiece & { id: number; broken: boolean })[],
  coverVer: 0,
}
if (import.meta.env && import.meta.env.DEV) (window as Any).__arena = arena

const _v = new THREE.Vector3()
const _w = new THREE.Vector3()
const DOWN = { x: 0, y: -1, z: 0 }

// ---------------------------------------------------------------- arena queries (Rapier)
function makeBossArena(def: ArenaDef): BossArena {
  const o = def.origin
  const L = LAYOUTS[def.layout]
  const flags = () => {
    const r = (G.phys as Any).rapier
    return r.QueryFilterFlags.EXCLUDE_SENSORS | r.QueryFilterFlags.EXCLUDE_DYNAMIC
  }
  const safe = L.safe.map((l) => ({ x: o.x + l[0], z: o.z + l[2], r: L.safeRadius }))
  return {
    center: o.clone(),
    radius: def.radius,
    groundY: o.y,
    safeZones: safe,
    // shadow pockets (local coords) for arena-specific mechanics (Silent Dusk seals)
    ...({ pockets: (L as Any).pockets || [] } as Any),
    surfaceY(x, z, fromY) {
      const phys = G.phys as Any
      if (!phys.world) return o.y
      const ray = new phys.rapier.Ray({ x, y: fromY, z }, DOWN)
      const hit = phys.world.castRay(ray, 80, true, flags(), undefined, undefined, phys.body || undefined)
      return hit ? fromY - hit.timeOfImpact : o.y
    },
    blocked(a, b) {
      const phys = G.phys as Any
      if (!phys.world) return false
      _v.copy(b).sub(a)
      const len = _v.length()
      if (len < 0.3) return false
      _v.divideScalar(len)
      const ray = new phys.rapier.Ray(a, _v)
      const hit = phys.world.castRay(ray, len, true, flags(), undefined, undefined, phys.body || undefined)
      return !!hit && hit.timeOfImpact < len - 0.4
    },
    clamp(p, r) {
      _v.set(p.x - o.x, 0, p.z - o.z)
      const d = _v.length()
      const lim = def.radius - r
      if (d > lim) {
        p.x = o.x + (_v.x / d) * lim
        p.z = o.z + (_v.z / d) * lim
      }
      // out of the solid buildings unless standing on the roof
      for (const f of L.footprints) {
        const lx = p.x - o.x - f.x
        const lz = p.z - o.z - f.z
        if (Math.abs(lx) < f.hw && Math.abs(lz) < f.hd && p.y < o.y + f.top - 0.4) {
          const px = f.hw - Math.abs(lx)
          const pz = f.hd - Math.abs(lz)
          if (px < pz) p.x += Math.sign(lx || 1) * px
          else p.z += Math.sign(lz || 1) * pz
        }
      }
    },
    coverPoint(from, near) {
      let best: THREE.Vector3 | null = null
      let bd = Infinity
      for (const c of L.cover) {
        const cx = o.x + c.pos[0]
        const cz = o.z + c.pos[2]
        _w.set(cx - from.x, 0, cz - from.z)
        const dl = _w.length()
        if (dl < 5 || dl > 22) continue
        _w.divideScalar(dl)
        const pt = new THREE.Vector3(cx + _w.x * (c.r + 1.3), o.y, cz + _w.z * (c.r + 1.3))
        const d = pt.distanceTo(near)
        if (d < bd) {
          bd = d
          best = pt
        }
      }
      return best
    },
    breakAt(p, r, dmg = 1) {
      let broke = false
      for (const c of arena.cover) {
        if (c.broken) continue
        const dx = o.x + c.pos[0] - p.x
        const dz = o.z + c.pos[2] - p.z
        const reach = r + Math.max(c.size[0], c.size[2]) / 2
        if (dx * dx + dz * dz > reach * reach || p.y > o.y + c.size[1] + 1.5) continue
        c.hp -= dmg
        _w.set(o.x + c.pos[0], o.y + c.pos[1], o.z + c.pos[2])
        burst(_w, { count: 10, color: '#4a4452', color2: '#d6455a', speed: 4, life: 0.5, size: 0.16, grav: 9 })
        if (c.hp <= 0) {
          c.broken = true
          broke = true
          burst(_w, { count: 26, color: '#5a5462', color2: '#8a3a4a', speed: 7, life: 0.9, size: 0.22, grav: 12, upBias: 0.6 })
          vfx.shockwave(_w.setY(o.y + 0.05), _v.set(0, 1, 0), 2.6, '#d6455a', 0.35)
          sfx('shieldBreak', 0.5, 1.4)
        }
      }
      if (broke) arena.coverVer++
      return broke
    },
    setMood(name, k) {
      if (name === 'dusk') arenaMood.dusk = k
      else if (name === 'eclipse-ready') arenaMood.eclipseReady = k
      else if (name === 'eclipse') arenaMood.eclipse = k
    },
  }
}

// ---------------------------------------------------------------- flow
function syncStore(force = false) {
  const b = arena.boss
  const st = useGame.getState() as Any
  if (!b) {
    if (st.arenaHud) useGame.setState({ arenaHud: null })
    return
  }
  const line = arena.lineT > 0 ? b.lineQueue : null
  const hud = {
    phase: arena.phase,
    name: b.cfg.name,
    title: b.cfg.title,
    tagline: b.cfg.tagline,
    arenaName: arena.def?.name,
    hp: Math.ceil(b.hp),
    max: b.cfg.maxHp,
    posture: b.body.posture,
    maxPosture: b.body.maxPosture,
    bossPhase: b.phase,
    notches: b.cfg.phases.slice(1).map((p) => p.at),
    state: b.state,
    broken: b.body.brokenT > 0,
    line,
    fightTime: arena.fightTime,
    attempts: arena.attempts,
    reward: arena.def?.reward,
  }
  const prev = st.arenaHud
  if (force || !prev || prev.hp !== hud.hp || prev.phase !== hud.phase || prev.state !== hud.state || prev.line !== hud.line || Math.abs(prev.posture - hud.posture) > 2 || prev.bossPhase !== hud.bossPhase || prev.broken !== hud.broken) useGame.setState({ arenaHud: hud })
}

function spawnBoss() {
  const def = arena.def!
  if (arena.boss) arena.boss.cfg.dispose?.(arena.boss)
  // destructible cover comes back every attempt
  const L = LAYOUTS[def.layout] as Any
  arena.cover = (L.destructible || []).map((c: CoverPiece, i: number) => ({ ...c, pos: [...c.pos] as CoverPiece['pos'], id: i, broken: false }))
  arena.coverVer++
  for (const u of arena.unregister) u()
  arena.unregister = []
  for (const u of arena.shadeReg.values()) u()
  arena.shadeReg.clear()
  const cfg = BOSSES[def.boss as keyof typeof BOSSES]
  const pos = toArena(def, ...def.bossSpawn)
  const face = toArena(def, ...def.playerSpawn).sub(pos).setY(0).normalize()
  const boss = createBoss(cfg, pos, face)
  arena.boss = boss
  arena.bossArena = makeBossArena(def)
  arena.sm = new BossStateMachine(boss, arena.bossArena)
  const sm = arena.sm
  const center = (out: THREE.Vector3) => out.copy(boss.pos).add(_w.set(0, 1.0, 0))
  arena.unregister.push(
    registerHittable({
      id: 'boss-' + cfg.id,
      kind: 'boss',
      radius: 0.65,
      body: boss.body,
      center,
      alive: () => !boss.defeated && !boss.hidden && !boss.intro,
      takeDamage: (amount, _el, _contact, from) => sm.damage(amount, from),
      // Wisteria Bind: 1.2 s, halved on bosses in phase 3 (brief §7)
      root: (s) => {
        boss.rootT = Math.max(boss.rootT, boss.phase === 3 ? s * 0.5 : s)
      },
    }),
    registerLockTarget({ id: 'boss-' + cfg.id, name: cfg.name, radius: 0.65, point: center, alive: () => !boss.defeated && !boss.intro }),
  )
  ;(G as Any).arenaBoss = {
    echoHit(pos: THREE.Vector3) {
      if (boss.pos.distanceTo(pos) < 7 && sm.damage(40, pos) > 0) {
        boss.body.posture += 30
        boss.body.postureCd = 2
      }
    },
  }
  for (const k in arenaMood) (arenaMood as Any)[k] = 0
}

function placeAtSpawn() {
  const def = arena.def!
  const pos = toArena(def, ...def.playerSpawn)
  const face = toArena(def, ...def.bossSpawn).sub(pos).setY(0).normalize()
  placePlayer(pos, face)
  G.cam.pitch = 0.18
}

/** from the world: save the spot, switch space, mount the arena */
export function enterArena(id: string) {
  const def = ARENAS[id]
  if (!def || arena.phase !== 'idle') return
  const p = G.player as Any
  arena.ret = { pos: p.pos.clone(), facing: p.facing.clone(), fwd: G.cam.fwd.clone(), yaw: G.cam.yaw, pitch: G.cam.pitch }
  arena.def = def
  arena.attempts = 1
  arena.phase = 'loading'
  arena.phaseT = 0
  if (p.mode === 'flight') p.mode = 'ground'
  space.setArena(def.origin.y, toArena(def, ...def.playerSpawn))
  G.frozenT = 999
  input.clear()
  clearFx()
  useGame.setState({ arena: id, prompt: null })
  sfx('unlock', 0.6, 0.8)
}

/** called by the arena component once its colliders exist */
export function arenaReady() {
  if (arena.phase !== 'loading' || !arena.def) return
  placeAtSpawn()
  spawnBoss()
  resetAbilities()
  arena.phase = 'intro'
  arena.phaseT = 0
  arena.fightTime = 0
  G.frozenT = 999
  playMusic('boss')
  syncStore(true)
}

export function skipIntro() {
  if (arena.phase === 'intro' && arena.phaseT > 0.6) {
    arena.phaseT = 99
  }
}

function beginFight() {
  arena.phase = 'fight'
  arena.phaseT = 0
  G.frozenT = 0
  arena.sm?.start()
  combatMessage('FIGHT')
  syncStore(true)
}

/** instant retry: no reload, boss and player reset in place */
export function retryArena() {
  if (!arena.def) return
  resetPlayerState()
  resetAbilities()
  clearTelegraphs()
  clearFx()
  timeFx.clear()
  placeAtSpawn()
  spawnBoss()
  arena.boss!.intro = true
  arena.attempts++
  arena.phase = 'countdown'
  arena.phaseT = 0
  arena.fightTime = 0
  G.frozenT = 999
  input.clear()
  useGame.setState({ screen: 'play' })
  playMusic('boss')
  syncStore(true)
}

/** back to the exact world spot; unmounting the arena disposes its resources */
export function exitArena() {
  if (!arena.def) return
  for (const u of arena.unregister) u()
  arena.unregister = []
  for (const u of arena.shadeReg.values()) u()
  arena.shadeReg.clear()
  clearTelegraphs()
  clearFx()
  timeFx.clear()
  resetLockOn()
  space.setWorld()
  const p = G.player as Any
  const keepHp = p.dead ? null : p.hp
  resetPlayerState()
  if (keepHp != null) p.hp = Math.max(keepHp, p.maxHp * 0.5)
  const r = arena.ret
  if (r) {
    placePlayer(r.pos, r.facing)
    G.cam.fwd.copy(r.fwd)
    G.cam.yaw = r.yaw
    G.cam.pitch = r.pitch
  }
  ;(G as Any).arenaBoss = null
  if (arena.boss) arena.boss.cfg.dispose?.(arena.boss)
  arena.cover = []
  arena.def = null
  arena.boss = null
  arena.sm = null
  arena.phase = 'idle'
  G.frozenT = 0
  G.player.iframes = 1.5
  input.clear()
  for (const k in arenaMood) (arenaMood as Any)[k] = 0
  useGame.setState({ arena: null, arenaHud: null, screen: 'play' })
  playMusic('explore')
}

function syncShades(shades: Shade[]) {
  const sm = arena.sm!
  for (const s of shades) {
    if (s.dead || arena.shadeReg.has(s.id)) continue
    const un = registerHittable({
      id: 'shade-' + s.id,
      kind: 'enemy',
      radius: 0.6,
      center: (out) => out.copy(s.pos).add(_w.set(0, 1.0, 0)),
      alive: () => !s.dead && s.state !== 'fade',
      takeDamage: () => {
        sm.popShade(s)
        return 1
      },
    })
    arena.shadeReg.set(s.id, un)
  }
  for (const [id, un] of arena.shadeReg) {
    const s = shades.find((x) => x.id === id)
    if (!s || s.dead || s.state === 'fade') {
      un()
      arena.shadeReg.delete(id)
    }
  }
}

/** per frame from the game loop while an arena is active */
export function updateArena(dt: number) {
  if (!arena.def || arena.phase === 'loading' || arena.phase === 'idle') return
  const st = useGame.getState() as Any
  const p = G.player as Any
  arena.phaseT += dt
  const b = arena.boss!
  if (arena.phase === 'intro') {
    G.frozenT = 999
    if (arena.phaseT > 5.5) beginFight()
  } else if (arena.phase === 'countdown') {
    G.frozenT = 999
    if (arena.phaseT > 1.1) {
      b.intro = false
      beginFight()
    }
  } else if (arena.phase === 'fight') {
    arena.fightTime += dt
    if (b.defeated && b.defeatT > 2.6) {
      arena.phase = 'victory'
      arena.phaseT = 0
      G.frozenT = 999
      const prog = (st.bossesDefeated || {}) as Record<string, boolean>
      useGame.setState({ bossesDefeated: { ...prog, [b.cfg.id]: true } })
      // permanent reward (saved); auto-slotted if a slot is free
      unlockAbility(arena.def!.reward)
      playMusic('victory')
      sfx('levelup', 0.8)
    } else if (p.dead && p.deadT > 1.4) {
      arena.phase = 'defeat'
      arena.phaseT = 0
    }
  }
  if (arena.sm && (arena.phase === 'fight' || arena.phase === 'intro' || arena.phase === 'countdown' || arena.phase === 'victory')) arena.sm.update(dt)
  updateTelegraphs(dt)
  syncShades(b.shades)
  if (b.lineQueue && arena.lineT <= 0) arena.lineT = 4
  if (arena.lineT > 0) {
    arena.lineT -= dt
    if (arena.lineT <= 0) b.lineQueue = null
  }
  arena.hudT += dt
  if (arena.hudT > 0.08) {
    arena.hudT = 0
    syncStore()
  }
}

/** the boss shadow-step VFX also used by the arena component */
export function arenaPuff(pos: THREE.Vector3) {
  vfx.shockwave(pos, _w.set(0, 1, 0), 1.6, '#6a4cff', 0.35)
}
