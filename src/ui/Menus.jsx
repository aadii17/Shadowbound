import { LoadoutPanel } from './LoadoutScreen'
import { timeFx } from '../game/combat/timeScale'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { G } from '../game/world'
import { POWERS, POWER_ORDER, UPGRADES, FRAGMENTS, LORE, ENEMY_DEFS, CHESTS } from '../game/data'
import { SITES } from '../game/layout'
import { heightAt, corruptionAt } from '../game/terrain'
import { latLonFromDir, R } from '../game/math'
import { initAudio, sfx, playMusic } from '../game/audio'
import { respawn, enterPlay, resetPlayerState } from '../game/flow'
import { clearFx } from '../game/fx'
import { input } from '../game/input'
import { PowerIcon } from './icons'

function resetWorldState() {
  resetPlayerState()
  G.projectiles.length = 0
  G.pickups.length = 0
  G.slashes.length = 0
  G.dmgEvents.length = 0
  G.hitstop = 0
  timeFx.clear()
  G.frozenT = 0
  G.cam.blend = 0
  clearFx()
  input.clear()
}

const click = () => sfx('ui', 0.5)

// ------------------------------------------------------------------ Controls
const CONTROLS = [
  ['W A S D', 'Move (relative to the camera)'],
  ['Click + drag', 'Look around / rotate camera'],
  ['Space', 'Jump · press again in the air to double jump'],
  ['F', 'Take off / land (uses flight energy)'],
  ['Space / V (flying)', 'Ascend / descend'],
  ['Shift (flying)', 'Hold: boost · tap: aerial dash'],
  ['Shift (hold)', 'Run'],
  ['Shift (tap) / C', 'Dodge roll'],
  ['Click / J', 'Light attack: 4-hit chain (bow: quick shot)'],
  ['L / hold click', 'Heavy attack; hold longer to charge (spin / power shot)'],
  ['Light ×2, then heavy', 'Launcher: then Space to jump after it and attack in the air'],
  ['Heavy in the air', 'Ground slam'],
  ['G (hold)', 'Guard · press just before a hit to parry'],
  ['Dodge just before a hit', 'Perfect dodge: slow-mo + counter'],
  ['Tab', 'Swap katana / energy bow (during a combo: swap-cancel)'],
  ['` (backquote)', 'Show hitboxes (debug)'],
  ['Right Click / K', 'Use power where you face (auto-aims)'],
  ['Q / 1–4', 'Switch power'],
  ['R', 'Echo Burst (when charged)'],
  ['E', 'Interact'],
  ['H', 'Drink healing draught'],
  ['T / Middle click', 'Lock on to the nearest target · again to release'],
  ['Z / X (locked)', 'Switch target · or flick the mouse while dragging'],
  ['Z / X, arrows', 'Turn camera with keys'],
  ['Mouse Wheel', 'Zoom (or push / pull a held object)'],
  ['Esc', 'Pause menu'],
  ['M', 'Map'],
  ['F3', 'Performance overlay (fps, draw calls, triangles, memory)'],
  ['Gamepad', 'Left stick move · right stick look · A jump · B dodge · X light · Y heavy · LB guard / descend · RB fly · R3 lock-on · L3 Echo Burst · d-pad ← swap, → interact'],
]

export function ControlsPanel() {
  return (
    <div className="controls-grid">
      {CONTROLS.map(([k, v]) => (
        <div key={k} className="ctl-row">
          <kbd>{k}</kbd>
          <span>{v}</span>
        </div>
      ))}
    </div>
  )
}

