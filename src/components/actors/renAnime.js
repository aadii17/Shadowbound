// Anime detail pass for the Ren-rig GLB (REF-01), parametric for the
// character creator (Phase 08):
//  - painted anime face decal on the real face mesh (open / focus / closed
//    frames), repaintable: eye shape, iris colour, highlight style, glow,
//    brows, marks
//  - sculpted clump hair in several styles, base + highlight colours,
//    rebuildable at runtime (uses the bones' rest matrices)
// Coordinates are model space in the rest pose (character faces +Z, +X = his left).
import * as THREE from 'three'
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { addOutlines } from '../../game/render/outline'

// measured from the GLB: head skin spans x ±0.101, y 1.495–1.743, z −0.119…0.094
const HEAD = { c: new THREE.Vector3(0, 1.655, -0.012), r: new THREE.Vector3(0.107, 0.104, 0.114) }
const FACE_BOX = { cx: 0, cy: 1.615, w: 0.2, h: 0.24 }
const FRAMES = ['open', 'focus', 'closed']
const PX = 512
const INK = '#16111f'

/** colour presets for whole rigs: REN is the sheet (Boss 01); PROTAGONIST is the player default */
export const PALETTES = {
  ren: { hair: '#14172c', tip: '#352c78', iris: '#8f88c0', skin: '#e7d5c6', mark: 'mole', brows: 'angled', eyeShape: 'sharp', highlight: 'double', materials: {} },
  protagonist: {
    hair: '#2a1f1c',
    tip: '#7a4a2e',
    iris: '#5fb8c0',
    skin: '#ecd8c6',
    mark: 'none',
    brows: 'angled',
    eyeShape: 'sharp',
    highlight: 'double',
    materials: { M_coat: '#2b303a', M_coat_dark: '#1e2229', M_violet: '#2fb8c9', M_strap: '#3a3226', M_glove: '#2a2622', M_pants: '#2c3038' },
  },
}

// ---------------------------------------------------------------- face painting
let LOOK = { iris: '#8f88c0', eyeShape: 'sharp', highlight: 'double', glow: false, brows: 'angled', mark: 'mole' }

function toPx(x, y) {
  return [(x / FACE_BOX.w + 0.5) * PX, (1 - (y - (FACE_BOX.cy - FACE_BOX.h / 2)) / FACE_BOX.h) * PX]
}
const mPx = (m) => (m / FACE_BOX.w) * PX

