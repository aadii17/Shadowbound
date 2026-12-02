// Procedural audio: every sound and music loop is synthesised into a WAV buffer
// at startup and played back through Howler.js.
import { Howl, Howler } from 'howler'

const SR = 22050
const TAU = Math.PI * 2

function wavDataUri(samples) {
  const n = samples.length
  const buf = new ArrayBuffer(44 + n * 2)
  const v = new DataView(buf)
  const ws = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  ws(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); ws(8, 'WAVE'); ws(12, 'fmt ')
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true)
  ws(36, 'data'); v.setUint32(40, n * 2, true)
  let peak = 0
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(samples[i]))
  const g = peak > 0.98 ? 0.98 / peak : 1
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, samples[i] * g)) * 32767, true)
  const bytes = new Uint8Array(buf)
  let bin = ''
  const CH = 0x8000
  for (let i = 0; i < bytes.length; i += CH) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CH))
  return 'data:audio/wav;base64,' + btoa(bin)
}

// deterministic noise
let seed = 22222
const rnd = () => {
  seed = (seed * 16807) % 2147483647
  return (seed / 2147483647) * 2 - 1
}

function make(dur, fn) {
  const n = Math.floor(dur * SR)
  const out = new Float32Array(n)
  const st = { lp: 0, lp2: 0, ph: 0, ph2: 0, ph3: 0 }
  for (let i = 0; i < n; i++) out[i] = fn(i / SR, i / n, st)
  return out
}
const env = (p, a = 0.02, r = 1) => Math.min(1, p / a) * Math.pow(1 - p, r)
const lpf = (st, key, x, k) => (st[key] += (x - st[key]) * k)

