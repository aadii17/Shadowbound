// Boss-arena HUD (brief §5, §16): intro card (< 6 s, skippable), boss health
// bar with phase notches and posture, boss lines, victory reward card and the
// defeat screen with instant retry.
import { useEffect } from 'react'
import { useGame } from '../game/store'
import { skipIntro, retryArena, exitArena } from '../game/arena/ArenaManager'
import { ABILITIES } from '../game/abilities/abilities.config'
import { getLoadout } from '../game/progression/LoadoutManager'
import { AbilityPreview } from './AbilityPreview'

const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

export default function ArenaHud() {
  const hud = useGame((s) => s.arenaHud)
  const phase = hud?.phase
  useEffect(() => {
    const onKey = (e) => {
      if (phase === 'intro') skipIntro()
      else if (phase === 'defeat' && (e.code === 'Enter' || e.code === 'KeyR')) retryArena()
      else if (phase === 'victory' && e.code === 'Enter') exitArena()
    }
    const onClick = () => phase === 'intro' && skipIntro()
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClick)
    }
  }, [phase])
  useGame((s) => s.loadout)
  if (!hud) return null
  const rewardId = hud.reward || 'shadow_step'
  const slotted = getLoadout().indexOf(rewardId)
  const k = Math.max(0, hud.hp / hud.max)
  const post = Math.min(1, hud.posture / hud.maxPosture)
  const punish = hud.state === 'recovery' || hud.state === 'stagger'
  return (
    <div className="arena-hud">
      {phase === 'intro' && (
        <div className="boss-card">
          <div className="boss-card-arena">{hud.arenaName}</div>
          <div className="boss-card-name">{hud.name}</div>
          <div className="boss-card-title">{hud.title}</div>
          <div className="boss-card-tag">{hud.tagline}</div>
          <div className="boss-card-skip">Press any key to skip</div>
        </div>
      )}
      {phase === 'countdown' && <div className="boss-fight-flash">Attempt {hud.attempts}</div>}
      {(phase === 'fight' || phase === 'countdown') && (
        <div className="aboss-bar">
          <div className="aboss-head">
            <span className="aboss-name">{hud.name}</span>
            <span className="aboss-title">{hud.title}</span>
            <span className="aboss-phase">
              {[1, 2, 3].map((n) => (
                <i key={n} className={n <= hud.bossPhase ? 'on' : ''} />
              ))}
            </span>
          </div>
          <div className="aboss-track">
            <div className="aboss-ghost" style={{ width: k * 100 + '%' }} />
            <div className="aboss-fill" style={{ width: k * 100 + '%' }} />
            {hud.notches.map((n) => (
              <div key={n} className="aboss-notch" style={{ left: n * 100 + '%' }} />
            ))}
          </div>
          <div className="aboss-posture">
            <div className={`aboss-posture-fill ${hud.broken ? 'broken' : ''}`} style={{ width: (hud.broken ? 100 : post * 100) + '%' }} />
          </div>
          {punish && <div className="aboss-punish">{hud.state === 'stagger' ? 'STAGGERED: punish!' : 'OPENING'}</div>}
        </div>
      )}
      {hud.line && phase !== 'intro' && <div className="aboss-line">“{hud.line}”</div>}
      {phase === 'victory' && (
        <div className="arena-result win">
          <div className="ar-kicker">Victory</div>
          <h2>{hud.name} defeated</h2>
          <div className="ar-time">
            Time {fmt(hud.fightTime)} · attempts {hud.attempts}
          </div>
          <div className="ar-reward">
            <div className="ar-reward-k">New ability unlocked</div>
            <AbilityPreview id={rewardId} width={300} height={140} />
            <div className="ar-reward-name">{ABILITIES[rewardId].displayName}</div>
            <div className="ar-reward-desc">{ABILITIES[rewardId].description}</div>
            <div className="ar-reward-meta">
              {ABILITIES[rewardId].range} m · {ABILITIES[rewardId].cooldown} s cooldown · {ABILITIES[rewardId].energyCost} energy · {slotted >= 0 ? 'equipped in slot ' + (slotted + 1) : 'equip it in the loadout'}
            </div>
          </div>
          <button onClick={exitArena}>Return to the world (Enter)</button>
        </div>
      )}
      {phase === 'defeat' && (
        <div className="arena-result lose">
          <div className="ar-kicker">Defeated</div>
          <h2>{hud.name} stands</h2>
          <div className="ar-time">
            Boss at {Math.round(k * 100)}% · phase {hud.bossPhase}
          </div>
          <div className="ar-buttons">
            <button onClick={retryArena}>Retry (R)</button>
            <button className="ghost" onClick={exitArena}>
              Return to the world
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
