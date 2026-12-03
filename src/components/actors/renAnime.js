// Anime detail pass for the Ren Arata GLB (REF-01):
//  - a hand-painted anime face (large eyes with lash line + iris + highlights,
//    brows, nose and mouth strokes, the mole under his left eye) projected as a
//    decal onto the real face mesh, with open / focus / closed frames
//  - sculpted hair: ~45 tapered, ridged clumps (fewer, bigger, sharper shapes
//    instead of thin cards), dark navy with violet tips, on head + bangs bones
// Coordinates are model space in the rest pose (character faces +Z, +X = his left).
import * as THREE from 'three'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { addOutlines } from '../../game/render/outline'

// measured from the GLB (see the rig probe): head skin spans x ±0.101, y 1.495–1.743, z −0.119…0.094
const HEAD = { c: new THREE.Vector3(0, 1.655, -0.012), r: new THREE.Vector3(0.107, 0.104, 0.114) }
const FACE_BOX = { cx: 0, cy: 1.615, w: 0.2, h: 0.24 }
const FRAMES = ['open', 'focus', 'closed']
const PX = 512

const INK = '#16111f'
let IRIS_TOP = '#2c2552'
let IRIS_BOT = '#a49cc8'

/** colour presets: REN is the sheet (Boss 01); PROTAGONIST is the player's temporary default until the character creator (Phase 08) */
export const PALETTES = {
  ren: { hair: '#14172c', tip: '#352c78', irisTop: '#2c2552', irisBot: '#a49cc8', skin: '#e7d5c6', materials: {} },
  protagonist: {
    hair: '#2a1f1c',
    tip: '#7a4a2e',
    irisTop: '#1f3c45',
    irisBot: '#8fd8d8',
    skin: '#ecd8c6',
    // teal replaces Ren's violet so the player never reads as the boss
    materials: { M_coat: '#2b303a', M_coat_dark: '#1e2229', M_violet: '#2fb8c9', M_strap: '#3a3226', M_glove: '#2a2622', M_pants: '#2c3038' },
  },
}

// ---------------------------------------------------------------- face painting
function toPx(x, y) {
  return [(x / FACE_BOX.w + 0.5) * PX, (1 - ((y - (FACE_BOX.cy - FACE_BOX.h / 2)) / FACE_BOX.h)) * PX]
}
const mPx = (m) => (m / FACE_BOX.w) * PX // metres → px (x and y scales are close; use width)

function stroke(g, pts, width, color, taper = true) {
  // tapered brush stroke through points (px)
  g.fillStyle = color
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = i / (pts.length - 1)
    const t1 = (i + 1) / (pts.length - 1)
    const w0 = taper ? width * Math.sin(Math.PI * (0.12 + t0 * 0.76)) : width
    const w1 = taper ? width * Math.sin(Math.PI * (0.12 + t1 * 0.76)) : width
    const [ax, ay] = pts[i]
    const [bx, by] = pts[i + 1]
    const dx = bx - ax
    const dy = by - ay
    const l = Math.hypot(dx, dy) || 1
    const nx = -dy / l
    const ny = dx / l
    g.beginPath()
    g.moveTo(ax + (nx * w0) / 2, ay + (ny * w0) / 2)
    g.lineTo(bx + (nx * w1) / 2, by + (ny * w1) / 2)
    g.lineTo(bx - (nx * w1) / 2, by - (ny * w1) / 2)
    g.lineTo(ax - (nx * w0) / 2, ay - (ny * w0) / 2)
    g.closePath()
    g.fill()
    g.beginPath()
    g.arc(bx, by, w1 / 2, 0, Math.PI * 2)
    g.fill()
  }
}
function bez(p0, p1, p2, n = 16) {
  const out = []
  for (let i = 0; i <= n; i++) {
    const t = i / n
    const a = (1 - t) * (1 - t)
    const b = 2 * (1 - t) * t
    const c = t * t
    out.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1]])
  }
  return out
}

