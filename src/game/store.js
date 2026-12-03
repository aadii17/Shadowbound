import { create } from 'zustand'
import { G } from './world'
import { POWERS, POWER_ORDER, UPGRADES, LORE, FRAGMENTS, xpForLevel } from './data'
import { sfx, setAudioSettings } from './audio'
import { saveManager } from './progression/SaveManager'
import { DEFAULT_APPEARANCE, sanitizeAppearance } from './appearance/appearance'

const SETTINGS_KEY = 'echobound-settings-v1'

export const defaultProgress = () => ({
  level: 1,
  xp: 0,
  skillPoints: 0,
  powers: { telekinesis: false, fire: false, frost: false, blink: false },
  equipped: null,
  upgrades: { fire: 1, tk: 1, vitality: 0, focus: 0, blade: 0 },
  heartblooms: 0,
  potions: 1,
  fragments: {},
  chests: {},
  lore: {},
  burned: {},
  flags: { p1: false, p2: false, p3: false, emitter: false, bossDefeated: false, bossSeen: false },
  mirrors: [1, 1, 0],
  checkpoint: 'glade',
  playTime: 0,
  kills: 0,
  // Phase 06/07: arena progression, ability unlocks and the four-slot loadout
  bossesDefeated: {},
  unlocked: {},
  loadout: null, // null = starter loadout
  // Phase 08: cosmetic appearance (game/appearance/appearance.ts)
  appearance: structuredClone(DEFAULT_APPEARANCE),
})

const loadSettings = () => {
  try {
    return { master: 0.8, music: 0.55, sfx: 0.8, quality: 'medium', toneMap: 'agx', camSpeed: 1, shake: true, shakeIntensity: 1, bindings: {}, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }
  } catch {
    return { master: 0.8, music: 0.55, sfx: 0.8, quality: 'medium', toneMap: 'agx', camSpeed: 1, shake: true, shakeIntensity: 1, bindings: {} }
  }
}

export const hasSave = () => saveManager.exists()

export function derivedStats(s) {
  return {
    maxHp: 100 + (s.level - 1) * 10 + s.upgrades.vitality * 20 + s.heartblooms * 15,
    maxEnergy: 100 + (s.level - 1) * 4 + s.upgrades.focus * 20,
    regen: 9 + s.upgrades.focus * 3,
  }
}

let toastId = 1
const PERSIST_KEYS = Object.keys(defaultProgress())

