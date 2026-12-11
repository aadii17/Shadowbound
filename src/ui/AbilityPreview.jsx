// Ability icons (SVG) and short looping previews (canvas 2D) for the loadout
// screen and the victory card (brief §16: "victory screen showing the
// unlocked ability with a short preview clip"). Placeholder art, data-driven by icon key.
import { useEffect, useRef } from 'react'
import { ABILITIES } from '../game/abilities/abilities.config'

export function AbilityIcon({ id, size = 34, locked = false }) {
  const a = ABILITIES[id]
  const c = locked ? '#6f6a85' : a?.color || '#fff'
  const k = a?.icon
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" className="ability-icon">
      <defs>
        <radialGradient id={'g-' + id} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor={c} stopOpacity="0.35" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="20" cy="20" r="18" fill={'url(#g-' + id + ')'} />
      <g fill="none" stroke={c} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {k === 'pulse' && (
          <>
            <circle cx="20" cy="20" r="4" fill={c} />
            <circle cx="20" cy="20" r="10" />
            <circle cx="20" cy="20" r="15.5" opacity="0.55" />
          </>
        )}
        {k === 'bolt' && (
          <>
            <path d="M8 26 L26 14" />
            <path d="M22 12 L30 10 L28 18 Z" fill={c} />
            <path d="M8 30 L14 26 M6 22 L12 20" opacity="0.6" />
          </>
        )}
        {k === 'ward' && (
          <>
            <path d="M20 6 L31 11 V20 C31 27 26 32 20 34 C14 32 9 27 9 20 V11 Z" />
            <path d="M15 20 L19 24 L26 16" />
          </>
        )}
        {k === 'step' && (
          <>
            <path d="M9 30 C12 22 14 18 18 16" opacity="0.5" strokeDasharray="2 3" />
            <circle cx="27" cy="12" r="3.5" fill={c} />
            <path d="M27 16 V25 M27 25 L23 32 M27 25 L31 32 M27 19 L22 22 M27 19 L32 21" />
            <ellipse cx="11" cy="31" rx="5" ry="1.6" fill={c} opacity="0.5" />
          </>
        )}
        {k === 'bind' && (
          <>
            <path d="M12 32 C10 24 16 22 14 14 M20 32 C20 24 24 20 21 10 M28 32 C30 25 25 21 27 14" />
            <circle cx="14" cy="13" r="2.2" fill={c} />
            <circle cx="21" cy="9" r="2.2" fill={c} />
            <circle cx="27" cy="13" r="2.2" fill={c} />
          </>
        )}
        {k === 'fox' && (
          <>
            <path d="M7 28 C12 16 22 30 30 14" />
            <path d="M26 12 L31 13 L29 18" />
            <circle cx="9" cy="29" r="3.2" fill={c} opacity="0.7" />
          </>
        )}
        {k === 'arms' && (
          <>
            <path d="M8 30 C9 20 12 14 17 10 M32 30 C31 20 28 14 23 10" />
            <path d="M15 9 L13 5 M17 10 L17 5 M19 10 L21 6 M25 9 L27 5 M23 10 L23 5 M21 10 L19 6" />
            <circle cx="20" cy="27" r="3" fill={c} />
          </>
        )}
          <>
            <circle cx="20" cy="20" r="9" />
            <path d="M20 13 V27 M13 20 H27" opacity="0.6" />
          </>
        )}
        {locked && <path d="M14 21 H26 V31 H14 Z M16.5 21 V17 A3.5 3.5 0 0 1 23.5 17 V21" stroke="#d6d2e8" fill="rgba(20,16,32,0.85)" />}
      </g>
    </svg>
  )
}

// ---------------------------------------------------------------- previews
function figure(g, x, y, s, alpha, color) {
  g.save()
  g.globalAlpha = alpha
  g.fillStyle = color
  g.strokeStyle = color
  g.lineWidth = 3 * s
  g.lineCap = 'round'
  // spiky hair + head
  g.beginPath()
  g.arc(x, y - 34 * s, 7 * s, 0, Math.PI * 2)
  g.fill()
  for (let i = -2; i <= 2; i++) {
    g.beginPath()
    g.moveTo(x + i * 4 * s - 3 * s, y - 38 * s)
    g.lineTo(x + i * 5.5 * s, y - 48 * s + Math.abs(i) * 2 * s)
    g.lineTo(x + i * 4 * s + 3 * s, y - 38 * s)
    g.fill()
  }
  // coat
  g.beginPath()
  g.moveTo(x - 7 * s, y - 26 * s)
  g.lineTo(x + 7 * s, y - 26 * s)
  g.lineTo(x + 10 * s, y - 2 * s)
  g.lineTo(x - 10 * s, y - 2 * s)
  g.closePath()
  g.fill()
  // legs
  g.beginPath()
  g.moveTo(x - 4 * s, y - 4 * s)
  g.lineTo(x - 5 * s, y + 12 * s)
  g.moveTo(x + 4 * s, y - 4 * s)
  g.lineTo(x + 5 * s, y + 12 * s)
  g.stroke()
  g.restore()
}