/** one eye; side = +1 his left (screen right), −1 his right */
function paintEye(g, side, frame) {
  const ex = 0.04 * side
  const ey = 1.629
  const W = 0.047
  const open = frame === 'open' ? 1 : frame === 'focus' ? 0.62 : 0
  const [cx, cy] = toPx(ex, ey)
  const hw = mPx(W / 2)
  const hh = mPx(0.019)
  // corners: inner corner slightly lower, outer corner higher (sharp, focused look)
  const inner = [cx - hw * side, cy + hh * 0.25]
  const outer = [cx + hw * side * 1.05, cy - hh * 0.35]
  const topY = cy - hh * (0.2 + 1.25 * open)
  const botY = cy + hh * 0.9
  if (open > 0) {
    // ---- sclera (almond) ----
    g.save()
    g.beginPath()
    g.moveTo(...inner)
    g.quadraticCurveTo(cx - hw * 0.1 * side, topY - hh * 0.25, ...outer)
    g.quadraticCurveTo(cx + hw * 0.35 * side, botY + hh * 0.25, ...inner)
    g.closePath()
    g.fillStyle = '#f3eff6'
    g.fill()
    g.clip()
    // lid shadow band
    g.fillStyle = 'rgba(150,135,190,0.55)'
    g.fillRect(cx - hw * 1.4, topY - hh, hw * 2.8, hh * 0.95)
    // ---- iris: tall ellipse, gradient, ring ----
    const ix = cx + hw * 0.08 * side
    const iy = cy + hh * 0.1
    const irx = hw * 0.46
    const iry = hh * 1.32
    const grad = g.createLinearGradient(0, iy - iry, 0, iy + iry)
    grad.addColorStop(0, IRIS_TOP)
    grad.addColorStop(0.55, '#5d5394')
    grad.addColorStop(1, IRIS_BOT)
    g.beginPath()
    g.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2)
    g.fillStyle = grad
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = '#1d1838'
    g.stroke()
    // pupil
    g.beginPath()
    g.ellipse(ix, iy - iry * 0.05, irx * 0.42, iry * 0.5, 0, 0, Math.PI * 2)
    g.fillStyle = '#120e22'
    g.fill()
    // lower iris glow
    g.beginPath()
    g.ellipse(ix, iy + iry * 0.55, irx * 0.6, iry * 0.25, 0, 0, Math.PI * 2)
    g.fillStyle = 'rgba(200,190,240,0.45)'
    g.fill()
    // highlights
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.ellipse(ix - irx * 0.35 * side, iy - iry * 0.35, irx * 0.28, iry * 0.17, -0.4 * side, 0, Math.PI * 2)
    g.fill()
    g.beginPath()
    g.arc(ix + irx * 0.4 * side, iy + iry * 0.35, irx * 0.12, 0, Math.PI * 2)
    g.fill()
    g.restore()
  }
  // ---- upper lash line: heavy, tapered, with an outer flick ----
  const lidMid = [cx - hw * 0.05 * side, topY - hh * (open > 0 ? 0.32 : -0.55)]
  const flick = [outer[0] + hw * 0.32 * side, outer[1] - hh * 0.28]
  stroke(g, bez(inner, lidMid, outer, 18), open > 0 ? mPx(0.0042) : mPx(0.0036), INK)
  stroke(g, bez(outer, [outer[0] + hw * 0.14 * side, outer[1] - hh * 0.05], flick, 6), mPx(0.0032), INK)
  if (open > 0) {
    // lower lash: thin, outer half
    stroke(g, bez([cx + hw * 0.1 * side, botY + hh * 0.05], [cx + hw * 0.7 * side, botY - hh * 0.05], [outer[0] - hw * 0.02 * side, outer[1] + hh * 0.45], 10), mPx(0.0016), INK)
    // double-lid crease
    stroke(g, bez([cx - hw * 0.4 * side, topY - hh * 0.85], [cx + hw * 0.2 * side, topY - hh * 1.35], [outer[0] - hw * 0.1 * side, outer[1] - hh * 1.0], 10), mPx(0.0011), 'rgba(60,40,70,0.55)')
  } else {
    // closed: lashes hang below the arc
    for (let i = 1; i < 4; i++) {
      const t = i / 4
      const p = [inner[0] + (outer[0] - inner[0]) * t, inner[1] + (outer[1] - inner[1]) * t + hh * 0.35]
      stroke(g, [p, [p[0] + hw * 0.05 * side, p[1] + hh * 0.45]], mPx(0.0012), INK, false)
    }
  }
}

function paintBrow(g, side, frame) {
  const down = frame === 'focus' ? 0.004 : frame === 'closed' ? -0.001 : 0
  const a = toPx(0.014 * side, 1.664 - down * 1.4)
  const b = toPx(0.045 * side, 1.676 - down * 0.3)
  const c = toPx(0.074 * side, 1.668)
  stroke(g, bez(a, b, c, 14), mPx(0.0045), '#1b1630')
}