const SYNTHS = {
  swing: () => make(0.22, (t, p, s) => lpf(s, 'lp', rnd(), 0.15 + 0.5 * (1 - p)) * env(p, 0.25, 2) * 1.2),
  swingHeavy: () => make(0.42, (t, p, s) => lpf(s, 'lp', rnd(), 0.08 + 0.3 * (1 - p)) * env(p, 0.3, 1.5) * 1.4 + Math.sin(TAU * (90 - 40 * p) * t) * env(p, 0.2, 2) * 0.3),
  dodge: () => make(0.25, (t, p, s) => lpf(s, 'lp', rnd(), 0.06 + 0.25 * p) * env(p, 0.4, 2) * 0.9),
  hit: () => make(0.2, (t, p, s) => {
    s.ph += TAU * (150 - 90 * p) / SR
    return Math.sin(s.ph) * env(p, 0.01, 3) * 0.9 + lpf(s, 'lp', rnd(), 0.5) * env(p, 0.005, 6) * 0.6
  }),
  hitWeak: () => make(0.14, (t, p, s) => {
    s.ph += TAU * (900 - 300 * p) / SR
    return Math.sin(s.ph) * env(p, 0.01, 4) * 0.35 + rnd() * env(p, 0.005, 8) * 0.25
  }),
  enemyHit: () => make(0.16, (t, p, s) => {
    s.ph += TAU * (420 - 200 * p) / SR
    return Math.sin(s.ph) * env(p, 0.01, 3) * 0.5 + lpf(s, 'lp', rnd(), 0.35) * env(p, 0.01, 4) * 0.7
  }),
  enemyDie: () => make(0.6, (t, p, s) => {
    s.ph += TAU * (650 - 520 * p) / SR
    s.ph2 += TAU * 1800 / SR
    return Math.sin(s.ph) * env(p, 0.01, 1.5) * 0.5 + Math.sin(s.ph2) * env(p, 0.01, 6) * 0.15 * (Math.sin(t * 80) > 0 ? 1 : 0.3) + lpf(s, 'lp', rnd(), 0.2) * env(p, 0.01, 5) * 0.5
  }),
  fireCast: () => make(0.45, (t, p, s) => {
    s.ph += TAU * (260 + 380 * p) / SR
    return lpf(s, 'lp', rnd(), 0.12 + 0.3 * p) * env(p, 0.1, 1.5) * 1.1 + Math.sin(s.ph) * env(p, 0.05, 2) * 0.2
  }),
  explode: () => make(0.7, (t, p, s) => {
    s.ph += TAU * (90 - 55 * p) / SR
    return lpf(s, 'lp', rnd(), 0.18 * (1 - p) + 0.02) * env(p, 0.005, 2) * 1.5 + Math.sin(s.ph) * env(p, 0.005, 2) * 0.6
  }),
  ignite: () => make(0.6, (t, p, s) => lpf(s, 'lp', rnd(), 0.2) * env(p, 0.15, 1.2) * (0.8 + 0.4 * (rnd() > 0.85 ? 1 : 0)) * 1.1),
  tkGrab: () => make(0.5, (t, p, s) => {
    s.ph += TAU * (300 + 500 * p) / SR
    s.ph2 += TAU * (450 + 750 * p) / SR
    return (Math.sin(s.ph) * 0.5 + Math.sin(s.ph2) * 0.25) * env(p, 0.05, 1.5) * (0.7 + 0.3 * Math.sin(t * 60))
  }),
  tkThrow: () => make(0.35, (t, p, s) => {
    s.ph += TAU * (700 - 500 * p) / SR
    return lpf(s, 'lp', rnd(), 0.3 * (1 - p) + 0.05) * env(p, 0.05, 2) * 1.2 + Math.sin(s.ph) * env(p, 0.02, 3) * 0.25
  }),
  tkHum: () => make(1.0, (t, p, s) => {
    return (Math.sin(TAU * 110 * t) * 0.4 + Math.sin(TAU * 220 * t) * 0.2 + Math.sin(TAU * 331 * t) * 0.1) * (0.75 + 0.25 * Math.sin(TAU * 6 * t))
  }),
  jump: () => make(0.16, (t, p, s) => {
    s.ph += TAU * (280 + 260 * p) / SR
    return Math.sin(s.ph) * env(p, 0.05, 2) * 0.35 + lpf(s, 'lp', rnd(), 0.2) * env(p, 0.1, 3) * 0.3
  }),
  land: () => make(0.14, (t, p, s) => {
    s.ph += TAU * (100 - 40 * p) / SR
    return Math.sin(s.ph) * env(p, 0.01, 3) * 0.6 + lpf(s, 'lp', rnd(), 0.25) * env(p, 0.01, 4) * 0.5
  }),
  step: () => make(0.07, (t, p, s) => lpf(s, 'lp', rnd(), 0.25) * env(p, 0.05, 3) * 0.6),
  splash: () => make(0.3, (t, p, s) => (rnd() - lpf(s, 'lp', rnd(), 0.3)) * env(p, 0.05, 2) * 0.5),
  hurt: () => make(0.32, (t, p, s) => {
    s.ph += TAU * (240 - 130 * p) / SR
    return (Math.sin(s.ph) > 0 ? 0.35 : -0.35) * env(p, 0.01, 2) + lpf(s, 'lp', rnd(), 0.4) * env(p, 0.01, 6) * 0.6
  }),
  spore: () => make(0.25, (t, p, s) => {
    s.ph += TAU * (200 + 120 * Math.sin(p * 9)) / SR
    return Math.sin(s.ph) * env(p, 0.02, 2) * 0.4 + lpf(s, 'lp', rnd(), 0.12) * env(p, 0.01, 3) * 0.8
  }),
  pickup: () => make(0.45, (t, p) => {
    const f = t < 0.08 ? 880 : t < 0.16 ? 1108 : 1318
    return (Math.sin(TAU * f * t) + 0.3 * Math.sin(TAU * f * 2 * t)) * env(p, 0.01, 1.6) * 0.35
  }),
  heal: () => make(0.7, (t, p) => {
    const f = 520 + 600 * p
    return (Math.sin(TAU * f * t) * 0.3 + Math.sin(TAU * f * 1.5 * t) * 0.15) * env(p, 0.1, 1.5)
  }),
  levelup: () => make(1.4, (t, p) => {
    const notes = [523, 659, 784, 1046]
    let v = 0
    notes.forEach((f, i) => {
      const st = i * 0.11
      if (t > st) {
        const tt = t - st
        v += (Math.sin(TAU * f * tt) + 0.25 * Math.sin(TAU * f * 3 * tt)) * Math.exp(-tt * 2.2) * 0.25
      }
    })
    return v
  }),
  solve: () => make(2.2, (t, p) => {
    const notes = [392, 494, 587, 740, 988]
    let v = 0
    notes.forEach((f, i) => {
      const st = i * 0.09
      if (t > st) {
        const tt = t - st
        v += (Math.sin(TAU * f * tt) + 0.3 * Math.sin(TAU * f * 2.01 * tt)) * Math.exp(-tt * 1.4) * 0.2
      }
    })
    return v * Math.min(1, t * 40)
  }),
  wrong: () => make(0.55, (t, p) => {
    const a = (Math.sin(TAU * 110 * t) > 0 ? 1 : -1) * 0.18
    const b = (Math.sin(TAU * 117 * t) > 0 ? 1 : -1) * 0.18
    return (a + b) * env(p, 0.02, 1.2)
  }),
  gate: () => make(1.8, (t, p, s) => {
    s.ph += TAU * (48 + 6 * Math.sin(t * 7)) / SR
    return lpf(s, 'lp', rnd(), 0.04) * 3 * env(p, 0.15, 1) + Math.sin(s.ph) * 0.3 * env(p, 0.1, 1) + (rnd() > 0.995 ? 0.5 : 0) * env(p, 0.1, 1)
  }),
  roar: () => make(1.8, (t, p, s) => {
    const f = 62 + 12 * Math.sin(t * 9) + 30 * Math.sin(p * Math.PI)
    s.ph += TAU * f / SR
    const saw = ((s.ph / TAU) % 1) * 2 - 1
    return (lpf(s, 'lp', saw, 0.12) * 1.2 + lpf(s, 'lp2', rnd(), 0.08) * 1.2) * env(p, 0.15, 1.2)
  }),
  spike: () => make(0.4, (t, p, s) => {
    s.ph += TAU * (220 - 150 * p) / SR
    return lpf(s, 'lp', rnd(), 0.6) * env(p, 0.003, 4) * 0.9 + Math.sin(s.ph) * env(p, 0.01, 2) * 0.5
  }),
  slam: () => make(0.7, (t, p, s) => {
    s.ph += TAU * (70 - 40 * p) / SR
    return Math.sin(s.ph) * env(p, 0.005, 2) * 1.0 + lpf(s, 'lp', rnd(), 0.1) * env(p, 0.005, 3) * 1.2
  }),
  shieldBreak: () => make(0.9, (t, p, s) => {
    let v = 0
    ;[1320, 1760, 2093, 2637].forEach((f, i) => (v += Math.sin(TAU * f * t + i) * Math.exp(-t * (4 + i))))
    return v * 0.18 + rnd() * env(p, 0.003, 6) * 0.6
  }),
  chest: () => make(0.9, (t, p, s) => {
    if (t < 0.3) {
      s.ph += TAU * (140 + 120 * (t / 0.3)) / SR
      return lpf(s, 'lp', (s.ph / TAU) % 1 - 0.5, 0.3) * 0.5
    }
    const tt = t - 0.3
    return (Math.sin(TAU * 1046 * tt) + Math.sin(TAU * 1568 * tt) * 0.5) * Math.exp(-tt * 4) * 0.3
  }),
  unlock: () => make(2.4, (t, p) => {
    let v = 0
    ;[262, 392, 523, 659, 784].forEach((f, i) => {
      v += Math.sin(TAU * f * t * (1 + 0.002 * Math.sin(t * 5 + i))) * 0.14
    })
    return v * env(p, 0.25, 1.3) * (0.8 + 0.2 * Math.sin(TAU * 7 * t))
  }),
  ui: () => make(0.06, (t, p) => Math.sin(TAU * 1250 * t) * env(p, 0.01, 3) * 0.3),
  uiBack: () => make(0.08, (t, p) => Math.sin(TAU * 700 * t) * env(p, 0.01, 3) * 0.3),
  echo: () => make(1.2, (t, p, s) => {
    s.ph += TAU * (55 + 20 * (1 - p)) / SR
    return Math.sin(s.ph) * env(p, 0.01, 1.5) * 0.9 + Math.sin(TAU * 880 * t) * Math.exp(-t * 3) * 0.2 + lpf(s, 'lp', rnd(), 0.1) * env(p, 0.01, 3) * 0.8
  }),
  burn: () => make(0.5, (t, p, s) => (rnd() > 0.9 ? rnd() : 0) * env(p, 0.05, 1) * 0.8 + lpf(s, 'lp', rnd(), 0.08) * env(p, 0.1, 1) * 0.6),
  potion: () => make(0.6, (t, p, s) => {
    s.ph += TAU * (300 + 200 * Math.sin(t * 30) * (1 - p)) / SR
    return Math.sin(s.ph) * env(p, 0.02, 1.5) * 0.3
  }),
}

