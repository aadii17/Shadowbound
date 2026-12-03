// Four-slot ability loadout (brief §14 / §16). Opened at an arena gate before
// the fight (with an "Enter" button) and from the pause menu; locked in fights.
import { useEffect, useState } from 'react'
import { useGame } from '../game/store'
import { G } from '../game/world'
import { input } from '../game/input'
import { ABILITIES, ABILITY_ORDER } from '../game/abilities/abilities.config'
import { getLoadout, setSlot, isUnlocked, loadoutLocked, SLOTS } from '../game/progression/LoadoutManager'
import { enterArena } from '../game/arena/ArenaManager'
import { ARENAS } from '../game/arena/arena.config'
import { AbilityIcon, AbilityPreview } from './AbilityPreview'

function Stat({ k, v }) {
  return (
    <div className="lo-stat">
      <span>{k}</span>
      <b>{v}</b>
    </div>
  )
}

export function LoadoutPanel({ arenaId, onClose }) {
  // subscribe so the panel refreshes when the loadout / unlocks change
  useGame((s) => s.loadout)
  useGame((s) => s.unlocked)
  const loadout = getLoadout()
  const locked = loadoutLocked()
  const [slot, setSel] = useState(() => Math.max(0, loadout.indexOf(null)))
  const [focus, setFocus] = useState(loadout[0] || 'echo_pulse')
  const a = ABILITIES[focus]
  const arena = arenaId ? ARENAS[arenaId] : null
  return (
    <div className="loadout">
      <div className="lo-head">
        <div className="lo-kicker">Loadout</div>
        <h2>{arena ? arena.name : 'Abilities'}</h2>
        <p className="muted">{locked ? 'Locked during the fight.' : 'Pick a slot, then an ability. Keys 1–4 cast them inside arenas.'}</p>
      </div>
      <div className="lo-slots">
        {Array.from({ length: SLOTS }, (_, i) => {
          const id = loadout[i]
          return (
            <button key={i} className={`lo-slot ${slot === i ? 'sel' : ''} ${id ? '' : 'empty'}`} onClick={() => (setSel(i), id && setFocus(id))} disabled={locked}>
              <span className="lo-key">{i + 1}</span>
              {id ? <AbilityIcon id={id} size={40} /> : <span className="lo-plus">+</span>}
              <span className="lo-slot-name">{id ? ABILITIES[id].displayName : 'Empty'}</span>
              {id && !locked && (
                <span
                  className="lo-clear"
                  onClick={(e) => {
                    e.stopPropagation()
                    setSlot(i, null)
                  }}
                >
                  ×
                </span>
              )}
            </button>
          )
        })}
      </div>
      <div className="lo-body">
        <div className="lo-grid">
          {ABILITY_ORDER.map((id) => {
            const def = ABILITIES[id]
            const un = isUnlocked(id) && def.implemented
            const inSlot = loadout.indexOf(id)
            return (
              <button
                key={id}
                className={`lo-card ${un ? '' : 'locked'} ${focus === id ? 'focus' : ''} ${inSlot >= 0 ? 'slotted' : ''}`}
                onMouseEnter={() => setFocus(id)}
                onClick={() => {
                  setFocus(id)
                  if (un && !locked) setSlot(slot, id) && setSel((slot + 1) % SLOTS)
                }}
              >
                <AbilityIcon id={id} size={38} locked={!un} />
                <span className="lo-card-name">{def.displayName}</span>
                <span className="lo-card-sub">{un ? `${def.energyCost} energy · ${def.cooldown}s` : def.unlockCondition.type === 'boss' ? `Defeat ${def.unlockCondition.bossName}` : 'Locked'}</span>
                {inSlot >= 0 && <span className="lo-badge">{inSlot + 1}</span>}
              </button>
            )
          })}
        </div>
        <div className="lo-detail">
          <AbilityPreview id={focus} width={300} height={150} />
          <h3>{a.displayName}</h3>
          <p>{a.description}</p>
          <div className="lo-stats">
            <Stat k="Damage" v={a.damage ? `${a.damage} ${a.damageType}` : '—'} />
            <Stat k="Range" v={a.range ? `${a.range} m` : 'self'} />
            <Stat k="Cooldown" v={`${a.cooldown} s`} />
            <Stat k="Energy" v={a.energyCost} />
            <Stat k="Targeting" v={a.targeting} />
            <Stat k="Timing" v={`${a.startup}/${a.active}/${a.recovery} f`} />
          </div>
          {!isUnlocked(a.id) && a.unlockCondition.type === 'boss' && <div className="lo-unlock">Unlock: defeat {a.unlockCondition.bossName}</div>}
          {!a.implemented && <div className="lo-unlock">Arrives with a later boss.</div>}
        </div>
      </div>
      <div className="lo-actions">
        {arena && (
          <button
            className="btn primary"
            onClick={() => {
              onClose?.()
              enterArena(arena.id)
            }}
          >
            Enter the {arena.name}
          </button>
        )}
        {onClose && (
          <button className="btn" onClick={onClose}>
            {arena ? 'Not yet' : 'Close'}
          </button>
        )}
      </div>
    </div>
  )
}

/** full-screen loadout shown at an arena gate */
export default function LoadoutScreen() {
  const open = useGame((s) => s.loadoutScreen)
  useEffect(() => {
    if (!open) return
    G.frozenT = 999
    input.clear()
    const onKey = (e) => e.code === 'Escape' && close()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      if (!useGame.getState().arena) G.frozenT = 0
    }
  }, [open])
  const close = () => useGame.setState({ loadoutScreen: null })
  if (!open) return null
  return (
    <div className="loadout-screen">
      <LoadoutPanel arenaId={open.arena} onClose={close} />
    </div>
  )
}