function paintFace(g, frame, oy) {
  g.save()
  g.translate(0, oy)
  g.clearRect(0, 0, PX, PX)
  for (const s of [-1, 1]) {
    paintBrow(g, s, frame)
    paintEye(g, s, frame)
  }
  // nose: a single shadow tick on his right side + soft shade under the tip
  stroke(g, bez(toPx(0.006, 1.603), toPx(0.0075, 1.592), toPx(0.003, 1.585), 8), mPx(0.0018), 'rgba(120,80,90,0.7)')
  g.fillStyle = 'rgba(170,120,130,0.28)'
  g.beginPath()
  g.ellipse(...toPx(0, 1.582), mPx(0.007), mPx(0.0028), 0, 0, Math.PI * 2)
  g.fill()
  // mouth: short line, slightly down at the corners (calm / serious), lower-lip shade
  stroke(g, bez(toPx(-0.0125, 1.5555), toPx(0, 1.5585), toPx(0.0125, 1.5555), 10), mPx(0.002), '#5a3d4a')
  g.fillStyle = 'rgba(180,120,130,0.25)'
  g.beginPath()
  g.ellipse(...toPx(0, 1.5505), mPx(0.007), mPx(0.002), 0, 0, Math.PI * 2)
  g.fill()
  // mole under his left eye (REF-01 detail panel)
  g.fillStyle = '#2b1f2c'
  g.beginPath()
  g.arc(...toPx(0.06, 1.603), mPx(0.0016), 0, Math.PI * 2)
  g.fill()
  g.restore()
}

function makeFaceTexture() {
  const c = document.createElement('canvas')
  c.width = PX
  c.height = PX * FRAMES.length
  const g = c.getContext('2d')
  FRAMES.forEach((f, i) => paintFace(g, f, i * PX))
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.repeat.set(1, 1 / FRAMES.length)
  tex.offset.set(0, (FRAMES.length - 1) / FRAMES.length)
  return tex
}

/** project the face texture onto the head skin (rest pose) */
function buildFace(skinMesh, headBone) {
  // a rest-pose, non-skinned copy of the skin to project onto
  const geo = skinMesh.geometry.clone()
  geo.applyMatrix4(skinMesh.bindMatrix)
  geo.deleteAttribute('skinIndex')
  geo.deleteAttribute('skinWeight')
  const tmp = new THREE.Mesh(geo)
  tmp.updateMatrixWorld(true)
  const decal = new DecalGeometry(tmp, new THREE.Vector3(FACE_BOX.cx, FACE_BOX.cy, 0.08), new THREE.Euler(0, 0, 0), new THREE.Vector3(FACE_BOX.w, FACE_BOX.h, 0.12))
  // keep only front-facing triangles (DecalGeometry also catches the sides of the head)
  const pos = decal.attributes.position
  const nor = decal.attributes.normal
  const uv = decal.attributes.uv
  const keepP = []
  const keepN = []
  const keepU = []
  for (let i = 0; i < pos.count; i += 3) {
    const nz = (nor.getZ(i) + nor.getZ(i + 1) + nor.getZ(i + 2)) / 3
    if (nz < 0.25) continue
    for (let k = 0; k < 3; k++) {
      keepP.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k))
      keepN.push(nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k))
      keepU.push(uv.getX(i + k), uv.getY(i + k))
    }
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.Float32BufferAttribute(keepP, 3))
  out.setAttribute('normal', new THREE.Float32BufferAttribute(keepN, 3))
  out.setAttribute('uv', new THREE.Float32BufferAttribute(keepU, 2))
  geo.dispose()
  decal.dispose()
  const tex = makeFaceTexture()
  const mat = createToonMaterial({ color: '#ffffff', map: tex, transparent: true, shadowTint: '#c99aa8', bands: [0.32, 0.5], mid: 0.75, flatten: 0.45, rimStrength: 0 })
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -4
  mat.polygonOffsetUnits = -4
  mat.depthWrite = false
  const mesh = new THREE.Mesh(out, mat)
  mesh.name = 'REN_face_paint'
  mesh.userData.noOutline = true
  mesh.renderOrder = 2
  attachRigid(headBone, mesh)
  return {
    mesh,
    setFrame(name) {
      const i = Math.max(0, FRAMES.indexOf(name))
      tex.offset.y = (FRAMES.length - 1 - i) / FRAMES.length
    },
  }
}

// ---------------------------------------------------------------- hair
function rng(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}
const DEG = Math.PI / 180