// ---------------- music ----------------
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12)

function exploreMusic() {
  const bpm = 72
  const beat = 60 / bpm
  const bar = beat * 4
  const chords = [
    [53, 57, 60, 64], // Fmaj7
    [48, 55, 60, 64], // C
    [45, 52, 57, 60], // Am
    [43, 50, 55, 59], // G
    [53, 57, 60, 65],
    [52, 55, 60, 64],
    [50, 57, 60, 65], // Dm
    [43, 50, 55, 62],
  ]
  const dur = bar * chords.length
  const n = Math.floor(dur * SR)
  const out = new Float32Array(n)
  const melody = [0, 2, 3, 1, 2, 3, 1, 0]
  for (let i = 0; i < n; i++) {
    const t = i / SR
    const bi = Math.floor(t / bar) % chords.length
    const bt = t - bi * bar
    const ch = chords[bi]
    const prev = chords[(bi + chords.length - 1) % chords.length]
    const xf = Math.min(1, bt / 0.8)
    let pad = 0
    for (let k = 0; k < 4; k++) {
      const f1 = midi(ch[k])
      const f0 = midi(prev[k])
      pad += (Math.sin(TAU * f1 * t) + Math.sin(TAU * f1 * 1.003 * t) * 0.6) * xf
      pad += (Math.sin(TAU * f0 * t) + Math.sin(TAU * f0 * 1.003 * t) * 0.6) * (1 - xf)
    }
    pad *= 0.035 * (0.85 + 0.15 * Math.sin(TAU * 0.25 * t))
    // arpeggio pluck on 8ths
    const e = Math.floor(bt / (beat / 2))
    const et = bt - e * (beat / 2)
    const note = ch[melody[e % 8]] + 12 + (e % 4 === 3 ? 7 : 0)
    const f = midi(note)
    const pl = (Math.sin(TAU * f * et) + 0.35 * Math.sin(TAU * f * 2 * et) + 0.1 * Math.sin(TAU * f * 3 * et)) * Math.exp(-et * 5) * 0.09 * Math.min(1, et * 300)
    // bass
    const bf = midi(ch[0] - 12)
    const bass = Math.sin(TAU * bf * t) * 0.06 * (0.6 + 0.4 * Math.exp(-((bt % (beat * 2)) * 2)))
    out[i] = pad + pl + bass
  }
  // circular echo for a soft reverb tail that loops seamlessly
  const d1 = Math.floor(SR * beat * 0.75)
  const d2 = Math.floor(SR * beat * 1.5)
  const wet = new Float32Array(n)
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < n; i++) wet[i] = out[i] + wet[(i - d1 + n) % n] * 0.38 + wet[(i - d2 + n) % n] * 0.18
  for (let i = 0; i < n; i++) out[i] = out[i] * 0.6 + wet[i] * 0.45
  return out
}