// ------------------------------------------------------------------ Settings
export function SettingsPanel() {
  const s = useGame((st) => st.settings)
  const set = useGame((st) => st.setSetting)
  const Slider = ({ k, label, min = 0, max = 1, step = 0.05 }) => (
    <label className="set-row">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => set(k, parseFloat(e.target.value))} />
      <span className="set-val">{Math.round((s[k] / max) * 100)}%</span>
    </label>
  )
  return (
    <div className="settings">
      <Slider k="master" label="Master volume" />
      <Slider k="music" label="Music" />
      <Slider k="sfx" label="Sound effects" />
      <Slider k="camSpeed" label="Camera rotate speed" min={0.3} max={2} step={0.1} />
      <Slider k="shakeIntensity" label="Shake & FOV kick intensity" min={0} max={1.5} step={0.1} />
      <label className="set-row">
        <span>Graphics quality</span>
        <div className="seg">
          {['low', 'medium', 'high'].map((q) => (
            <button key={q} className={s.quality === q ? 'on' : ''} onClick={() => (click(), set('quality', q))}>
              {q}
            </button>
          ))}
        </div>
      </label>
      <label className="set-row">
        <span>Tone mapping</span>
        <div className="seg">
          {['agx', 'aces'].map((v) => (
            <button key={v} className={(s.toneMap || 'agx') === v ? 'on' : ''} onClick={() => (click(), set('toneMap', v))}>
              {v.toUpperCase()}
            </button>
          ))}
        </div>
      </label>
      <label className="set-row">
        <span>Screen shake</span>
        <div className="seg">
          {[true, false].map((v) => (
            <button key={String(v)} className={s.shake === v ? 'on' : ''} onClick={() => (click(), set('shake', v))}>
              {v ? 'on' : 'off'}
            </button>
          ))}
        </div>
      </label>
      <p className="muted">Low quality disables shadows and post-processing for older GPUs.</p>
    </div>
  )
}

