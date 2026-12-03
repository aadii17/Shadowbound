import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { G } from '../game/world'
import { POWERS, POWER_ORDER, xpForLevel } from '../game/data'
import { PowerIcon } from './icons'

function Bar({ value, max, kind, label }) {
  const pct = Math.max(0, Math.min(1, value / max)) * 100
  return (
    <div className={`bar bar-${kind}`}>
      <div className="bar-ghost" style={{ width: pct + '%' }} />
      <div className="bar-fill" style={{ width: pct + '%' }} />
      <span className="bar-label">
        {label} {Math.ceil(value)} / {Math.round(max)}
      </span>
    </div>
  )
}

function Stats() {
  const hud = useGame((s) => s.hud)
  const level = useGame((s) => s.level)
  const xp = useGame((s) => s.xp)
  const sp = useGame((s) => s.skillPoints)
  const potions = useGame((s) => s.potions)
  const next = xpForLevel(level)
  return (
    <div className="hud-stats">
      <div className="lvl-badge">
        <span className="lvl-num">{level}</span>
        <svg className="lvl-ring" viewBox="0 0 44 44">
          <circle cx="22" cy="22" r="19" className="lvl-track" />
          <circle cx="22" cy="22" r="19" className="lvl-xp" strokeDasharray={`${(xp / next) * 119.4} 200`} />
        </svg>
      </div>
      <div className="bars">
        <Bar value={hud.hp} max={hud.maxHp} kind="hp" label="" />
        <Bar value={hud.energy} max={hud.maxEnergy} kind="en" label="" />
        {(hud.flying || (hud.flight ?? 100) < (hud.flightMax ?? 100) - 0.5) && (
          <div className={`flight-meter ${hud.flying ? 'on' : ''}`} title="Flight energy (F to fly)">
            <Bar value={hud.flight ?? 100} max={hud.flightMax ?? 100} kind="fl" label="" />
          </div>
        )}
        <div className="sub-row">
          <span className="xp-text">
            XP {xp} / {next}
          </span>
          {sp > 0 && <span className="sp-chip">{sp} Echo Point{sp > 1 ? 's' : ''} · Esc → Abilities</span>}
          <span className="potion-chip" title="H to drink">
            <PowerIcon name="potion" size={16} /> {potions} <kbd>H</kbd>
          </span>
        </div>
      </div>
    </div>
  )
}

function Abilities() {
  const powers = useGame((s) => s.powers)
  const equipped = useGame((s) => s.equipped)
  const hud = useGame((s) => s.hud)
  const echo = hud.echo || 0
  return (
    <div className="hud-abilities">
      <div className="slots">
        {POWER_ORDER.map((p, i) => {
          const owned = powers[p]
          const cd = hud.cd?.[p] || 0
          const eq = equipped === p
          return (
            <div key={p} className={`slot ${owned ? 'owned' : 'locked'} ${eq ? 'equipped' : ''}`} style={{ '--c': POWERS[p].color }} title={POWERS[p].name}>
              <div className="slot-icon">{owned ? <PowerIcon name={p} /> : <PowerIcon name="lock" />}</div>
              {cd > 0 && <div className="slot-cd" style={{ '--p': cd * 100 + '%' }} />}
              <span className="slot-key">{i + 1}</span>
              {eq && <span className="slot-name">{POWERS[p].name}</span>}
            </div>
          )
        })}
      </div>
      <div className={`echo-orb ${echo >= 100 ? 'ready' : ''}`} title="Echo Burst (R)">
        <div className="echo-fill" style={{ height: echo + '%' }} />
        <PowerIcon name="echo" size={26} />
        <span className="slot-key">R</span>
      </div>
      <div className="hint-line">
        <kbd>Drag</kbd> look · <kbd>RMB</kbd> power · <kbd>Q</kbd> switch · <kbd>F</kbd> {hud.flying ? <>land · <kbd>Space/V</kbd> up/down · tap <kbd>Shift</kbd> dash</> : 'fly'} {hud.holding ? <> · <kbd>LMB</kbd> throw · <kbd>Wheel</kbd> distance · <kbd>R/V</kbd> height</> : null}
      </div>
    </div>
  )
}