function bossMusic() {
  const bpm = 124
  const beat = 60 / bpm
  const bar = beat * 4
  const roots = [38, 38, 41, 36, 38, 38, 34, 36] // D D F C D D Bb C
  const dur = bar * roots.length
  const n = Math.floor(dur * SR)
  const out = new Float32Array(n)
  let lp = 0
  let ph = 0
  for (let i = 0; i < n; i++) {
    const t = i / SR
    const bi = Math.floor(t / bar)
    const bt = t - bi * bar
    const root = roots[bi % roots.length]
    const bpos = bt % beat
    // kick
    const kf = 45 + 110 * Math.exp(-bpos * 30)
    const kick = Math.sin(TAU * kf * bpos) * Math.exp(-bpos * 9) * 0.5
    // hats on off-8ths
    const h8 = bt % (beat / 2)
    const hat = (Math.random() * 2 - 1) * Math.exp(-h8 * 60) * 0.06 * (Math.floor(bt / (beat / 2)) % 2 ? 1 : 0.4)
    // snare on 2 and 4
    const bn = Math.floor(bt / beat)
    const sn = bn % 2 === 1 ? (Math.random() * 2 - 1) * Math.exp(-bpos * 18) * 0.18 : 0
    // driving bass 16ths
    const s16 = bt % (beat / 4)
    const bf = midi(root - 12 + (Math.floor(bt / (beat / 4)) % 8 === 6 ? 12 : 0))
    ph += TAU * bf / SR
    const saw = ((ph / TAU) % 1) * 2 - 1
    lp += (saw - lp) * 0.12
    const bass = lp * 0.22 * Math.exp(-s16 * 8)
    // dark pad
    const pf = [root + 12, root + 15, root + 19].map(midi)
    let pad = 0
    pf.forEach((f) => (pad += Math.sin(TAU * f * t) + 0.5 * Math.sin(TAU * f * 1.005 * t)))
    pad *= 0.03
    // lead stabs
    const lead = bn === 0 && bt < beat * 0.5 ? Math.sin(TAU * midi(root + 24) * t) * Math.exp(-bt * 6) * 0.12 : 0
    out[i] = kick + hat + sn + bass + pad + lead
  }
  return out
}