// ------------------------------------------------------------------ Main menu
export function MainMenu() {
  const saveExists = useGame((s) => s.saveExists)
  const overlay = useGame((s) => s.menuOverlay)
  const setOverlay = useGame((s) => s.setMenuOverlay)
  const [confirm, setConfirm] = useState(false)
  const start = () => {
    initAudio()
    click()
    useGame.getState().newGame()
    resetWorldState()
    // create the protagonist first (ui/CharacterCreator.jsx), then the intro
    useGame.setState({ creator: { mode: 'new' } })
    playMusic('explore')
  }
  const cont = () => {
    initAudio()
    click()
    if (useGame.getState().continueGame()) {
      resetWorldState()
      enterPlay(true)
    }
  }
  return (
    <div className="menu-screen">
      <div className="menu-panel">
        <div className="title-wrap">
          <div className="title-kicker">A tale of the shattered Heart</div>
          <h1 className="title">ECHOBOUND</h1>
          <div className="title-sub">Chapter I · Midori Ward</div>
        </div>
        <div className="menu-buttons">
          {saveExists && (
            <button className="btn primary" onClick={cont}>
              Continue
            </button>
          )}
          <button className={`btn ${saveExists ? '' : 'primary'}`} onClick={() => (saveExists ? (click(), setConfirm(true)) : start())}>
            New Game
          </button>
          <button className="btn" onClick={() => (click(), setOverlay('controls'))}>
            Controls
          </button>
          <button className="btn" onClick={() => (click(), setOverlay('settings'))}>
            Settings
          </button>
        </div>
        <div className="menu-foot">Best with a mouse & keyboard · progress saves at waystones and milestones</div>
      </div>
      {confirm && (
        <div className="modal">
          <div className="modal-box">
            <h3>Start a new journey?</h3>
            <p>Your current save will be overwritten.</p>
            <div className="row">
              <button className="btn" onClick={() => (click(), setConfirm(false))}>
                Cancel
              </button>
              <button className="btn primary" onClick={() => (setConfirm(false), start())}>
                Begin anew
              </button>
            </div>
          </div>
        </div>
      )}
      {overlay && (
        <div className="modal" onClick={() => setOverlay(null)}>
          <div className="modal-box wide" onClick={(e) => e.stopPropagation()}>
            <h3>{overlay === 'controls' ? 'Controls' : 'Settings'}</h3>
            {overlay === 'controls' ? <ControlsPanel /> : <SettingsPanel />}
            <div className="row">
              <button className="btn" onClick={() => (sfx('uiBack', 0.5), setOverlay(null))}>
                Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ Intro
const STORY = [
  'Under the trains and neon of Midori Ward, the world was kept alive by the Heart: a light at the centre of everything that only a few could see.',
  'Then came the Hush. It does not destroy; it makes things forget. The Heart shattered, and its guardians forgot what they were guarding.',
  'Ren Arata wakes on the steps of an old shrine in the middle of the city, an ancient artifact sealed into his palm. Spirits of grudge crawl out of the alleys. The artifact hums a single word: Remember.',
]
export function Intro() {
  const [i, setI] = useState(0)
  const next = () => {
    click()
    if (i < STORY.length - 1) setI(i + 1)
    else enterPlay(true)
  }
  useEffect(() => {
    const k = (e) => {
      if (['Space', 'Enter', 'KeyE'].includes(e.code)) next()
      if (e.code === 'Escape') enterPlay(true)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  return (
    <div className="intro" onClick={next}>
      <div className="intro-card" key={i}>
        <p>{STORY[i]}</p>
      </div>
      <div className="intro-foot">
        {STORY.map((_, k) => (
          <span key={k} className={`pip ${k === i ? 'on' : ''}`} />
        ))}
        <span className="muted">click or press Space</span>
        <button
          className="btn small ghost"
          onClick={(e) => {
            e.stopPropagation()
            enterPlay(true)
          }}
        >
          Skip
        </button>
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Pause: abilities
function AbilitiesTab() {
  const st = useGame()
  return (
    <div className="tab-abilities">
      <div className="sp-banner">
        Echo Points: <b>{st.skillPoints}</b> <span className="muted">(earned by levelling up and finding Ancient Fragments)</span>
      </div>
      <div className="power-list">
        {POWER_ORDER.map((p) => {
          const owned = st.powers[p]
          const up = p === 'fire' ? 'fire' : p === 'telekinesis' ? 'tk' : null
          return (
            <div key={p} className={`power-card ${owned ? '' : 'locked'}`} style={{ '--c': POWERS[p].color }}>
              <div className="pc-head">
                <div className="pc-icon">{owned ? <PowerIcon name={p} size={34} /> : <PowerIcon name="lock" size={34} />}</div>
                <div>
                  <div className="pc-name">
                    {POWERS[p].name} <kbd>{POWERS[p].key}</kbd>
                  </div>
                  <div className="pc-desc">{owned ? POWERS[p].desc : `Sealed. Its echo lies in the ${POWERS[p].region}.`}</div>
                </div>
              </div>
              {owned && up && <UpgradeRow k={up} />}
            </div>
          )
        })}
      </div>
      <div className="upgrade-grid">
        {['vitality', 'focus', 'blade'].map((k) => (
          <div key={k} className="power-card small">
            <UpgradeRow k={k} />
          </div>
        ))}
      </div>
    </div>
  )
}

function UpgradeRow({ k }) {
  const u = UPGRADES[k]
  const rank = useGame((s) => s.upgrades[k])
  const sp = useGame((s) => s.skillPoints)
  const buy = useGame((s) => s.buyUpgrade)
  const base = u.power ? 1 : 0
  const max = u.power ? u.max : u.max
  const canBuy = sp > 0 && rank < max
  const nextDesc = u.power ? u.ranks[rank] : u.ranks[rank]
  return (
    <div className="up-row">
      <div>
        <div className="up-name">{u.name}</div>
        <div className="up-pips">
          {Array.from({ length: max - base + (u.power ? 0 : 0) }).map((_, i) => (
            <span key={i} className={`up-pip ${i < rank - base ? 'on' : ''}`} />
          ))}
        </div>
        <div className="up-next">{rank < max ? `Next: ${nextDesc}` : 'Mastered'}</div>
      </div>
      <button className="btn small" disabled={!canBuy} onClick={() => buy(k)}>
        {rank < max ? 'Upgrade · 1' : 'Max'}
      </button>
    </div>
  )
}

// ------------------------------------------------------------------ Pause: inventory
function InventoryTab() {
  const st = useGame()
  const fr = Object.keys(st.fragments)
  return (
    <div className="tab-inv">
      <div className="inv-row">
        <div className="inv-item">
          <PowerIcon name="potion" size={30} />
          <div>
            <b>Healing Draught × {st.potions}</b>
            <div className="muted">Restores 45 health. Press H.</div>
          </div>
          <button className="btn small" disabled={!st.potions} onClick={() => st.usePotion()}>
            Drink
          </button>
        </div>
        <div className="inv-item">
          <span className="heart">❤</span>
          <div>
            <b>Heartblooms × {st.heartblooms}</b>
            <div className="muted">Each permanently adds +15 max health.</div>
          </div>
        </div>
      </div>
      <h4>Ancient Fragments · {fr.length} / 5</h4>
      <div className="frag-grid">
        {Object.entries(FRAGMENTS).map(([id, f]) => (
          <div key={id} className={`frag ${st.fragments[id] ? 'got' : ''}`}>
            <div className="frag-gem">◆</div>
            <div>
              <b>{st.fragments[id] ? f.name : '???'}</b>
              <div className="muted">{st.fragments[id] ? f.text : 'Still hidden somewhere in the Ward.'}</div>
            </div>
          </div>
        ))}
      </div>
      <h4>Journal</h4>
      <div className="journal">
        {Object.entries(LORE).map(([id, l]) =>
          st.lore[id] ? (
            <details key={id}>
              <summary>{l.title}</summary>
              <p>{l.text}</p>
            </details>
          ) : (
            <div key={id} className="muted journal-missing">
              Unread inscription
            </div>
          )
        )}
      </div>
      <h4>Bestiary</h4>
      <div className="journal">
        {Object.values(ENEMY_DEFS).map((e) => (
          <div key={e.name} className="beast">
            <b>{e.name}</b> <span className="muted">{e.note}</span>
          </div>
        ))}
        <div className="beast">
          <b>Root Guardian</b> <span className="muted">Burn its anchors. Break its bark with a hurled Heartstone. Strike the heart.</span>
        </div>
      </div>
      <div className="muted stats-line">
        Chests opened {Object.keys(st.chests).length} / {Object.keys(CHESTS).length} · Foes cleansed {st.kills} · Time {Math.floor(st.playTime / 60)}m
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Pause: map
let mapCache = null
function buildMapImage(W = 360, H = 180) {
  if (mapCache) return mapCache
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')
  const img = ctx.createImageData(W, H)
  const d = new THREE.Vector3()
  for (let y = 0; y < H; y++) {
    const lat = 90 - ((y + 0.5) / H) * 180
    for (let x = 0; x < W; x++) {
      const lon = -180 + ((x + 0.5) / W) * 360
      const la = (lat * Math.PI) / 180
      const lo = (lon * Math.PI) / 180
      d.set(Math.cos(la) * Math.cos(lo), Math.sin(la), Math.cos(la) * Math.sin(lo))
      const h = heightAt(d)
      let r, g, b
      if (h < -0.4) [r, g, b] = [95, 190, 210]
      else if (h < 0.15) [r, g, b] = [222, 210, 160]
      else {
        const k = Math.min(1, h / 4)
        r = 120 + k * 60
        g = 190 + k * 30
        b = 100 + k * 50
      }
      const cr = corruptionAt(d) * (useGame.getState().flags.bossDefeated ? 0 : 1)
      r = r * (1 - cr) + 110 * cr
      g = g * (1 - cr) + 80 * cr
      b = b * (1 - cr) + 140 * cr
      const i = (y * W + x) * 4
      img.data[i] = r
      img.data[i + 1] = g
      img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  mapCache = c.toDataURL()
  return mapCache
}

function MapTab() {
  const st = useGame()
  const [img, setImg] = useState(null)
  useEffect(() => {
    const t = setTimeout(() => setImg(buildMapImage()), 30)
    return () => clearTimeout(t)
  }, [])
  const toXY = (lat, lon) => ({ left: ((lon + 180) / 360) * 100 + '%', top: ((90 - lat) / 180) * 100 + '%' })
  const pl = latLonFromDir(G.player.up)
  const status = {
    glade: st.powers.telekinesis,
    gate: st.flags.p1,
    torches: st.flags.p2,
    mirrors: st.flags.p3,
    arena: st.flags.bossDefeated,
    cave: !!st.chests.chest_cave,
    falls: !!st.fragments.frag_falls,
  }
  return (
    <div className="tab-map">
      <div className="map-frame">
        {img ? <img src={img} alt="Map of Midori Ward" /> : <div className="map-loading">Charting the Ward…</div>}
        {Object.values(SITES).map((s) => (
          <div key={s.key} className={`map-site ${status[s.key] ? 'done' : ''} ${s.key === 'arena' ? 'boss' : ''}`} style={toXY(s.lat, s.lon)}>
            <span className="ms-dot" />
            <span className="ms-label">{s.name}</span>
          </div>
        ))}
        <div className="map-player" style={toXY(pl.lat, pl.lon)} title="You" />
      </div>
      <div className="map-legend muted">
        ◆ completed · ◇ unexplored · <span className="lg-player">●</span> you · the world is a sphere: walk far enough in any direction and you'll come back around.
      </div>
    </div>
  )
}

// ------------------------------------------------------------------ Pause menu
export function PauseMenu() {
  const tab = useGame((s) => s.pauseTab)
  const setTab = useGame((s) => s.setPauseTab)
  const setPaused = useGame((s) => s.setPaused)
  const [confirm, setConfirm] = useState(false)
  const tabs = [
    ['resume', 'Resume'],
    ['abilities', 'Abilities'],
    ['loadout', 'Loadout'],
    ['appearance', 'Appearance'],
    ['inventory', 'Inventory'],
    ['map', 'Map'],
    ['settings', 'Settings'],
    ['controls', 'Controls'],
    ['menu', 'Main Menu'],
  ]
  const choose = (k) => {
    click()
    if (k === 'resume') setPaused(false)
    else if (k === 'menu') setConfirm(true)
    else if (k === 'appearance') useGame.setState({ creator: { mode: 'edit' } })
    else setTab(k)
  }
  const toMenu = () => {
    const st = useGame.getState()
    st.save()
    useGame.setState({ paused: false, screen: 'menu', boss: null, prompt: null, dialog: null })
    if (G.boss && G.boss.active) G.boss.reset()
    playMusic('explore')
  }
  return (
    <div className="pause">
      <div className="pause-side">
        <div className="pause-title">Paused</div>
        {tabs.map(([k, l]) => (
          <button key={k} className={`tab-btn ${tab === k ? 'on' : ''}`} onClick={() => choose(k)}>
            {l}
          </button>
        ))}
      </div>
      <div className="pause-body">
        {tab === 'resume' && (
          <div className="pause-welcome">
            <h2>Midori Ward</h2>
            <p className="muted">Take a breath. The city will wait.</p>
            <button className="btn primary" onClick={() => choose('resume')}>
              Resume <kbd>Esc</kbd>
            </button>
          </div>
        )}
        {tab === 'abilities' && <AbilitiesTab />}
        {tab === 'loadout' && <LoadoutPanel />}
        {tab === 'inventory' && <InventoryTab />}
        {tab === 'map' && <MapTab />}
        {tab === 'settings' && <SettingsPanel />}
        {tab === 'controls' && <ControlsPanel />}
      </div>
      {confirm && (
        <div className="modal">
          <div className="modal-box">
            <h3>Return to the main menu?</h3>
            <p>Your progress will be saved. You'll resume at your last waystone.</p>
            <div className="row">
              <button className="btn" onClick={() => (click(), setConfirm(false))}>
                Cancel
              </button>
              <button className="btn primary" onClick={() => (setConfirm(false), toMenu())}>
                Save & quit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ------------------------------------------------------------------ Death & victory
export function DeathScreen() {
  const cp = useGame((s) => s.checkpoint)
  return (
    <div className="death">
      <div className="death-title">The echo fades…</div>
      <p className="muted">But echoes always return.</p>
      <button className="btn primary" onClick={() => (click(), respawn())}>
        Rise again
      </button>
      <div className="muted small">You will wake at the {SITES[cp]?.name || 'last waystone'}.</div>
    </div>
  )
}

export function VictoryScreen() {
  const st = useGame()
  const cont = () => {
    click()
    G.player.victoryT = 0
    useGame.setState({ screen: 'play' })
    playMusic('explore')
  }
  const menu = () => {
    click()
    G.player.victoryT = 0
    st.save()
    useGame.setState({ screen: 'menu' })
  }
  return (
    <div className="victory">
      <div className="vic-kicker">Chapter I complete</div>
      <div className="vic-title">Midori Ward Restored</div>
      <p>The Root Guardian remembers what it was guarding. Colour floods back into the streets, and somewhere far away a second heartbeat answers: the Ember Peaks are waking.</p>
      <div className="vic-stats">
        <div>
          <b>{st.level}</b>
          <span>Level</span>
        </div>
        <div>
          <b>{Object.keys(st.fragments).length}/5</b>
          <span>Fragments</span>
        </div>
        <div>
          <b>{Object.keys(st.chests).length}/{Object.keys(CHESTS).length}</b>
          <span>Chests</span>
        </div>
        <div>
          <b>{st.kills}</b>
          <span>Foes cleansed</span>
        </div>
        <div>
          <b>{Math.floor(st.playTime / 60)}m</b>
          <span>Time</span>
        </div>
      </div>
      <div className="row">
        <button className="btn primary" onClick={cont}>
          Keep exploring
        </button>
        <button className="btn" onClick={menu}>
          Main menu
        </button>
      </div>
    </div>
  )
}

export { R }