// shrink-wrap: distance from the head centre to the real skin along a direction (set in applyAnimeDetail)
let skinProbe = null
const _ray = new THREE.Raycaster()
function skinDist(d) {
  const ell = 1 / Math.sqrt((d.x / HEAD.r.x) ** 2 + (d.y / HEAD.r.y) ** 2 + (d.z / HEAD.r.z) ** 2)
  if (!skinProbe) return ell
  _ray.set(HEAD.c, d)
  _ray.far = 0.3
  const hits = _ray.intersectObject(skinProbe, false)
  // farthest skin hit within reach (the head surface, not inner mouth / eye sockets)
  let best = 0
  for (const h of hits) if (h.distance > best && h.distance < ell * 1.6) best = h.distance
  return best > 0 ? Math.max(best, ell * 0.85) : ell
}

/** point on the hair cap (skin + margin); az 0 = front (+Z), + toward his left (+X) */
function capPoint(az, el, k = 1, out = new THREE.Vector3()) {
  const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  return out.copy(HEAD.c).addScaledVector(d, (skinDist(d) + 0.009) * k)
}

const BASE = new THREE.Color('#14172c')
const TIP = new THREE.Color('#352c78')
function usePalette(pal) {
  BASE.set(pal.hair)
  TIP.set(pal.tip)
  IRIS_TOP = pal.irisTop
  IRIS_BOT = pal.irisBot
}