function victoryMusic() {
  return make(4.5, (t) => {
    const seq = [[60, 0], [64, 0.18], [67, 0.36], [72, 0.54], [76, 0.9], [79, 1.1]]
    let v = 0
    seq.forEach(([m, st]) => {
      if (t > st) {
        const tt = t - st
        const f = midi(m)
        v += (Math.sin(TAU * f * tt) + 0.3 * Math.sin(TAU * f * 2 * tt)) * Math.exp(-tt * 1.2) * 0.14
      }
    })
    ;[48, 55, 64, 67].forEach((m) => (v += Math.sin(TAU * midi(m) * t) * 0.04 * Math.min(1, t) * Math.max(0, 1 - t / 4.5)))
    return v
  })
}

// ---------------- runtime ----------------
const howls = {}
const music = {}
let current = null
let settings = { master: 0.8, music: 0.55, sfx: 0.8 }
let initDone = false
let humId = null

export function initAudio() {
  if (initDone) return
  initDone = true
  for (const [name, fn] of Object.entries(SYNTHS)) {
    howls[name] = new Howl({ src: [wavDataUri(fn())], format: ['wav'], loop: name === 'tkHum' })
  }
  // music is heavier; build after a tick so the UI stays responsive
  setTimeout(() => {
    music.explore = new Howl({ src: [wavDataUri(exploreMusic())], format: ['wav'], loop: true, volume: 0 })
    music.boss = new Howl({ src: [wavDataUri(bossMusic())], format: ['wav'], loop: true, volume: 0 })
    music.victory = new Howl({ src: [wavDataUri(victoryMusic())], format: ['wav'], loop: false, volume: 0 })
    if (pendingTrack) playMusic(pendingTrack)
  }, 50)
  Howler.volume(settings.master)
}

export function setAudioSettings(s) {
  settings = { ...settings, ...s }
  Howler.volume(settings.master)
  if (current && music[current]) music[current].volume(settings.music)
}

export function sfx(name, vol = 1, rate = 1) {
  const h = howls[name]
  if (!h) return
  const id = h.play()
  h.volume(vol * settings.sfx, id)
  if (rate !== 1) h.rate(rate, id)
  return id
}

export function sfxVar(name, vol = 1, spread = 0.12) {
  return sfx(name, vol, 1 + (Math.random() * 2 - 1) * spread)
}

export function hum(on) {
  const h = howls.tkHum
  if (!h) return
  if (on && humId == null) {
    humId = h.play()
    h.volume(0.22 * settings.sfx, humId)
  } else if (!on && humId != null) {
    h.stop(humId)
    humId = null
  }
}

let pendingTrack = null
export function playMusic(name) {
  pendingTrack = name
  if (!music[name]) return
  if (current === name) return
  const prev = current
  current = name
  if (prev && music[prev]) {
    const p = music[prev]
    p.fade(p.volume(), 0, 1200)
    setTimeout(() => {
      if (current !== prev) p.stop()
    }, 1300)
  }
  const m = music[name]
  if (name === 'victory' || !m.playing()) m.play()
  m.fade(0, settings.music, 1500)
}

export function stopMusic() {
  if (current && music[current]) {
    const m = music[current]
    m.fade(m.volume(), 0, 800)
  }
  current = null
  pendingTrack = null
}