export const useGame = create((set, get) => ({
  screen: 'menu', // menu | intro | play | dead | victory
  paused: false,
  pauseTab: 'resume',
  menuOverlay: null,
  saveExists: hasSave(),
  ...defaultProgress(),
  hud: { hp: 100, maxHp: 100, energy: 100, maxEnergy: 100, echo: 0, cd: {}, holding: false, charging: 0 },
  region: 'Midori Ward',
  area: '',
  compass: { angle: 0, dist: 0, north: 0, label: '' },
  prompt: null,
  dialog: null,
  toasts: [],
  boss: null,
  bossTitle: null,
  arena: null, // active arena id (game/arena/ArenaManager.ts)
  loadoutScreen: null, // { arena } while the pre-fight loadout is open
  creator: null, // { mode: 'new' | 'edit' } while the character creator is open
  setAppearance(app) {
    set({ appearance: sanitizeAppearance(app) })
    get().save()
  },
  arenaHud: null,
  torchLit: [false, false, false, false],
  gateOpen: false,
  plateDown: false,
  beamHit: false,
  bossFight: false,
  fade: 0,
  settings: loadSettings(),

  // ---------- notifications ----------
  toast(text, sub = '', kind = 'info') {
    const id = toastId++
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, sub, kind }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), 3800)
  },
  openDialog(d) {
    set({ dialog: d })
  },
  closeDialog() {
    const d = get().dialog
    set({ dialog: null })
    if (d && d.onClose) d.onClose()
  },

  // ---------- progression ----------
  addXp(n) {
    let { xp, level, skillPoints } = get()
    xp += n
    let leveled = false
    while (xp >= xpForLevel(level)) {
      xp -= xpForLevel(level)
      level++
      skillPoints++
      leveled = true
    }
    set({ xp, level, skillPoints })
    if (leveled) {
      get().applyStats(true)
      get().toast(`Level ${level}`, '+1 Echo Point · health & energy restored', 'level')
      sfx('levelup', 0.8)
      get().save()
    }
  },
  applyStats(fullHeal = false) {
    const d = derivedStats(get())
    const p = G.player
    const hpGain = d.maxHp - p.maxHp
    p.maxHp = d.maxHp
    p.maxEnergy = d.maxEnergy
    p.regen = d.regen
    if (fullHeal) {
      p.hp = p.maxHp
      p.energy = p.maxEnergy
    } else if (hpGain > 0) p.hp = Math.min(p.maxHp, p.hp + hpGain)
    p.hp = Math.min(p.hp, p.maxHp)
  },
  unlockPower(name) {
    set((s) => ({ powers: { ...s.powers, [name]: true }, equipped: name }))
    get().toast(`Power Awakened: ${POWERS[name].name}`, POWERS[name].combat, 'power')
    sfx('unlock', 0.9)
    get().save()
  },
  equip(name) {
    const s = get()
    if (!s.powers[name]) {
      if (POWERS[name]) get().toast(`${POWERS[name].name} is sealed`, `Its echo lies in the ${POWERS[name].region}.`, 'locked')
      sfx('uiBack', 0.6)
      return
    }
    if (s.equipped !== name) {
      set({ equipped: name })
      sfx('ui', 0.5)
    }
  },
  cyclePower() {
    const s = get()
    const owned = POWER_ORDER.filter((p) => s.powers[p])
    if (!owned.length) return
    const i = owned.indexOf(s.equipped)
    get().equip(owned[(i + 1) % owned.length])
  },
  buyUpgrade(key) {
    const s = get()
    const u = UPGRADES[key]
    const cur = s.upgrades[key]
    const max = u.power ? u.max : u.max
    if (s.skillPoints <= 0) return false
    if (u.power && !s.powers[u.power]) return false
    if (cur >= max) return false
    set({ upgrades: { ...s.upgrades, [key]: cur + 1 }, skillPoints: s.skillPoints - 1 })
    get().applyStats(false)
    sfx('levelup', 0.6)
    get().save()
    return true
  },
  addPotion(n = 1) {
    set((s) => ({ potions: s.potions + n }))
  },
  usePotion() {
    const s = get()
    const p = G.player
    if (s.potions <= 0 || p.dead) return
    if (p.hp >= p.maxHp) {
      get().toast('Already at full health')
      return
    }
    if (p.potionCd > 0) return
    p.potionCd = 1.2
    p.hp = Math.min(p.maxHp, p.hp + 45)
    set({ potions: s.potions - 1 })
    sfx('potion', 0.7)
    sfx('heal', 0.5)
  },
  addHeartbloom() {
    set((s) => ({ heartblooms: s.heartblooms + 1 }))
    get().applyStats(false)
    G.player.hp = G.player.maxHp
    get().toast('Heartbloom', '+15 maximum health', 'power')
  },
  collectFragment(id) {
    if (get().fragments[id]) return
    set((s) => ({ fragments: { ...s.fragments, [id]: true }, skillPoints: s.skillPoints + 1 }))
    const n = Object.keys(get().fragments).length
    get().toast(`${FRAGMENTS[id].name}  (${n}/5)`, 'Ancient Fragment · +1 Echo Point', 'fragment')
    sfx('pickup', 0.9)
    sfx('solve', 0.4)
    get().addXp(25)
    get().save()
  },
  readLore(id) {
    const first = !get().lore[id]
    if (first) set((s) => ({ lore: { ...s.lore, [id]: true } }))
    get().openDialog({ title: LORE[id].title, text: LORE[id].text })
    sfx('ui', 0.5)
    if (first) get().addXp(10)
  },
  setFlag(k, v = true) {
    set((s) => ({ flags: { ...s.flags, [k]: v } }))
  },
  setMirror(i, v) {
    set((s) => {
      const m = s.mirrors.slice()
      m[i] = v
      return { mirrors: m }
    })
  },
  markBurned(id) {
    set((s) => ({ burned: { ...s.burned, [id]: true } }))
  },
  markChest(id) {
    set((s) => ({ chests: { ...s.chests, [id]: true } }))
  },
  setCheckpoint(site) {
    set({ checkpoint: site })
    get().save()
  },

  // ---------- flow ----------
  setScreen(screen) {
    set({ screen })
  },
  setPaused(paused) {
    if (get().screen !== 'play') return
    set({ paused, pauseTab: 'resume' })
  },
  setPauseTab(pauseTab) {
    set({ pauseTab })
  },
  setMenuOverlay(menuOverlay) {
    set({ menuOverlay })
  },
  /** rebind one action in a context, e.g. setBinding('world', 'flight', ['KeyG']) */
  setBinding(context, action, codes) {
    const prev = get().settings.bindings || {}
    const bindings = { ...prev, [context]: { ...(prev[context] || {}), [action]: codes } }
    get().setSetting('bindings', bindings)
  },
  setSetting(k, v) {
    const settings = { ...get().settings, [k]: v }
    set({ settings })
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    } catch {}
    setAudioSettings(settings)
  },
  newGame() {
    saveManager.clear()
    set({
      ...defaultProgress(),
      torchLit: [false, false, false, false],
      gateOpen: false,
      boss: null,
      bossFight: false,
      paused: false,
      dialog: null,
      prompt: null,
      worldKey: Date.now(),
    })
    G.player.maxHp = 0
    get().applyStats(true)
  },
  continueGame() {
    try {
      // versioned file with migrations (progression/SaveManager.ts)
      const file = saveManager.loadSync()
      if (!file) return false
      const data = file.progress
      const base = defaultProgress()
      const merged = { ...base }
      for (const k of PERSIST_KEYS) if (data[k] !== undefined) merged[k] = data[k]
      merged.flags = { ...base.flags, ...(data.flags || {}) }
      merged.powers = { ...base.powers, ...(data.powers || {}) }
      merged.upgrades = { ...base.upgrades, ...(data.upgrades || {}) }
      merged.appearance = sanitizeAppearance(data.appearance)
      set({ ...merged, torchLit: [false, false, false, false], gateOpen: false, boss: null, bossFight: false, paused: false, dialog: null, prompt: null, worldKey: Date.now() })
      G.player.maxHp = 0
      get().applyStats(true)
      return true
    } catch {
      return false
    }
  },
  save() {
    const s = get()
    const data = {}
    for (const k of PERSIST_KEYS) data[k] = s[k]
    try {
      saveManager.saveSync(data)
      set({ saveExists: true })
    } catch {}
  },
  worldKey: 1,
}))

setAudioSettings(useGame.getState().settings)

if (import.meta.env && import.meta.env.DEV) window.__S = useGame