function stroke(g, pts, width, color, taper = true) {
  g.fillStyle = color
  for (let i = 0; i < pts.length - 1; i++) {
    const t0 = i / (pts.length - 1)
    const t1 = (i + 1) / (pts.length - 1)
    const w0 = taper ? width * Math.sin(Math.PI * (0.12 + t0 * 0.76)) : width
    const w1 = taper ? width * Math.sin(Math.PI * (0.12 + t1 * 0.76)) : width
    const [ax, ay] = pts[i]
    const [bx, by] = pts[i + 1]
    const l = Math.hypot(bx - ax, by - ay) || 1
    const nx = -(by - ay) / l
    const ny = (bx - ax) / l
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

const EYE_SHAPES = {
  // height of the open lid, corner tilt (outer up), iris height
  sharp: { open: 1.25, tilt: 0.35, iris: 1.32, w: 0.047 },
  round: { open: 1.6, tilt: 0.12, iris: 1.45, w: 0.046 },
  narrow: { open: 0.95, tilt: 0.5, iris: 1.15, w: 0.05 },
}

function paintEye(g, side, frame) {
  const sh = EYE_SHAPES[LOOK.eyeShape] || EYE_SHAPES.sharp
  const ex = 0.04 * side
  const ey = 1.629
  const open = frame === 'open' ? 1 : frame === 'focus' ? 0.62 : 0
  const [cx, cy] = toPx(ex, ey)
  const hw = mPx(sh.w / 2)
  const hh = mPx(0.019)
  const inner = [cx - hw * side, cy + hh * 0.25]
  const outer = [cx + hw * side * 1.05, cy - hh * sh.tilt]
  const topY = cy - hh * (0.2 + sh.open * open)
  const botY = cy + hh * 0.9
  const iris = new THREE.Color(LOOK.iris)
  const top = '#' + iris.clone().multiplyScalar(0.32).getHexString()
  const mid = '#' + iris.clone().multiplyScalar(0.62).getHexString()
  const bot = '#' + iris.clone().lerp(new THREE.Color('#ffffff'), 0.25).getHexString()
  if (open > 0) {
    g.save()
    g.beginPath()
    g.moveTo(...inner)
    g.quadraticCurveTo(cx - hw * 0.1 * side, topY - hh * 0.25, ...outer)
    g.quadraticCurveTo(cx + hw * 0.35 * side, botY + hh * 0.25, ...inner)
    g.closePath()
    g.fillStyle = '#f3eff6'
    g.fill()
    g.clip()
    g.fillStyle = 'rgba(150,135,190,0.55)'
    g.fillRect(cx - hw * 1.4, topY - hh, hw * 2.8, hh * 0.95)
    const ix = cx + hw * 0.08 * side
    const iy = cy + hh * 0.1
    const irx = hw * 0.46
    const iry = hh * sh.iris
    if (LOOK.glow) {
      const glow = g.createRadialGradient(ix, iy, irx * 0.4, ix, iy, irx * 1.6)
      glow.addColorStop(0, '#' + iris.getHexString())
      glow.addColorStop(1, 'rgba(255,255,255,0)')
      g.fillStyle = glow
      g.fillRect(ix - irx * 2, iy - iry * 2, irx * 4, iry * 4)
    }
    const grad = g.createLinearGradient(0, iy - iry, 0, iy + iry)
    grad.addColorStop(0, top)
    grad.addColorStop(0.55, mid)
    grad.addColorStop(1, LOOK.glow ? '#ffffff' : bot)
    g.beginPath()
    g.ellipse(ix, iy, irx, iry, 0, 0, Math.PI * 2)
    g.fillStyle = grad
    g.fill()
    g.lineWidth = 3
    g.strokeStyle = top
    g.stroke()
    g.beginPath()
    g.ellipse(ix, iy - iry * 0.05, irx * (LOOK.glow ? 0.25 : 0.42), iry * 0.5, 0, 0, Math.PI * 2)
    g.fillStyle = '#120e22'
    g.fill()
    g.beginPath()
    g.ellipse(ix, iy + iry * 0.55, irx * 0.6, iry * 0.25, 0, 0, Math.PI * 2)
    g.fillStyle = 'rgba(230,225,255,0.4)'
    g.fill()
    // highlight style
    g.fillStyle = '#ffffff'
    if (LOOK.highlight === 'star') {
      const sx = ix - irx * 0.3 * side
      const sy = iy - iry * 0.32
      const R = irx * 0.34
      g.beginPath()
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 - Math.PI / 2
        const rr = k % 2 ? R * 0.35 : R
        g.lineTo(sx + Math.cos(a) * rr, sy + Math.sin(a) * rr)
      }
      g.fill()
    } else {
      g.beginPath()
      g.ellipse(ix - irx * 0.35 * side, iy - iry * 0.35, irx * 0.28, iry * 0.17, -0.4 * side, 0, Math.PI * 2)
      g.fill()
      if (LOOK.highlight === 'double') {
        g.beginPath()
        g.arc(ix + irx * 0.4 * side, iy + iry * 0.35, irx * 0.12, 0, Math.PI * 2)
        g.fill()
      }
    }
    g.restore()
  }
  const lidMid = [cx - hw * 0.05 * side, topY - hh * (open > 0 ? 0.32 : -0.55)]
  const flick = [outer[0] + hw * 0.32 * side, outer[1] - hh * 0.28]
  stroke(g, bez(inner, lidMid, outer, 18), open > 0 ? mPx(0.0042) : mPx(0.0036), INK)
  stroke(g, bez(outer, [outer[0] + hw * 0.14 * side, outer[1] - hh * 0.05], flick, 6), mPx(0.0032), INK)
  if (open > 0) {
    stroke(g, bez([cx + hw * 0.1 * side, botY + hh * 0.05], [cx + hw * 0.7 * side, botY - hh * 0.05], [outer[0] - hw * 0.02 * side, outer[1] + hh * 0.45], 10), mPx(0.0016), INK)
    stroke(g, bez([cx - hw * 0.4 * side, topY - hh * 0.85], [cx + hw * 0.2 * side, topY - hh * 1.35], [outer[0] - hw * 0.1 * side, outer[1] - hh * 1.0], 10), mPx(0.0011), 'rgba(60,40,70,0.55)')
  } else {
    for (let i = 1; i < 4; i++) {
      const t = i / 4
      const p = [inner[0] + (outer[0] - inner[0]) * t, inner[1] + (outer[1] - inner[1]) * t + hh * 0.35]
      stroke(g, [p, [p[0] + hw * 0.05 * side, p[1] + hh * 0.45]], mPx(0.0012), INK, false)
    }
  }
}

function paintBrow(g, side, frame) {
  const down = frame === 'focus' ? 0.004 : frame === 'closed' ? -0.001 : 0
  const st = LOOK.brows
  // angled: inner end low (focused); straight: level; soft: arched and thinner
  const innerY = st === 'angled' ? 1.664 : st === 'straight' ? 1.67 : 1.668
  const midY = st === 'soft' ? 1.68 : st === 'straight' ? 1.672 : 1.676
  const outerY = st === 'straight' ? 1.669 : 1.668
  const a = toPx(0.014 * side, innerY - down * 1.4)
  const b = toPx(0.045 * side, midY - down * 0.3)
  const c = toPx(0.074 * side, outerY)
  stroke(g, bez(a, b, c, 14), mPx(st === 'soft' ? 0.0032 : 0.0045), '#1b1630')
}

function paintMarks(g) {
  if (LOOK.mark === 'mole') {
    g.fillStyle = '#2b1f2c'
    g.beginPath()
    g.arc(...toPx(0.06, 1.603), mPx(0.0016), 0, Math.PI * 2)
    g.fill()
  } else if (LOOK.mark === 'markings') {
    // two fine cheek lines each side
    for (const s of [-1, 1])
      for (let k = 0; k < 2; k++) stroke(g, bez(toPx(0.052 * s, 1.598 - k * 0.006), toPx(0.066 * s, 1.596 - k * 0.006), toPx(0.08 * s, 1.6 - k * 0.006), 8), mPx(0.0018), '#b0384a')
  } else if (LOOK.mark === 'scar') {
    stroke(g, bez(toPx(-0.03, 1.612), toPx(0, 1.6), toPx(0.03, 1.588), 10), mPx(0.0016), 'rgba(140,70,80,0.8)')
  }
}

function paintFace(g, frame, oy) {
  g.save()
  g.translate(0, oy)
  g.clearRect(0, 0, PX, PX)
  for (const s of [-1, 1]) {
    paintBrow(g, s, frame)
    paintEye(g, s, frame)
  }
  stroke(g, bez(toPx(0.006, 1.603), toPx(0.0075, 1.592), toPx(0.003, 1.585), 8), mPx(0.0018), 'rgba(120,80,90,0.7)')
  g.fillStyle = 'rgba(170,120,130,0.28)'
  g.beginPath()
  g.ellipse(...toPx(0, 1.582), mPx(0.007), mPx(0.0028), 0, 0, Math.PI * 2)
  g.fill()
  stroke(g, bez(toPx(-0.0125, 1.5555), toPx(0, 1.5585), toPx(0.0125, 1.5555), 10), mPx(0.002), '#5a3d4a')
  g.fillStyle = 'rgba(180,120,130,0.25)'
  g.beginPath()
  g.ellipse(...toPx(0, 1.5505), mPx(0.007), mPx(0.002), 0, 0, Math.PI * 2)
  g.fill()
  paintMarks(g)
  g.restore()
}

function paintAll(canvas) {
  const g = canvas.getContext('2d')
  g.clearRect(0, 0, canvas.width, canvas.height)
  FRAMES.forEach((f, i) => paintFace(g, f, i * PX))
}

function buildFace(skinMesh, headBone, restMat) {
  const geo = skinMesh.geometry.clone()
  geo.applyMatrix4(skinMesh.bindMatrix)
  geo.deleteAttribute('skinIndex')
  geo.deleteAttribute('skinWeight')
  const tmp = new THREE.Mesh(geo)
  tmp.updateMatrixWorld(true)
  const decal = new DecalGeometry(tmp, new THREE.Vector3(FACE_BOX.cx, FACE_BOX.cy, 0.08), new THREE.Euler(0, 0, 0), new THREE.Vector3(FACE_BOX.w, FACE_BOX.h, 0.12))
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
  let myLook = { ...LOOK }
  const canvas = document.createElement('canvas')
  canvas.width = PX
  canvas.height = PX * FRAMES.length
  paintAll(canvas)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.repeat.set(1, 1 / FRAMES.length)
  tex.offset.set(0, (FRAMES.length - 1) / FRAMES.length)
  const mat = createToonMaterial({ color: '#ffffff', map: tex, transparent: true, shadowTint: '#c99aa8', bands: [0.32, 0.5], mid: 0.75, flatten: 0.45, rimStrength: 0 })
  mat.polygonOffset = true
  mat.polygonOffsetFactor = -4
  mat.polygonOffsetUnits = -4
  mat.depthWrite = false
  const mesh = new THREE.Mesh(out, mat)
  mesh.name = 'REN_face_paint'
  mesh.userData.noOutline = true
  mesh.renderOrder = 2
  attachRigid(headBone, mesh, restMat)
  return {
    mesh,
    setFrame(name) {
      const i = Math.max(0, FRAMES.indexOf(name))
      tex.offset.y = (FRAMES.length - 1 - i) / FRAMES.length
    },
    repaint(look) {
      // each rig keeps its own look; LOOK is just the painter's input
      myLook = { ...myLook, ...look }
      LOOK = myLook
      paintAll(canvas)
      tex.needsUpdate = true
    },
  }
}

// ---------------------------------------------------------------- hair
function rng(seed) {
  let s = seed
  return () => ((s = (s * 16807) % 2147483647) / 2147483647)
}
const DEG = Math.PI / 180
const _ray = new THREE.Raycaster()
let skinProbe = null

function skinDist(d) {
  const ell = 1 / Math.sqrt((d.x / HEAD.r.x) ** 2 + (d.y / HEAD.r.y) ** 2 + (d.z / HEAD.r.z) ** 2)
  if (!skinProbe) return ell
  _ray.set(HEAD.c, d)
  _ray.far = 0.3
  const hits = _ray.intersectObject(skinProbe, false)
  let best = 0
  for (const h of hits) if (h.distance > best && h.distance < ell * 1.6) best = h.distance
  return best > 0 ? Math.max(best, ell * 0.85) : ell
}
function capPoint(az, el, k = 1, out = new THREE.Vector3()) {
  const d = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el))
  return out.copy(HEAD.c).addScaledVector(d, (skinDist(d) + 0.009) * k)
}