function Compass() {
  const c = useGame((s) => s.compass)
  const area = useGame((s) => s.area)
  const region = useGame((s) => s.region)
  return (
    <div className="hud-compass">
      <div className="region">
        <div className="region-name">{region}</div>
        {area && <div className="area-name">{area}</div>}
      </div>
      <div className="compass">
        <div className="compass-ring" />
        <div className="compass-n" style={{ transform: `rotate(${c.north}rad) translateY(-38px) rotate(${-c.north}rad)` }}>
          N
        </div>
        {c.has && (
          <div className="compass-obj" style={{ transform: `rotate(${c.angle}rad)` }}>
            <div className="compass-arrow" />
          </div>
        )}
        <div className="compass-dot" />
      </div>
      <div className="objective">
        <span className="obj-diamond">◆</span> {c.label}
        {c.has && <span className="obj-dist"> · {c.dist}m</span>}
      </div>
    </div>
  )
}

function BossBar() {
  const b = useGame((s) => s.boss)
  if (!b) return null
  const pct = (b.hp / b.max) * 100
  return (
    <div className="boss-bar">
      <div className="boss-name">
        {b.name} <span className="boss-phase">{'◆'.repeat(b.phase)}{'◇'.repeat(3 - b.phase)}</span>
      </div>
      <div className="boss-track">
        <div className="boss-ghost" style={{ width: pct + '%' }} />
        <div className={`boss-fill ${b.exposed ? 'exposed' : ''}`} style={{ width: pct + '%' }} />
        <div className="boss-mark" style={{ left: '60%' }} />
        <div className="boss-mark" style={{ left: '25%' }} />
      </div>
      <div className="boss-status">{b.exposed ? 'HEART EXPOSED, STRIKE!' : b.shield ? 'Root shield: burn the anchors' : 'Bark armour: hurl a Heartstone'}</div>
    </div>
  )
}

function BossTitle() {
  const t = useGame((s) => s.bossTitle)
  if (!t) return null
  return (
    <div className="boss-title">
      <div className="bt-sub">{t.sub}</div>
      <div className="bt-name">{t.name}</div>
    </div>
  )
}

function Prompt() {
  const p = useGame((s) => s.prompt)
  const dialog = useGame((s) => s.dialog)
  if (!p || dialog) return null
  return (
    <div className="prompt">
      <kbd>E</kbd> {p}
    </div>
  )
}

function Toasts() {
  const toasts = useGame((s) => s.toasts)
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          <div className="toast-text">{t.text}</div>
          {t.sub && <div className="toast-sub">{t.sub}</div>}
        </div>
      ))}
    </div>
  )
}

export function Dialog() {
  const d = useGame((s) => s.dialog)
  const close = useGame((s) => s.closeDialog)
  if (!d) return null
  return (
    <div className="dialog-wrap" onMouseDown={(e) => e.stopPropagation()}>
      <div className="dialog">
        <div className="dialog-title">{d.title}</div>
        <div className="dialog-text">
          {d.text.split('\n').map((l, i) => (
            <p key={i}>{l || ' '}</p>
          ))}
        </div>
        <button className="btn small" onClick={close}>
          Continue <kbd>E</kbd>
        </button>
      </div>
    </div>
  )
}