/** tapered, ridged clump along a bent spine */
function clump({ root, dir, len, width, thick = 0.012, bend = new THREE.Vector3(), segs = 9 }) {
  const radial = root.clone().sub(HEAD.c).normalize()
  const pts = []
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    pts.push(root.clone().addScaledVector(dir, len * t).addScaledVector(bend, len * t * t))
  }
  const pos = []
  const col = []
  const idx = []
  const ring = 4
  const c = new THREE.Color()
  for (let i = 0; i <= segs; i++) {
    const t = i / segs
    const p = pts[i]
    const T = (i < segs ? pts[i + 1].clone().sub(p) : p.clone().sub(pts[i - 1])).normalize()
    const S = new THREE.Vector3().crossVectors(T, radial).normalize()
    const N = new THREE.Vector3().crossVectors(S, T).normalize()
    // width: full near the root, sharp point at the tip
    const w = width * Math.pow(1 - t, 0.85) * (0.75 + 0.25 * Math.min(1, t * 6))
    const h = thick * Math.pow(1 - t, 0.7)
    const v = [p.clone().addScaledVector(S, w), p.clone().addScaledVector(N, h), p.clone().addScaledVector(S, -w), p.clone().addScaledVector(N, -h * 0.35)]
    c.copy(BASE).lerp(TIP, THREE.MathUtils.smoothstep(t, 0.6, 1) * 0.7)
    for (const q of v) {
      pos.push(q.x, q.y, q.z)
      col.push(c.r, c.g, c.b)
    }
  }
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < ring; k++) {
      const a = i * ring + k
      const b = i * ring + ((k + 1) % ring)
      const a2 = a + ring
      const b2 = b + ring
      idx.push(a, a2, b, b, a2, b2)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** skull cap that carries the clumps; vertices below the hairline sink inside the head */
function capGeometry() {
  const g = new THREE.SphereGeometry(1, 40, 28)
  const p = g.attributes.position
  const col = []
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const az = Math.atan2(v.x, v.z)
    const el = Math.asin(THREE.MathUtils.clamp(v.y, -1, 1))
    const a = Math.abs(az) / DEG
    // hairline: high on the forehead, around the ears at the sides, down to the nape at the back
    const line = a < 55 ? 28 : a < 88 ? THREE.MathUtils.lerp(28, 0, (a - 55) / 33) : a < 125 ? THREE.MathUtils.lerp(0, -48, (a - 88) / 37) : -58
    const inside = el * (1 / DEG) < line
    // shrink-wrapped onto the skin (+ margin); below the hairline it sinks inside the head
    const d = v.clone().normalize()
    const r = inside ? skinDist(d) * 0.8 : skinDist(d) + 0.007
    p.setXYZ(i, HEAD.c.x + d.x * r, HEAD.c.y + d.y * r, HEAD.c.z + d.z * r)
    col.push(BASE.r, BASE.g, BASE.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  g.computeVertexNormals()
  return g
}

function buildHair(headBone, bangsBone) {
  const r = rng(1906)
  const jitter = (a) => (r() - 0.5) * 2 * a
  const head = [capGeometry()]
  const bangs = []
  const down = new THREE.Vector3(0, -1, 0)
  const back = new THREE.Vector3(0, 0, -1)
  // ---- bangs: short and forward, tips resting just above the eyes (REF-01) ----
  const bangAz = [-56, -40, -25, -11, 3, 17, 31, 46, 60]
  bangAz.forEach((azd, i) => {
    const az = (azd + jitter(3)) * DEG
    const root = capPoint(az, (42 + jitter(4)) * DEG, 0.98)
    const overEye = Math.abs(Math.abs(azd) - 30) < 9
    const len = (overEye ? 0.054 : 0.074) + jitter(0.008) + (i === 4 ? 0.014 : 0)
    const dir = new THREE.Vector3(Math.sin(az) * 0.3, -0.42, 0.86).normalize()
    bangs.push(clump({ root, dir, len, width: 0.03 + jitter(0.004), thick: 0.012, bend: new THREE.Vector3(Math.sin(az) * 0.15, -0.38, -0.12) }))
  })
  // ---- sides: down past the temples to the ear line, tips flick out ----
  for (const s of [-1, 1]) {
    ;[72, 92, 112, 128, 142].forEach((azd, i) => {
      const az = s * (azd + jitter(4)) * DEG
      const root = capPoint(az, (24 - Math.min(i, 3) * 7 + jitter(4)) * DEG, 0.98)
      const radial = root.clone().sub(HEAD.c).setY(0).normalize()
      const dir = radial.clone().multiplyScalar(0.5).addScaledVector(down, 0.85).addScaledVector(back, 0.08).normalize()
      head.push(clump({ root, dir, len: 0.085 + jitter(0.012), width: 0.034 + jitter(0.004), thick: 0.013, bend: radial.clone().multiplyScalar(0.35) }))
    })
  }
  // ---- behind the ears: short locks hanging over the side of the skull ----
  for (const s of [-1, 1]) {
    ;[100, 118].forEach((azd) => {
      const az = s * (azd + jitter(3)) * DEG
      const root = capPoint(az, (4 + jitter(4)) * DEG, 0.99)
      const radial = root.clone().sub(HEAD.c).setY(0).normalize()
      const dir = radial.clone().multiplyScalar(0.3).addScaledVector(down, 0.95).normalize()
      head.push(clump({ root, dir, len: 0.075 + jitter(0.01), width: 0.036, thick: 0.012, bend: radial.clone().multiplyScalar(0.3) }))
    })
  }
  // ---- back: overlapping rows down to the nape ----
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 7 + row; i++) {
      const az = (118 + i * (124 / (6 + row)) + jitter(5) + row * 6) * DEG
      const root = capPoint(az, ([34, 8, -18][row]) * DEG + jitter(5) * DEG, 0.98)
      const radial = root.clone().sub(HEAD.c).normalize()
      const dir = radial.clone().multiplyScalar(0.6).addScaledVector(down, 0.75).normalize()
      head.push(clump({ root, dir, len: 0.105 + jitter(0.015) + row * 0.015, width: 0.036 + jitter(0.005), thick: 0.014, bend: radial.clone().multiplyScalar(0.35) }))
    }
  }
  // ---- crown: messy volume swept back, not a starburst ----
  for (let i = 0; i < 10; i++) {
    const az = (i * 36 + jitter(14)) * DEG
    const el = (62 + jitter(10)) * DEG
    const root = capPoint(az, el, 0.97)
    const radial = root.clone().sub(HEAD.c).normalize()
    const dir = radial.clone().multiplyScalar(0.6).addScaledVector(back, 0.6).add(new THREE.Vector3(0, 0.1, 0)).normalize()
    head.push(clump({ root, dir, len: 0.08 + jitter(0.015), width: 0.038 + jitter(0.005), thick: 0.015, bend: back.clone().multiplyScalar(0.3).addScaledVector(down, 0.35) }))
  }
  // ---- a few locks that stick out at the upper sides / back (silhouette) ----
  for (let i = 0; i < 6; i++) {
    const az = (100 + i * 28 + jitter(8)) * DEG * (i % 2 ? 1 : -1)
    const root = capPoint(az, (44 + jitter(6)) * DEG, 0.98)
    const radial = root.clone().sub(HEAD.c).normalize()
    const dir = radial.clone().addScaledVector(down, 0.35).normalize()
    head.push(clump({ root, dir, len: 0.075 + jitter(0.012), width: 0.032 + jitter(0.004), thick: 0.013, bend: down.clone().multiplyScalar(0.3) }))
  }  const mat = createToonMaterial({ color: '#ffffff', shadowTint: '#2d2860', rimStrength: 0.25, rimColor: '#a99bff', bands: [0.4, 0.62], mid: 0.5, hairRing: { color: '#9d90e8', strength: 0.32, height: 0.52, width: 0.055 } })
  mat.vertexColors = true
  mat.side = THREE.DoubleSide
  const headMesh = new THREE.Mesh(mergeGeometries(head), mat)
  const bangsMesh = new THREE.Mesh(mergeGeometries(bangs), mat)
  headMesh.name = 'REN_hair_anime'
  bangsMesh.name = 'REN_bangs_anime'
  for (const m of [headMesh, bangsMesh]) {
    m.castShadow = true
    m.frustumCulled = false
  }
  attachRigid(headBone, headMesh)
  attachRigid(bangsBone || headBone, bangsMesh)
  return { headMesh, bangsMesh }
}