const BASE = new THREE.Color('#14172c')
const TIP = new THREE.Color('#352c78')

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
      idx.push(a, a + ring, b, b, a + ring, b + ring)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function capGeometry(hairline) {
  const g = new THREE.SphereGeometry(1, 40, 28)
  const p = g.attributes.position
  const col = []
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const az = Math.atan2(v.x, v.z)
    const el = Math.asin(THREE.MathUtils.clamp(v.y, -1, 1))
    const a = Math.abs(az) / DEG
    const front = hairline
    const line = a < 55 ? front : a < 88 ? THREE.MathUtils.lerp(front, 0, (a - 55) / 33) : a < 125 ? THREE.MathUtils.lerp(0, -48, (a - 88) / 37) : -58
    const inside = el / DEG < line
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

/**
 * Hair styles as parameters for the shared clump generator.
 * bangs: azimuths, lengths (over eye / elsewhere), direction + bend; side / back / crown groups.
 */
export const HAIR_STYLES = {
  tousled: { hairline: 28, bangs: { az: [-56, -40, -25, -11, 3, 17, 31, 46, 60], len: [0.054, 0.074], dir: [0.3, -0.42, 0.86], bend: [0.15, -0.38, -0.12] }, side: { len: 0.085, out: 0.5, back: 0.08, bend: 0.35 }, back: { len: 0.105, rows: 3, out: 0.6, bend: 0.35 }, crown: { n: 10, len: 0.08, up: 0.1, back: 0.6, bendDown: 0.35 }, spikes: { n: 6, len: 0.075 } },
  swept: { hairline: 34, bangs: { az: [-40, -22, -6, 10, 26, 42], len: [0.06, 0.07], dir: [0.7, -0.2, 0.55], bend: [0.45, -0.1, -0.6] }, side: { len: 0.1, out: 0.3, back: 0.6, bend: 0.25 }, back: { len: 0.15, rows: 3, out: 0.45, bend: 0.25 }, crown: { n: 12, len: 0.12, up: 0.05, back: 1.0, bendDown: 0.2 }, spikes: { n: 2, len: 0.07 } },
  spiky: { hairline: 30, bangs: { az: [-50, -30, -10, 10, 30, 50], len: [0.06, 0.07], dir: [0.25, -0.55, 0.8], bend: [0.1, -0.15, 0] }, side: { len: 0.07, out: 0.7, back: 0.1, bend: 0.15 }, back: { len: 0.09, rows: 2, out: 0.8, bend: 0.1 }, crown: { n: 14, len: 0.12, up: 0.7, back: 0.25, bendDown: 0.05 }, spikes: { n: 10, len: 0.1 } },
  long: { hairline: 30, bangs: { az: [-50, -34, -20, 20, 34, 50], len: [0.08, 0.1], dir: [0.45, -0.75, 0.45], bend: [0.2, -0.5, -0.05] }, side: { len: 0.24, out: 0.25, back: 0.15, bend: 0.05 }, back: { len: 0.32, rows: 3, out: 0.35, bend: 0.0 }, crown: { n: 8, len: 0.07, up: 0, back: 0.7, bendDown: 0.5 }, spikes: { n: 2, len: 0.06 }, bun: true },
  // messy medium hair tied up into a bun (Kiriko-inspired)
  tied: { hairline: 30, bangs: { az: [-52, -36, -20, -5, 10, 26, 42, 56], len: [0.06, 0.08], dir: [0.35, -0.45, 0.82], bend: [0.2, -0.35, -0.1] }, side: { len: 0.1, out: 0.45, back: 0.12, bend: 0.3 }, back: { len: 0.09, rows: 2, out: 0.5, bend: 0.3 }, crown: { n: 10, len: 0.085, up: 0.25, back: 0.5, bendDown: 0.25 }, spikes: { n: 6, len: 0.08 }, bun: true },
  bob: { hairline: 26, bangs: { az: [-48, -32, -16, 0, 16, 32, 48], len: [0.072, 0.075], dir: [0.1, -0.6, 0.75], bend: [0, -0.55, -0.2] }, side: { len: 0.13, out: 0.2, back: 0.05, bend: -0.25 }, back: { len: 0.12, rows: 3, out: 0.4, bend: -0.3 }, crown: { n: 6, len: 0.06, up: 0, back: 0.6, bendDown: 0.5 }, spikes: { n: 0, len: 0 } },
}

function buildHairGeometry(styleName) {
  const st = HAIR_STYLES[styleName] || HAIR_STYLES.tousled
  const r = rng(1906)
  const jitter = (a) => (r() - 0.5) * 2 * a
  const head = [capGeometry(st.hairline)]
  const bangs = []
  const down = new THREE.Vector3(0, -1, 0)
  const back = new THREE.Vector3(0, 0, -1)
  st.bangs.az.forEach((azd, i) => {
    const az = (azd + jitter(3)) * DEG
    const root = capPoint(az, (42 + jitter(4)) * DEG, 0.98)
    const overEye = Math.abs(Math.abs(azd) - 30) < 9
    const len = (overEye ? st.bangs.len[0] : st.bangs.len[1]) + jitter(0.008) + (i === Math.floor(st.bangs.az.length / 2) ? 0.012 : 0)
    const sx = Math.sin(az) || 0.2
    const dir = new THREE.Vector3(sx * st.bangs.dir[0], st.bangs.dir[1], st.bangs.dir[2]).normalize()
    bangs.push(clump({ root, dir, len, width: 0.03 + jitter(0.004), thick: 0.012, bend: new THREE.Vector3(sx * st.bangs.bend[0], st.bangs.bend[1], st.bangs.bend[2]) }))
  })
  for (const s of [-1, 1]) {
    ;[72, 92, 112, 128, 142].forEach((azd, i) => {
      const az = s * (azd + jitter(4)) * DEG
      const root = capPoint(az, (24 - Math.min(i, 3) * 7 + jitter(4)) * DEG, 0.98)
      const radial = root.clone().sub(HEAD.c).setY(0).normalize()
      const dir = radial.clone().multiplyScalar(st.side.out).addScaledVector(down, 0.85).addScaledVector(back, st.side.back).normalize()
      head.push(clump({ root, dir, len: st.side.len + jitter(0.012), width: 0.034 + jitter(0.004), thick: 0.013, bend: radial.clone().multiplyScalar(st.side.bend) }))
    })
    ;[100, 118].forEach((azd) => {
      const az = s * (azd + jitter(3)) * DEG
      const root = capPoint(az, (4 + jitter(4)) * DEG, 0.99)
      const radial = root.clone().sub(HEAD.c).setY(0).normalize()
      const dir = radial.clone().multiplyScalar(0.3).addScaledVector(down, 0.95).normalize()
      head.push(clump({ root, dir, len: Math.max(0.07, st.side.len * 0.9) + jitter(0.01), width: 0.036, thick: 0.012, bend: radial.clone().multiplyScalar(st.side.bend * 0.8) }))
    })
  }
  for (let row = 0; row < st.back.rows; row++) {
    for (let i = 0; i < 7 + row; i++) {
      const az = (118 + i * (124 / (6 + row)) + jitter(5) + row * 6) * DEG
      const root = capPoint(az, [34, 8, -18][row] * DEG + jitter(5) * DEG, 0.98)
      const radial = root.clone().sub(HEAD.c).normalize()
      const dir = radial.clone().multiplyScalar(st.back.out).addScaledVector(down, 0.75).normalize()
      head.push(clump({ root, dir, len: st.back.len + jitter(0.015) + row * 0.015, width: 0.036 + jitter(0.005), thick: 0.014, bend: radial.clone().multiplyScalar(st.back.bend) }))
    }
  }
  for (let i = 0; i < st.crown.n; i++) {
    const az = ((i * 360) / st.crown.n + jitter(14)) * DEG
    const el = (62 + jitter(10)) * DEG
    const root = capPoint(az, el, 0.97)
    const radial = root.clone().sub(HEAD.c).normalize()
    const dir = radial.clone().multiplyScalar(0.6).addScaledVector(back, st.crown.back).add(new THREE.Vector3(0, st.crown.up, 0)).normalize()
    head.push(clump({ root, dir, len: st.crown.len + jitter(0.015), width: 0.038 + jitter(0.005), thick: 0.015, bend: back.clone().multiplyScalar(0.3).addScaledVector(down, st.crown.bendDown) }))
  }
  for (let i = 0; i < st.spikes.n; i++) {
    const az = (100 + i * 28 + jitter(8)) * DEG * (i % 2 ? 1 : -1)
    const root = capPoint(az, (44 + jitter(6)) * DEG, 0.98)
    const radial = root.clone().sub(HEAD.c).normalize()
    const dir = radial.clone().addScaledVector(down, 0.35).normalize()
    head.push(clump({ root, dir, len: st.spikes.len + jitter(0.012), width: 0.032 + jitter(0.004), thick: 0.013, bend: down.clone().multiplyScalar(0.3) }))
  }
  if (st.bun) {
    // topknot (Wanderer-inspired)
    const bun = new THREE.SphereGeometry(0.045, 14, 10)
    bun.deleteAttribute('uv')
    const c = HEAD.c.clone().add(new THREE.Vector3(0, 0.11, -0.06))
    bun.translate(c.x, c.y, c.z)
    const colors = []
    for (let i = 0; i < bun.attributes.position.count; i++) colors.push(BASE.r, BASE.g, BASE.b)
    bun.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
    head.push(bun)
  }
  return { head: mergeGeometries(head), bangs: mergeGeometries(bangs) }
}

function hairMaterial() {
  const mat = createToonMaterial({ color: '#ffffff', shadowTint: '#2d2860', rimStrength: 0.25, rimColor: '#a99bff', bands: [0.4, 0.62], mid: 0.5, hairRing: { color: '#9d90e8', strength: 0.32, height: 0.52, width: 0.055 } })
  mat.vertexColors = true
  mat.side = THREE.DoubleSide
  return mat
}

/** parent `obj` (built in rest-pose model space) under `bone`, using the bone's rest world matrix */
export function attachRigid(bone, obj, restWorld) {
  const m = restWorld || (bone.updateMatrixWorld(true), bone.matrixWorld)
  obj.applyMatrix4(m.clone().invert())
  bone.add(obj)
}

/** (re)build hair on a rig: style + base / highlight colours; replaces the previous hair */
export function rebuildHair(rig, style = 'tousled', base, tip) {
  const a = rig.anime
  if (a?.hair) {
    for (const m of [a.hair.headMesh, a.hair.bangsMesh]) {
      m.parent?.remove(m)
      m.geometry.dispose()
    }
    for (const o of a.outlines || []) o.remove()
  }
  if (base) BASE.set(base)
  if (tip) TIP.set(tip)
  skinProbe = rig.skinProbe
  const geo = buildHairGeometry(style)
  skinProbe = null
  const mat = a?.hairMat || hairMaterial()
  const headMesh = new THREE.Mesh(geo.head, mat)
  const bangsMesh = new THREE.Mesh(geo.bangs, mat)
  headMesh.name = 'REN_hair_anime'
  bangsMesh.name = 'REN_bangs_anime'
  for (const m of [headMesh, bangsMesh]) {
    m.castShadow = true
    m.frustumCulled = false
  }
  attachRigid(rig.bones.head, headMesh, rig.restMat.head)
  attachRigid(rig.bones.bangs || rig.bones.head, bangsMesh, rig.restMat.bangs || rig.restMat.head)
  const ol = addOutlines(headMesh.parent, { exclude: /^(?!REN_hair_anime$)/, width: 0.0026 })
  const ol2 = addOutlines(bangsMesh.parent, { exclude: /^(?!REN_bangs_anime$)/, width: 0.0026 })
  rig.anime = { ...(rig.anime || {}), hair: { headMesh, bangsMesh, style }, hairMat: mat, outlines: [ol, ol2] }
  rig.hairMeshes = [headMesh, bangsMesh]
  return rig.anime.hair
}

const OLD_PARTS = /^REN_(bangs_\d|body_(2|3|13|14))(_outline)?$/
const REST_BONES = ['head', 'bangs', 'neck', 'chest', 'spine', 'hips', 'hand_L', 'hand_R', 'upper_arm_L', 'upper_arm_R']

/** apply the anime pass to a set-up rig (call once, in the rest pose) */
export function applyAnimeDetail(rig, palette = PALETTES.ren) {
  const { scene, bones } = rig
  scene.updateMatrixWorld(true)
  // rest matrices so parts can be rebuilt later while the rig is posed
  rig.restMat = {}
  for (const n of REST_BONES) if (bones[n]) rig.restMat[n] = bones[n].matrixWorld.clone()
  let skin = null
  scene.traverse((o) => {
    if (o.isSkinnedMesh && o.name === 'REN_body_1') skin = o
  })
  rig.skin = skin
  scene.traverse((o) => {
    if (OLD_PARTS.test(o.name)) o.visible = false
  })
  for (const e of rig.eyes) e.visible = false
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
  if (skin) {
    const m = Array.isArray(skin.material) ? skin.material[0] : skin.material
    m.color.set(palette.skin)
    if (m.userData.toon) m.userData.toon.uShadowTint.value.set('#c99aa8')
    // rest-pose skin kept for shrink-wrapping hair (also on rebuilds)
    const g = skin.geometry.clone()
    g.applyMatrix4(skin.bindMatrix)
    rig.skinProbe = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))
    rig.skinProbe.updateMatrixWorld(true)
  }
  LOOK = { iris: palette.iris, eyeShape: palette.eyeShape, highlight: palette.highlight, glow: false, brows: palette.brows, mark: palette.mark }
  const face = skin ? buildFace(skin, bones.head, rig.restMat.head) : null
  rig.anime = { face }
  rig.face = face
  rebuildHair(rig, 'tousled', palette.hair, palette.tip)
  return rig.anime
}
