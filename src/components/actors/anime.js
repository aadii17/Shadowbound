// Anime character helpers: painted face textures (with expressions) and
// procedural hair made of curved, tapered, flattened strand clumps.
import * as THREE from 'three'
import { mulberry32 } from '../../game/math'

// ------------------------------------------------------------------ face
// The face texture is mapped onto a front segment of the head sphere:
// horizontal = phi in [PHI0, PHI0+PHI_LEN], vertical = theta in [TH0, TH0+TH_LEN].
export const FACE = { PHI0: Math.PI / 2 - 0.95, PHI_LEN: 1.9, TH0: 0.95, TH_LEN: 1.45 }

const S = 1024
function eyeShape(ctx, cx, cy, side) {
  // almond-shaped eye opening (side: -1 left of image, 1 right)
  ctx.beginPath()
  ctx.moveTo(cx - 70 * side, cy + 6)
  ctx.bezierCurveTo(cx - 40 * side, cy - 34, cx + 40 * side, cy - 40, cx + 74 * side, cy - 14)
  ctx.bezierCurveTo(cx + 50 * side, cy + 30, cx - 30 * side, cy + 34, cx - 70 * side, cy + 6)
  ctx.closePath()
}

function drawEye(ctx, cx, cy, side, mood) {
  if (mood === 'blink') {
    ctx.strokeStyle = '#1b1626'
    ctx.lineWidth = 9
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - 70 * side, cy + 4)
    ctx.quadraticCurveTo(cx, cy + 22, cx + 74 * side, cy - 6)
    ctx.stroke()
    ctx.lineWidth = 5
    ctx.beginPath()
    ctx.moveTo(cx + 70 * side, cy - 4)
    ctx.lineTo(cx + 88 * side, cy - 16)
    ctx.stroke()
    return
  }
  if (mood === 'hurt') {
    ctx.strokeStyle = '#1b1626'
    ctx.lineWidth = 10
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(cx - 55 * side, cy - 22)
    ctx.lineTo(cx + 20 * side, cy + 2)
    ctx.lineTo(cx - 55 * side, cy + 24)
    ctx.stroke()
    return
  }
  const squint = mood === 'angry' ? 0.75 : 1
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, squint)
  ctx.translate(-cx, -cy)
  // sclera
  eyeShape(ctx, cx, cy, side)
  ctx.fillStyle = '#fbfaf7'
  ctx.fill()
  ctx.save()
  eyeShape(ctx, cx, cy, side)
  ctx.clip()
  // soft shadow under the upper lid
  const lid = ctx.createLinearGradient(0, cy - 40, 0, cy + 10)
  lid.addColorStop(0, 'rgba(120,110,150,0.55)')
  lid.addColorStop(1, 'rgba(120,110,150,0)')
  ctx.fillStyle = lid
  ctx.fillRect(cx - 100, cy - 50, 200, 60)
  // iris
  const ix = cx + 6 * side
  const iy = cy + 2
  const ir = ctx.createLinearGradient(0, iy - 34, 0, iy + 34)
  ir.addColorStop(0, '#2a2442')
  ir.addColorStop(0.45, '#5c5591')
  ir.addColorStop(1, '#a9a2d6')
  ctx.fillStyle = ir
  ctx.beginPath()
  ctx.ellipse(ix, iy, 30, 38, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#1d1830'
  ctx.lineWidth = 4
  ctx.stroke()
  // iris ring detail
  ctx.strokeStyle = 'rgba(200,195,240,0.5)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.ellipse(ix, iy + 6, 20, 24, 0, Math.PI * 0.15, Math.PI * 0.85)
  ctx.stroke()
  // pupil
  ctx.fillStyle = '#120f1c'
  ctx.beginPath()
  ctx.ellipse(ix, iy - 2, 12, 17, 0, 0, Math.PI * 2)
  ctx.fill()
  // highlights
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.ellipse(ix - 12 * side, iy - 16, 9, 7, -0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(ix + 12 * side, iy + 18, 4, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
  // heavy upper lash line with outer flick
  ctx.strokeStyle = '#17131f'
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.lineWidth = 15
  ctx.beginPath()
  ctx.moveTo(cx - 72 * side, cy + 4)
  ctx.bezierCurveTo(cx - 40 * side, cy - 36, cx + 40 * side, cy - 42, cx + 78 * side, cy - 14)
  ctx.lineTo(cx + 96 * side, cy - 24)
  ctx.stroke()
  ctx.lineWidth = 5
  ctx.beginPath()
  ctx.moveTo(cx + 74 * side, cy - 12)
  ctx.lineTo(cx + 90 * side, cy - 4)
  ctx.stroke()
  // lower lash
  ctx.lineWidth = 3
  ctx.strokeStyle = 'rgba(40,32,52,0.85)'
  ctx.beginPath()
  ctx.moveTo(cx - 40 * side, cy + 26)
  ctx.quadraticCurveTo(cx + 20 * side, cy + 34, cx + 62 * side, cy + 14)
  ctx.stroke()
  ctx.restore()
}

function drawBrow(ctx, cx, cy, side, mood) {
  const tilt = mood === 'angry' ? 26 : mood === 'hurt' ? -14 : 12
  ctx.strokeStyle = '#1b1f3b'
  ctx.lineCap = 'round'
  ctx.lineWidth = 12
  ctx.beginPath()
  ctx.moveTo(cx - 62 * side, cy + tilt)
  ctx.quadraticCurveTo(cx, cy - 10, cx + 70 * side, cy - 6)
  ctx.stroke()
}

export function makeFaceTexture(mood = 'neutral') {
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const ctx = c.getContext('2d')
  ctx.clearRect(0, 0, S, S)
  // features are drawn on a 1024 grid, then enlarged to read at game distance
  ctx.translate(S / 2, S * 0.5)
  ctx.scale(1.5, 1.5)
  ctx.translate(-S / 2, -S * 0.5)
  const cx = S / 2
  const eyeY = S * 0.43
  const dx = 128
  // left & right eyes (mirrored)
  drawBrow(ctx, cx - dx, eyeY - 98, -1, mood)
  drawBrow(ctx, cx + dx, eyeY - 98, 1, mood)
  for (const sd of [-1, 1]) {
    const ex = cx + sd * dx
    ctx.save()
    ctx.translate(ex, eyeY)
    ctx.scale(1.3, 1.3)
    ctx.translate(-ex, -eyeY)
    drawEye(ctx, ex, eyeY, sd, mood)
    ctx.restore()
  }
  // tiny under-eye mole (character mark)
  ctx.fillStyle = '#3a2c36'
  ctx.beginPath()
  ctx.arc(cx + dx + 58, eyeY + 52, 5, 0, Math.PI * 2)
  ctx.fill()
  // nose: a small shadow tick
  ctx.strokeStyle = 'rgba(150,100,95,0.8)'
  ctx.lineWidth = 5
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(cx + 6, S * 0.56)
  ctx.lineTo(cx - 4, S * 0.6)
  ctx.lineTo(cx + 8, S * 0.605)
  ctx.stroke()
  // mouth
  ctx.strokeStyle = '#5b3a3d'
  if (mood === 'angry' || mood === 'hurt') {
    ctx.fillStyle = '#4a2a30'
    ctx.beginPath()
    ctx.moveTo(cx - 34, S * 0.705)
    ctx.quadraticCurveTo(cx, S * 0.69, cx + 34, S * 0.705)
    ctx.quadraticCurveTo(cx, S * 0.75, cx - 34, S * 0.705)
    ctx.fill()
    ctx.fillStyle = '#f4efe8'
    ctx.fillRect(cx - 22, S * 0.697, 44, 7)
  } else {
    ctx.lineWidth = 6
    ctx.beginPath()
    ctx.moveTo(cx - 28, S * 0.705)
    ctx.quadraticCurveTo(cx + 4, S * 0.716, cx + 30, S * 0.7)
    ctx.stroke()
  }
  // soft cheek shading
  for (const sd of [-1, 1]) {
    const g = ctx.createRadialGradient(cx + sd * 170, S * 0.6, 4, cx + sd * 170, S * 0.6, 70)
    g.addColorStop(0, 'rgba(230,140,140,0.22)')
    g.addColorStop(1, 'rgba(230,140,140,0)')
    ctx.fillStyle = g
    ctx.fillRect(cx + sd * 170 - 80, S * 0.6 - 80, 160, 160)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

export function makeFaceGeometry(radius) {
  return new THREE.SphereGeometry(radius, 40, 30, FACE.PHI0, FACE.PHI_LEN, FACE.TH0, FACE.TH_LEN)
}

// ------------------------------------------------------------------ hair
const ROOT = new THREE.Color('#141833')
const BASE = new THREE.Color('#1f2445')
const TIP = new THREE.Color('#2c3360')
const VIOLET = new THREE.Color('#7a5ce0')

/**
 * One clump of hair: a curved, tapered, flattened tube.
 * pts: control points (head-local); w: root width; flat: thickness ratio
 */
function clumpGeometry(pts, w, flat, violet, segs = 10, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
  const frames = curve.computeFrenetFrames(segs, false)
  const pos = []
  const col = []
  const idx = []
  const p = new THREE.Vector3()
  const cA = new THREE.Color()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    curve.getPointAt(t, p)
    const N = frames.normals[i]
    const B = frames.binormals[i]
    // fat near the root, sharp point at the tip, slight bulge in the middle
    const r = w * Math.pow(1 - t, 0.85) * (1 + 0.25 * Math.sin(t * Math.PI))
    cA.copy(ROOT).lerp(BASE, Math.min(1, t * 2.5))
    if (t > 0.4) cA.lerp(violet ? VIOLET : TIP, (t - 0.4) / 0.6)
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r * flat
      pos.push(p.x + N.x * y + B.x * x, p.y + N.y * y + B.y * x, p.z + N.z * y + B.z * x)
      col.push(cA.r, cA.g, cA.b)
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < radial; k++) {
      const a = i * radial + k
      const b = i * radial + ((k + 1) % radial)
      const c = (i + 1) * radial + k
      const d = (i + 1) * radial + ((k + 1) % radial)
      idx.push(a, c, b, b, c, d)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  return g
}

function merge(geos) {
  const pos = []
  const col = []
  const idx = []
  let off = 0
  for (const g of geos) {
    const p = g.attributes.position.array
    const c = g.attributes.color.array
    for (let i = 0; i < p.length; i++) pos.push(p[i])
    for (let i = 0; i < c.length; i++) col.push(c[i])
    const ix = g.index.array
    for (let i = 0; i < ix.length; i++) idx.push(ix[i] + off)
    off += p.length / 3
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** dir on the scalp from (azimuth around Y from +Z, elevation from horizon) */
function scalp(az, el, r) {
  return new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(r)
}

/**
 * Builds two hair geometries (head-local, head radius ~0.26):
 * main = crown/sides/back, bangs = fringe that sways separately.
 */
export function makeHair(seed = 7) {
  const rng = mulberry32(seed)
  const R0 = 0.255
  const main = []
  const bangs = []
  const down = new THREE.Vector3(0, -1, 0)
  const add = (list, az, el, len, w, out, droop, curl, violet) => {
    const root = scalp(az, el, R0 * 0.92)
    const nrm = root.clone().normalize()
    const pts = [root]
    const dir = nrm.clone().multiplyScalar(out)
    const side = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az))
    let p = root.clone()
    for (let k = 1; k <= 4; k++) {
      const t = k / 4
      const step = dir.clone().addScaledVector(down, droop * t * t).addScaledVector(side, curl * t)
      step.normalize().multiplyScalar(len / 4)
      p = p.clone().add(step)
      // keep strands from sinking into the skull
      if (p.length() < R0 * 1.02) p.setLength(R0 * 1.02)
      pts.push(p)
    }
    list.push(clumpGeometry(pts, w, 0.5, violet))
  }
  // crown: messy spikes sweeping up and back
  for (let i = 0; i < 16; i++) {
    const az = Math.PI + (rng() - 0.5) * 2.6
    const el = 0.75 + rng() * 0.7
    add(main, az, el, 0.2 + rng() * 0.14, 0.05 + rng() * 0.02, 1.0, -0.15 + rng() * 0.3, (rng() - 0.5) * 0.9, rng() < 0.22)
  }
  // top front: tufts that stick up and fan out
  for (let i = 0; i < 9; i++) {
    const az = (rng() - 0.5) * 2.2
    const el = 1.05 + rng() * 0.35
    add(main, az, el, 0.16 + rng() * 0.1, 0.05, 1.0, 0.25 + rng() * 0.3, (rng() - 0.5) * 1.2, rng() < 0.3)
  }
  // sides: over the ears, falling down
  for (const sd of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const az = sd * (1.25 + rng() * 0.9)
      const el = 0.1 + rng() * 0.6
      add(main, az, el, 0.16 + rng() * 0.08, 0.045, 0.6, 1.4, sd * (rng() - 0.3) * 0.4, rng() < 0.2)
    }
  }
  // back / nape: longer clumps falling down
  for (let i = 0; i < 12; i++) {
    const az = Math.PI + (rng() - 0.5) * 2.0
    const el = -0.15 + rng() * 0.6
    add(main, az, el, 0.2 + rng() * 0.1, 0.055, 0.55, 1.6, (rng() - 0.5) * 0.8, rng() < 0.2)
  }
  // bangs: strands that follow the forehead curve and drape just above the eyes
  const bang = (az, rootEl, tipEl, off, w, violet, sweep = 0) => {
    const pts = [
      scalp(az, rootEl, R0 * 0.98),
      scalp(az + sweep * 0.3, (rootEl + tipEl) * 0.62, R0 * (1.05 + off)),
      scalp(az + sweep * 0.7, tipEl + (rootEl - tipEl) * 0.22, R0 * (1.07 + off)),
      scalp(az + sweep, tipEl, R0 * (1.05 + off * 0.5)),
    ]
    bangs.push(clumpGeometry(pts, w, 0.42, violet, 12))
  }
  for (let i = 0; i < 13; i++) {
    const az = -0.9 + (i / 12) * 1.8 + (rng() - 0.5) * 0.08
    const center = 1 - Math.abs(az) / 1.0
    const tipEl = 0.24 - center * 0.16 + (rng() - 0.5) * 0.06 // centre strands hang lowest
    bang(az, 1.15 + rng() * 0.12, tipEl, 0.01 + rng() * 0.03, 0.06, rng() < 0.25, (rng() - 0.5) * 0.25 - az * 0.12)
  }
  // a second, shorter layer for volume
  for (let i = 0; i < 8; i++) {
    const az = -0.7 + (i / 7) * 1.4
    bang(az, 1.25, 0.42 + rng() * 0.1, 0.06, 0.07, rng() < 0.2, (rng() - 0.5) * 0.2)
  }
  // side locks in front of the ears
  for (const sd of [-1, 1]) {
    bang(sd * 1.05, 0.9, -0.38, 0.04, 0.055, false, sd * 0.12)
    bang(sd * 1.22, 0.8, -0.3, 0.05, 0.05, true, sd * 0.1)
  }  return { main: merge(main), bangs: merge(bangs) }
}