function drawPreview(g, id, t, w, h) {
  const a = ABILITIES[id]
  const col = a?.color || '#fff'
  g.clearRect(0, 0, w, h)
  // ground + backdrop
  const bg = g.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#120e26')
  bg.addColorStop(1, '#07060f')
  g.fillStyle = bg
  g.fillRect(0, 0, w, h)
  const gy = h * 0.78
  g.fillStyle = 'rgba(143,123,255,0.15)'
  g.fillRect(0, gy + 12, w, 2)
  const s = h / 120
  const body = '#d8d2f0'
  const k = (t % 1.8) / 1.8
  if (a?.icon === 'step') {
    const x0 = w * 0.25
    const x1 = w * 0.75
    if (k < 0.3) figure(g, x0, gy, s, 1 - k / 0.3, body)
    // shadow pools
    g.fillStyle = 'rgba(106,76,255,0.5)'
    g.beginPath()
    g.ellipse(x0, gy + 12 * s, 18 * s * (k < 0.4 ? 1 : 0.2), 4 * s, 0, 0, Math.PI * 2)
    g.fill()
    if (k > 0.25) {
      g.beginPath()
      g.ellipse(x1, gy + 12 * s, 18 * s * Math.min(1, (k - 0.25) * 4), 4 * s, 0, 0, Math.PI * 2)
      g.fill()
    }
    // dark trail
    if (k > 0.28 && k < 0.5) {
      g.strokeStyle = 'rgba(143,123,255,0.6)'
      g.lineWidth = 4 * s
      g.beginPath()
      g.moveTo(x0, gy - 10 * s)
      g.lineTo(x0 + (x1 - x0) * ((k - 0.28) / 0.22), gy - 10 * s)
      g.stroke()
    }
    if (k > 0.45) {
      const e = Math.min(1, (k - 0.45) / 0.15)
      figure(g, x1, gy + (1 - e) * 20 * s, s, e, body)
      if (k < 0.7) {
        g.strokeStyle = col
        g.globalAlpha = 1 - (k - 0.45) / 0.25
        g.lineWidth = 2
        g.beginPath()
        g.ellipse(x1, gy + 10 * s, 30 * s * ((k - 0.45) * 5), 7 * s * ((k - 0.45) * 5), 0, 0, Math.PI * 2)
        g.stroke()
        g.globalAlpha = 1
      }
    }
  } else if (a?.icon === 'pulse') {
    const x = w * 0.5
    figure(g, x, gy, s, 1, body)
    const r = k * w * 0.45
    g.strokeStyle = col
    g.globalAlpha = 1 - k
    g.lineWidth = 4 * s
    g.beginPath()
    g.ellipse(x, gy + 8 * s, r, r * 0.25, 0, 0, Math.PI * 2)
    g.stroke()
    g.globalAlpha = 1
    for (const sx of [-1, 1]) figure(g, x + sx * (w * 0.32 + Math.max(0, k - 0.3) * w * 0.12), gy, s * 0.8, 0.45, '#7a6f9a')
  } else if (a?.icon === 'bolt') {
    const x0 = w * 0.22
    const x1 = w * 0.8
    figure(g, x0, gy, s, 1, body)
    figure(g, x1, gy, s * 0.85, k > 0.55 && k < 0.65 ? 1 : 0.5, k > 0.55 && k < 0.65 ? '#ffffff' : '#7a6f9a')
    if (k > 0.2 && k < 0.58) {
      const bx = x0 + (x1 - x0) * ((k - 0.2) / 0.38)
      g.fillStyle = col
      g.shadowColor = col
      g.shadowBlur = 12
      g.beginPath()
      g.ellipse(bx, gy - 20 * s, 9 * s, 3 * s, 0, 0, Math.PI * 2)
      g.fill()
      g.shadowBlur = 0
    }
  } else if (a?.icon === 'bind') {
    const x0 = w * 0.22
    const x1 = w * 0.75
    figure(g, x0, gy, s, 1, body)
    // target walks in, vines erupt and hold it
    const caught = k > 0.35
    const tx = caught ? x1 : x1 + (0.35 - k) * w * 0.6
    figure(g, tx, gy, s * 0.85, 0.8, caught ? '#d6cbef' : '#7a6f9a')
    if (k > 0.25) {
      const grow = Math.min(1, (k - 0.25) / 0.15)
      g.strokeStyle = col
      g.lineWidth = 3 * s
      for (let i = -2; i <= 2; i++) {
        g.beginPath()
        g.moveTo(x1 + i * 7 * s, gy + 12 * s)
        g.quadraticCurveTo(x1 + i * 12 * s, gy - 10 * s * grow, x1 + i * 4 * s, gy - 30 * s * grow)
        g.stroke()
      }
      g.fillStyle = col
      for (let i = 0; i < 4; i++) {
        g.beginPath()
        g.arc(x1 + (i - 1.5) * 9 * s, gy - 30 * s * grow, 3 * s, 0, Math.PI * 2)
        g.fill()
      }
    }
  } else if (a?.icon === 'arms') {
    // two shadow arms swipe, swipe, then slam in front
    const x = w * 0.35
    figure(g, x, gy, s, 1, body)
    const hit = k < 0.25 ? 0 : k < 0.5 ? 1 : 2
    const sw = hit === 2 ? Math.min(1, (k - 0.5) / 0.12) : ((k % 0.25) / 0.25)
    g.strokeStyle = '#1c1026'
    g.lineWidth = 8 * s
    g.lineCap = 'round'
    for (const side of [-1, 1]) {
      const active = hit === 2 || (hit === 0 ? side === 1 : side === -1)
      const ang = active ? -1.2 + sw * 1.9 : -1.1
      const sx = x + side * 9 * s
      const sy = gy - 30 * s
      const ex = sx + Math.cos(ang) * 36 * s
      const ey = sy + Math.sin(ang) * 36 * s
      g.beginPath()
      g.moveTo(sx, sy)
      g.quadraticCurveTo(sx + 10 * s, sy - 18 * s, ex, ey)
      g.stroke()
      g.strokeStyle = col
      g.lineWidth = 2 * s
      g.stroke()
      g.strokeStyle = '#1c1026'
      g.lineWidth = 8 * s
    }
    const tx = w * 0.78
    figure(g, tx, gy, s * 0.85, 0.6, sw > 0.85 ? '#ffffff' : '#7a6f9a')
    if (hit === 2 && sw >= 1) {
      g.strokeStyle = col
      g.globalAlpha = Math.max(0, 1 - (k - 0.62) * 3)
      g.lineWidth = 3 * s
      g.beginPath()
      g.ellipse(tx - 8 * s, gy + 10 * s, 40 * s * (k - 0.5) * 3, 8 * s, 0, 0, Math.PI * 2)
      g.stroke()
      g.globalAlpha = 1
    }
  } else if (a?.icon === 'fox') {    // curved dash left → right, an orb left behind drifts to the target
    const x0 = w * 0.18
    const x1 = w * 0.62
    const k2 = Math.min(1, k / 0.25)
    const px = x0 + (x1 - x0) * k2
    const py = gy - Math.sin(k2 * Math.PI) * 26 * s
    if (k2 < 1) {
      g.strokeStyle = col
      g.lineWidth = 3 * s
      g.beginPath()
      g.moveTo(x0, gy - 10 * s)
      g.quadraticCurveTo((x0 + px) / 2, gy - 40 * s, px, py - 10 * s)
      g.stroke()
    }
    figure(g, px, py, s, 1, body)
    figure(g, w * 0.88, gy, s * 0.85, k > 0.75 && k < 0.85 ? 1 : 0.45, k > 0.75 && k < 0.85 ? '#ffffff' : '#7a6f9a')
    if (k > 0.1 && k < 0.8) {
      const ox = x0 + ((w * 0.88 - x0) * (k - 0.1)) / 0.7
      g.fillStyle = col
      g.shadowColor = col
      g.shadowBlur = 14
      g.beginPath()
      g.arc(ox, gy - 18 * s, 7 * s, 0, Math.PI * 2)
      g.fill()
      g.shadowBlur = 0
    }
  } else if (a?.icon === 'ward') {
    const x = w * 0.5
    figure(g, x, gy, s, 1, body)
    const on = k > 0.15
    if (on) {
      g.strokeStyle = col
      g.fillStyle = 'rgba(166,255,207,0.12)'
      g.lineWidth = 3 * s
      g.beginPath()
      g.arc(x, gy - 18 * s, 34 * s * Math.min(1, (k - 0.15) * 6), 0, Math.PI * 2)
      g.fill()
      g.stroke()
    }
    // incoming hit that breaks on the barrier
    const hx = w * 0.95 - k * w * 0.45
    if (k < 0.85) {
      g.fillStyle = '#ff6b7d'
      g.beginPath()
      g.arc(Math.max(hx, x + 34 * s), gy - 18 * s, 4 * s, 0, Math.PI * 2)
      g.fill()
    }
  } else {
    figure(g, w * 0.5, gy, s, 0.4, '#6f6a85')
    g.fillStyle = '#d6d2e8'
    g.font = `${12 * s}px sans-serif`
    g.textAlign = 'center'
    g.fillText('locked', w * 0.5, h * 0.25)
  }
}

export function AbilityPreview({ id, width = 260, height = 130 }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    if (!c) return
    const g = c.getContext('2d')
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = width * dpr
    c.height = height * dpr
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    let raf = 0
    const t0 = performance.now()
    const loop = () => {
      drawPreview(g, id, (performance.now() - t0) / 1000, width, height)
      raf = requestAnimationFrame(loop)
    }
    loop()
    return () => cancelAnimationFrame(raf)
  }, [id, width, height])
  return <canvas ref={ref} className="ability-preview" style={{ width, height }} />
}