function buildEarring(headBone) {
  const metal = createToonMaterial({ color: '#c9ccd6', shadowTint: '#6c63a0', rimStrength: 0.5, rimColor: '#ffffff' })
  const g = new THREE.Group()
  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.0085, 0.0016, 6, 20), metal)
  hoop.position.set(0.104, 1.6, -0.006)
  hoop.rotation.y = Math.PI / 2
  const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.006, 0.0014, 6, 16), metal)
  cuff.position.set(0.103, 1.622, -0.012)
  cuff.rotation.y = Math.PI / 2
  g.add(hoop, cuff)
  g.traverse((o) => (o.userData.noOutline = true))
  attachRigid(headBone, g)
  return g
}

/** parent `obj` (built in rest-pose model space) under `bone`, keeping its rest placement */
function attachRigid(bone, obj) {
  bone.updateMatrixWorld(true)
  const inv = bone.matrixWorld.clone().invert()
  obj.applyMatrix4(inv)
  bone.add(obj)
}

const OLD_PARTS = /^REN_(bangs_\d|body_(2|3|13|14))(_outline)?$/

/** apply the anime pass to a set-up rig (call once, in the rest pose) */
export function applyAnimeDetail(rig, palette = PALETTES.ren) {
  usePalette(palette)
  const { scene, bones } = rig
  let skin = null
  scene.traverse((o) => {
    if (o.isSkinnedMesh && o.name === 'REN_body_1') skin = o
  })
  // old tiny eyes, lip strip and card hair are replaced
  scene.traverse((o) => {
    if (OLD_PARTS.test(o.name)) o.visible = false
  })
  for (const e of rig.eyes) e.visible = false
  // material recolours for this preset (cloth, trims, gear)
  scene.traverse((o) => {
    if (!o.isMesh || !o.material || o.userData.isOutline) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const col = palette.materials[m.name]
      if (col) {
        m.color.set(col)
        if (m.name === 'M_violet') m.emissive?.set(col)
      }
    }
  })
  // warmer skin per the sheet palette (#E7D5C6)
  if (skin) {
    const m = Array.isArray(skin.material) ? skin.material[0] : skin.material
    m.color.set(palette.skin)
    if (m.userData.toon) m.userData.toon.uShadowTint.value.set('#c99aa8')
  }
  // rest-pose skin used to shrink-wrap the hair cap
  if (skin) {
    const g = skin.geometry.clone()
    g.applyMatrix4(skin.bindMatrix)
    skinProbe = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    skinProbe.updateMatrixWorld(true)
  }
  const face = skin ? buildFace(skin, bones.head) : null
  const hair = buildHair(bones.head, bones.bangs)
  const ear = null // the GLB already carries the hoop + cuff (M_metal on the head)
  if (skinProbe) skinProbe.geometry.dispose()
  skinProbe = null
  // hull outlines for the new hair (silhouette + clump separation lines)
  const ol = addOutlines(hair.headMesh.parent, { exclude: /^(?!REN_hair_anime$)/, width: 0.0026 })
  const ol2 = addOutlines(hair.bangsMesh.parent, { exclude: /^(?!REN_bangs_anime$)/, width: 0.0026 })
  rig.face = face
  rig.hairMeshes = [hair.headMesh, hair.bangsMesh]
  rig.anime = { face, hair, ear, outlines: [ol, ol2] }
  return rig.anime
}