/** floating damage numbers projected from world space */
function DamageNumbers() {
  const root = useRef()
  useEffect(() => {
    let raf
    const nodes = new Map()
    const v = new THREE.Vector3()
    let last = performance.now()
    const loop = (now) => {
      raf = requestAnimationFrame(loop)
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const cam = G.camera
      const el = root.current
      if (!cam || !el) return
      const paused = useGame.getState().paused
      const alive = new Set()
      for (let i = G.dmgEvents.length - 1; i >= 0; i--) {
        const e = G.dmgEvents[i]
        if (!paused) e.t += dt
        if (e.t > 1.1) {
          G.dmgEvents.splice(i, 1)
          continue
        }
        alive.add(e.id)
        let n = nodes.get(e.id)
        if (!n) {
          n = document.createElement('div')
          n.className = `dmg dmg-${e.kind}`
          n.textContent = e.amount
          el.appendChild(n)
          nodes.set(e.id, n)
        }
        v.copy(e.pos).project(cam)
        if (v.z > 1) {
          n.style.opacity = 0
          continue
        }
        const x = (v.x * 0.5 + 0.5) * window.innerWidth
        const y = (-v.y * 0.5 + 0.5) * window.innerHeight - e.t * 50
        const s = e.t < 0.12 ? 0.6 + e.t * 5 : 1.2 - Math.min(0.2, (e.t - 0.12) * 0.5)
        n.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`
        n.style.opacity = e.t > 0.7 ? 1 - (e.t - 0.7) / 0.4 : 1
      }
      for (const [id, n] of nodes) {
        if (!alive.has(id)) {
          n.remove()
          nodes.delete(id)
        }
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div ref={root} className="dmg-layer" />
}

function HurtVignette() {
  const ref = useRef()
  useEffect(() => {
    let raf
    const loop = () => {
      raf = requestAnimationFrame(loop)
      if (!ref.current) return
      G.hurtFlash = Math.max(0, (G.hurtFlash || 0) - 0.04)
      const low = G.player.hp / G.player.maxHp < 0.3 && !G.player.dead ? 0.35 + Math.sin(performance.now() / 250) * 0.1 : 0
      ref.current.style.opacity = Math.max(G.hurtFlash, low)
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return <div ref={ref} className="hurt-vignette" />
}

function ChargeMeter() {
  const c = useGame((s) => s.hud.charging)
  if (!c) return null
  return (
    <div className="charge">
      <div className="charge-fill" style={{ width: c * 100 + '%' }} />
      <span>{c >= 1 ? 'Release!' : 'Charging'}</span>
    </div>
  )
}

/** weapon slots, guard / posture meter, combo counter and combat call-outs (Phase 04) */
function CombatHud() {
  const hud = useGame((s) => s.hud)
  const weapon = hud.weapon || 'melee'
  const posture = hud.posture || 0
  const max = hud.postureMax || 100
  const showGuard = hud.guarding || posture > 0.5 || hud.guardBroken
  return (
    <>
      <div className="weapon-slots">
        <div className={`wslot ${weapon === 'melee' ? 'on' : ''}`}>Katana</div>
        <div className={`wslot ${weapon === 'ranged' ? 'on' : ''}`}>Energy Bow</div>
        <kbd>Tab</kbd>
      </div>
      {showGuard && (
        <div className={`guard-meter ${hud.guarding ? 'on' : ''} ${hud.guardBroken ? 'broken' : ''}`}>
          <span>{hud.guardBroken ? 'GUARD BROKEN' : 'GUARD'}</span>
          <div className="guard-track">
            <div className="guard-fill" style={{ width: Math.min(100, (posture / max) * 100) + '%' }} />
          </div>
        </div>
      )}
      {hud.counter && <div className="counter-chip">COUNTER READY</div>}
      {hud.combo > 1 && (
        <div className="combo-count" key={hud.combo}>
          <b>{hud.combo}</b> HITS
          <small>{hud.comboDmg} dmg</small>
        </div>
      )}
      {hud.combatMsg && (
        <div className="combat-msg" key={hud.combatMsg}>
          {hud.combatMsg}
        </div>
      )}
    </>
  )
}

/** loadout ability slots (arenas): radial cooldown, energy feedback */
function AbilitySlots() {
  const hud = useGame((s) => s.hud)
  const list = hud.abil || []
  return (
    <div className="hud-abilities">
      <div className="slots">
        {list.map((a, i) => (
          <div key={i} className={`slot ab-slot ${a.id ? 'owned' : 'locked'} ${a.id && !a.afford ? 'broke' : ''} ${a.casting ? 'equipped' : ''}`} style={{ '--c': a.color || '#8f7bff' }} title={a.name || 'Empty'}>
            <div className="slot-icon">{a.id ? <AbilityIcon id={a.id} size={30} /> : null}</div>
            {a.frac > 0 && <div className="ab-cd" style={{ '--p': a.frac * 360 + 'deg' }} />}
            {a.frac > 0 && <span className="ab-cd-num">{Math.ceil(a.cd)}</span>}
            <span className="slot-key">{i + 1}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

import LockIndicator from './LockIndicator'
import ArenaHud from './ArenaHud'
import { AbilityIcon } from './AbilityPreview'

/** Kurohana's Sensory Blur: soft edge blur + lilac haze while the player stands in the mist */
function SensoryBlur() {
  const on = useGame((s) => s.hud.blurred)
  return <div className={'sensory-blur' + (on ? ' on' : '')} />
}

export default function HUD() {
  const inArena = useGame((s) => !!s.arena)
  return (
    <div className="hud">
      <HurtVignette />
      <DamageNumbers />
      <LockIndicator />
      <Stats />
      {!inArena && <Compass />}
      {inArena ? <AbilitySlots /> : <Abilities />}
      {!inArena && <BossBar />}
      <ArenaHud />
      <SensoryBlur />
      <BossTitle />
      <ChargeMeter />
      <CombatHud />
      <Prompt />
      <Toasts />
    </div>
  )
}
