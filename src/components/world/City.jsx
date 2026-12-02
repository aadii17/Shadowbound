import { useMemo } from 'react'
import * as THREE from 'three'
import { RigidBody, CuboidCollider, CylinderCollider } from '@react-three/rapier'
import { BUILDINGS, POLES, WIRES, PROPS, ROADS, OVERPASS, WALK_HALF, ROAD_HALF, insideSite } from '../../game/city'
import { R, mulberry32 } from '../../game/math'
import { heightAt } from '../../game/terrain'
import { toonMat, toonVC } from '../materials'

// ------------------------------------------------------------------ geometry builder
const BASE = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 10),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6),
  cone: new THREE.ConeGeometry(0.5, 1, 8),
  prism: new THREE.CylinderGeometry(1, 1, 1, 3, 1, false, Math.PI / 2),
  disc: new THREE.CylinderGeometry(0.5, 0.5, 1, 16),
  torus: new THREE.TorusGeometry(0.5, 0.12, 6, 14),
  ico: new THREE.IcosahedronGeometry(0.5, 1),
}
const colorCache = {}
const col = (hex) => colorCache[hex] || (colorCache[hex] = new THREE.Color(hex))

class Builder {
  constructor() {
    this.pos = []
    this.nor = []
    this.col = []
    this.idx = []
    this.n = 0
  }
  add(geo, m, color) {
    const p = geo.attributes.position
    const nr = geo.attributes.normal
    const nm = new THREE.Matrix3().getNormalMatrix(m)
    const v = new THREE.Vector3()
    const c = col(color)
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m)
      this.pos.push(v.x, v.y, v.z)
      v.fromBufferAttribute(nr, i).applyMatrix3(nm).normalize()
      this.nor.push(v.x, v.y, v.z)
      this.col.push(c.r, c.g, c.b)
    }
    const ix = geo.index
    if (ix) for (let j = 0; j < ix.count; j++) this.idx.push(ix.getX(j) + this.n)
    else for (let j = 0; j < p.count; j++) this.idx.push(j + this.n)
    this.n += p.count
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1))
    g.computeBoundingSphere()
    return g
  }
}

const _m = new THREE.Matrix4()
const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _p = new THREE.Vector3()
const _s = new THREE.Vector3()

/** part helper: world = frame * T * R * S */
function part(B, frame, geo, [sx, sy, sz], [x, y, z], color, [rx, ry, rz] = [0, 0, 0]) {
  _q.setFromEuler(_e.set(rx, ry, rz))
  _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz))
  B.add(geo, new THREE.Matrix4().multiplyMatrices(frame, _m), color)
}

const GLASS = '#2f3c4a'
const FRAME = '#ecebe3'
const DARK = '#4a4d52'

function windowAt(B, F, x, y, z, w, h, faceRot = 0) {
  part(B, F, BASE.box, [w + 0.16, h + 0.16, 0.06], [x, y, z], FRAME, [0, faceRot, 0])
  part(B, F, BASE.box, [w, h, 0.1], [x, y, z], GLASS, [0, faceRot, 0])
}

function building(B, E, b) {
  const rng = mulberry32(b.seed)
  const F = new THREE.Matrix4().compose(b.origin, b.q, new THREE.Vector3(1, 1, 1))
  const { W, D, H } = b
  const fz = D / 2
  const plinth = b.rise + 0.5
  part(B, F, BASE.box, [W + 0.25, plinth, D + 0.25], [0, plinth / 2 - 0.3, 0], '#8f8c84')
  if (b.type === 'apt') {
    part(B, F, BASE.box, [W, H, D], [0, H / 2, 0], b.body)
    for (let f = 1; f < b.floors; f++) part(B, F, BASE.box, [W + 0.14, 0.2, D + 0.14], [0, f * 3, 0], '#a7a397')
    // rooftop
    part(B, F, BASE.box, [W + 0.1, 0.55, 0.22], [0, H + 0.27, fz - 0.06], b.body)
    part(B, F, BASE.box, [W + 0.1, 0.55, 0.22], [0, H + 0.27, -fz + 0.06], b.body)
    part(B, F, BASE.box, [0.22, 0.55, D], [W / 2 - 0.06, H + 0.27, 0], b.body)
    part(B, F, BASE.box, [0.22, 0.55, D], [-W / 2 + 0.06, H + 0.27, 0], b.body)
    part(B, F, BASE.cyl, [1.3, 1.3, 1.3], [W / 4, H + 0.75, -D / 5], '#7d9aa6')
    part(B, F, BASE.box, [1.8, 2.0, 1.8], [-W / 4, H + 1, -D / 6], b.body)
    part(B, F, BASE.cyl6, [0.06, 2.6, 0.06], [-W / 4 + 0.5, H + 3.2, -D / 6], DARK)
    const n = Math.max(2, Math.floor((W - 0.8) / 2.3))
    for (let f = 0; f < b.floors; f++) {
      const y = f * 3 + 1.6
      for (let k = 0; k < n; k++) {
        const x = -W / 2 + (k + 0.5) * (W / n)
        if (f === 0 && k === 0) {
          part(B, F, BASE.box, [1.1, 2.1, 0.12], [x, 1.05, fz + 0.02], '#6b5a48')
          part(B, F, BASE.box, [1.6, 0.12, 0.9], [x, 2.4, fz + 0.45], '#9a978d')
          continue
        }
        windowAt(B, F, x, y, fz + 0.03, 1.25, 1.35)
      }
      if (f >= 1) {
        part(B, F, BASE.box, [W * 0.92, 0.16, 1.05], [0, f * 3 + 0.08, fz + 0.52], '#b7b3a6')
        part(B, F, BASE.box, [W * 0.92, 0.95, 0.07], [0, f * 3 + 0.6, fz + 1.04], '#dcdad0')
        part(B, F, BASE.box, [0.07, 0.95, 1.05], [W * 0.46, f * 3 + 0.6, fz + 0.52], '#dcdad0')
        part(B, F, BASE.box, [0.07, 0.95, 1.05], [-W * 0.46, f * 3 + 0.6, fz + 0.52], '#dcdad0')
        if (rng() < 0.7) part(B, F, BASE.box, [0.8, 0.6, 0.35], [(rng() - 0.5) * W * 0.7, f * 3 + 0.46, fz + 0.75], '#e8e6df')
        if (rng() < 0.4) part(B, F, BASE.box, [0.5, 0.7, 0.04], [(rng() - 0.5) * W * 0.6, f * 3 + 1.6, fz + 0.9], pick(rng, ['#e9b4b4', '#b4cfe9', '#f0e6b0', '#ffffff']))
      }
      // side windows
      for (const sx of [-1, 1]) if (rng() < 0.7) windowAt(B, F, sx * (W / 2 + 0.03), y, (rng() - 0.5) * D * 0.5, 0.9, 1.1, Math.PI / 2)
    }
    // drain pipe and meter boxes
    part(B, F, BASE.cyl6, [0.14, H, 0.14], [W / 2 - 0.15, H / 2, fz + 0.1], '#8c918d')
    part(B, F, BASE.box, [0.5, 0.7, 0.2], [W / 2 - 0.7, 1.4, fz + 0.1], '#c9c6bb')
  } else if (b.type === 'shop') {
    part(B, F, BASE.box, [W, H, D], [0, H / 2, 0], b.body)
    part(B, F, BASE.box, [W + 0.1, 0.5, 0.2], [0, H + 0.25, fz - 0.06], b.body)
    const open = rng() < 0.5
    if (open) {
      part(B, F, BASE.box, [W * 0.82, 2.4, 0.08], [0, 1.3, fz + 0.03], GLASS)
      part(E, F, BASE.box, [W * 0.78, 2.2, 0.04], [0, 1.3, fz + 0.06], '#fff1c9')
      part(B, F, BASE.box, [0.08, 2.4, 0.12], [0, 1.3, fz + 0.08], FRAME)
    } else {
      part(B, F, BASE.box, [W * 0.84, 2.6, 0.08], [0, 1.35, fz + 0.03], '#cfd2cf')
      for (let k = 0; k < 9; k++) part(B, F, BASE.box, [W * 0.84, 0.04, 0.1], [0, 0.2 + k * 0.29, fz + 0.06], '#9fa39f')
    }
    // awning with stripes
    const aw = W * 0.9
    const stripes = 6
    for (let k = 0; k < stripes; k++) part(B, F, BASE.box, [aw / stripes, 0.08, 1.4], [-aw / 2 + (k + 0.5) * (aw / stripes), 2.95, fz + 0.62], k % 2 ? '#f2efe6' : b.accent, [0.32, 0, 0])
    // sign board + glyphs
    part(B, F, BASE.box, [W * 0.75, 0.9, 0.16], [0, 3.85, fz + 0.1], b.accent2)
    const g = 3 + Math.floor(rng() * 3)
    for (let k = 0; k < g; k++) part(E, F, BASE.box, [0.42, 0.55, 0.04], [-((g - 1) * 0.55) / 2 + k * 0.55, 3.85, fz + 0.2], '#ffffff')
    // vertical side sign
    part(B, F, BASE.box, [0.16, 2.4, 0.75], [W / 2 + 0.1, 4.2, fz - 0.6], b.accent)
    for (let k = 0; k < 3; k++) part(E, F, BASE.box, [0.05, 0.45, 0.45], [W / 2 + 0.2, 5 - k * 0.6, fz - 0.6], '#fff6dd')
    for (let k = 0; k < 2; k++) windowAt(B, F, -W / 4 + k * (W / 2), 4.9, fz + 0.03, 1.4, 1.1)
    if (rng() < 0.55) {
      // vending machine
      const vx = -W / 2 + 0.55
      part(B, F, BASE.box, [0.95, 1.85, 0.75], [vx, 0.93, fz + 0.45], pick(rng, ['#d84a3a', '#f2f2f2', '#2f6fb8']))
      part(E, F, BASE.box, [0.75, 0.9, 0.04], [vx, 1.25, fz + 0.84], '#dff4ff')
      part(B, F, BASE.box, [0.6, 0.2, 0.06], [vx, 0.35, fz + 0.84], DARK)
    }
  } else if (b.type === 'house') {
    part(B, F, BASE.box, [W, H, D], [0, H / 2, 0], b.body)
    const r = (D + 0.8) / 1.732
    part(B, F, BASE.prism, [r, W + 0.7, r], [0, H + r / 2, 0], b.roof, [0, 0, Math.PI / 2])
    for (let f = 0; f < 2; f++) {
      for (const k of [-1, 1]) {
        if (f === 0 && k === -1) continue
        windowAt(B, F, (k * W) / 4, f * 3 + 1.6, fz + 0.03, 1.3, f === 0 ? 1.5 : 1.2)
      }
    }
    part(B, F, BASE.box, [1.1, 2.1, 0.12], [-W / 4, 1.05, fz + 0.02], '#7a5d45')
    part(B, F, BASE.box, [1.5, 0.1, 0.8], [-W / 4, 2.35, fz + 0.4], b.roof)
    windowAt(B, F, 0, 4.6, fz + 0.03, 1.1, 1.0)
    // front block wall with a gap at the door
    const wz = fz + b.yard - 0.1
    const gapL = -W / 4 - 0.8
    const gapR = -W / 4 + 0.8
    const lw = gapL + W / 2 + 0.3
    const rw = W / 2 + 0.3 - gapR
    part(B, F, BASE.box, [lw, 1.25, 0.22], [-W / 2 - 0.3 + lw / 2, 0.62, wz], '#bdb9ad')
    part(B, F, BASE.box, [rw, 1.25, 0.22], [gapR + rw / 2, 0.62, wz], '#bdb9ad')
    part(B, F, BASE.box, [lw, 0.08, 0.3], [-W / 2 - 0.3 + lw / 2, 1.28, wz], '#a39f93')
    part(B, F, BASE.box, [rw, 0.08, 0.3], [gapR + rw / 2, 1.28, wz], '#a39f93')
    if (rng() < 0.6) part(B, F, BASE.ico, [0.9, 0.8, 0.9], [W / 3, 0.6, fz + 0.9], '#6aa86a')
    if (rng() < 0.5) {
      // a parked bicycle
      const bx = W / 5
      part(B, F, BASE.torus, [0.6, 0.6, 0.6], [bx - 0.45, 0.35, fz + 1.2], DARK)
      part(B, F, BASE.torus, [0.6, 0.6, 0.6], [bx + 0.45, 0.35, fz + 1.2], DARK)
      part(B, F, BASE.box, [0.9, 0.06, 0.06], [bx, 0.6, fz + 1.2], b.accent)
      part(B, F, BASE.box, [0.06, 0.45, 0.06], [bx - 0.2, 0.75, fz + 1.2], b.accent, [0, 0, 0.3])
    }
  } else {
    // convenience store
    part(B, F, BASE.box, [W, H, D], [0, H / 2, 0], b.body)
    const bands = [b.accent, '#f2f2f2', b.accent2]
    bands.forEach((c, k) => part(B, F, BASE.box, [W + 0.06, 0.3, D + 0.06], [0, H - 0.25 - k * 0.3, 0], c))
    part(B, F, BASE.box, [W * 0.85, 2.5, 0.08], [0, 1.4, fz + 0.03], GLASS)
    part(E, F, BASE.box, [W * 0.82, 2.3, 0.04], [0, 1.4, fz + 0.07], '#e9fbff')
    for (let k = -2; k <= 2; k++) part(B, F, BASE.box, [0.08, 2.5, 0.12], [k * (W * 0.85) / 5, 1.4, fz + 0.09], FRAME)
    part(B, F, BASE.box, [2.6, 1.1, 0.25], [W / 2 - 1.6, H + 0.8, fz - 0.4], b.accent)
    part(E, F, BASE.box, [2.0, 0.6, 0.06], [W / 2 - 1.6, H + 0.8, fz - 0.25], '#ffffff')
    part(B, F, BASE.box, [0.6, 0.9, 0.5], [-W / 2 + 0.6, 0.45, fz + 0.5], '#5a8a5a')
    part(B, F, BASE.box, [0.6, 0.9, 0.5], [-W / 2 + 1.3, 0.45, fz + 0.5], '#5a7a9a')
  }
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)]
}

function pole(B, E, p) {
  const F = new THREE.Matrix4().compose(p.origin, p.q, new THREE.Vector3(1, 1, 1))
  part(B, F, BASE.cyl, [0.32, p.H, 0.32], [0, p.H / 2, 0], '#76807a')
  part(B, F, BASE.cyl, [0.36, 0.12, 0.36], [0, 3.1, 0], '#5d665f')
  part(B, F, BASE.cyl, [0.36, 0.12, 0.36], [0, 5.6, 0], '#5d665f')
  // the orange advert plate
  const face = -p.side * 0.17
  part(B, F, BASE.box, [0.05, 1.3, 0.4], [face, 2.0, 0], '#e09a2f')
  part(B, F, BASE.box, [0.06, 0.07, 0.4], [face * 1.02, 1.55, 0], '#f2efe6')
  part(B, F, BASE.box, [0.06, 0.07, 0.4], [face * 1.02, 1.68, 0], '#f2efe6')
  part(B, F, BASE.box, [0.06, 0.12, 0.3], [face * 1.02, 2.5, 0], '#f2efe6')
  // cross arms & insulators
  part(B, F, BASE.box, [1.8, 0.12, 0.12], [0, 7.75, 0], '#5d665f')
  part(B, F, BASE.box, [1.2, 0.1, 0.1], [0, 7.0, 0], '#5d665f')
  for (const x of [-0.75, 0.75, 0]) part(B, F, BASE.cyl6, [0.1, 0.2, 0.1], [x, x === 0 ? 7.12 : 7.88, 0], '#e8e4da')
  if (p.transformer) {
    part(B, F, BASE.cyl, [0.6, 1.0, 0.6], [0.35, 6.3, 0], '#5f6a70')
    part(B, F, BASE.cyl, [0.64, 0.1, 0.64], [0.35, 6.85, 0], '#4a5258')
  }
  if (p.lamp) {
    part(B, F, BASE.box, [0.08, 0.08, 1.3], [0, 5.1, 0], '#5d665f', [0, Math.PI / 2, 0])
    part(B, F, BASE.box, [0.08, 0.08, 1.3], [-p.side * 0.65, 5.1, 0], '#5d665f', [0, 0, 0])
    part(B, F, BASE.cone, [0.55, 0.3, 0.55], [-p.side * 1.2, 5.0, 0], '#2f8ea8')
    part(E, F, BASE.disc, [0.35, 0.06, 0.35], [-p.side * 1.2, 4.84, 0], '#fff6d8')
  }
}

function prop(B, E, pr) {
  if (pr.kind === 'rail') {
    const mid = pr.a.clone().add(pr.b).multiplyScalar(0.5)
    const len = pr.a.distanceTo(pr.b)
    const dirv = pr.b.clone().sub(pr.a).normalize()
    const up = pr.up
    const x = dirv
    const z = new THREE.Vector3().crossVectors(x, up).normalize()
    const y = new THREE.Vector3().crossVectors(z, x).normalize()
    const F = new THREE.Matrix4().makeBasis(x, y, z).setPosition(mid)
    part(B, F, BASE.box, [len, 0.1, 0.08], [0, 0.95, 0], '#e8e6df')
    part(B, F, BASE.box, [len, 0.1, 0.08], [0, 0.55, 0], '#e8e6df')
    return
  }
  const F = new THREE.Matrix4().compose(pr.origin, pr.q, new THREE.Vector3(1, 1, 1))
  switch (pr.kind) {
    case 'manhole':
      part(B, F, BASE.disc, [0.9, 0.04, 0.9], [0, 0.16, 0], '#3f4648')
      part(B, F, BASE.disc, [0.6, 0.045, 0.6], [0, 0.165, 0], '#56605f')
      break
    case 'mirror':
      part(B, F, BASE.cyl6, [0.1, 3.2, 0.1], [0, 1.6, 0], '#e07a2f')
      part(B, F, BASE.disc, [0.85, 0.1, 0.85], [0, 3.2, 0.1], '#e07a2f', [Math.PI / 2, 0, 0])
      part(E, F, BASE.disc, [0.7, 0.06, 0.7], [0, 3.2, 0.16], '#bfe8f2', [Math.PI / 2, 0, 0])
      break
    case 'sign':
      part(B, F, BASE.cyl6, [0.09, 2.6, 0.09], [0, 1.3, 0], '#9aa0a0')
      part(B, F, BASE.disc, [0.7, 0.05, 0.7], [0, 2.5, 0.06], '#2f6fb8', [Math.PI / 2, 0, 0])
      part(B, F, BASE.box, [0.38, 0.08, 0.03], [0, 2.5, 0.1], '#ffffff')
      part(B, F, BASE.box, [0.12, 0.12, 0.03], [0.16, 2.5, 0.1], '#ffffff', [0, 0, Math.PI / 4])
      break
    case 'cone':
      part(B, F, BASE.cone, [0.45, 0.75, 0.45], [0, 0.4, 0], '#ef7a2a')
      part(B, F, BASE.cyl, [0.3, 0.1, 0.3], [0, 0.45, 0], '#f2efe6')
      part(B, F, BASE.box, [0.55, 0.06, 0.55], [0, 0.03, 0], '#3f4648')
      break
    case 'planter':
      part(B, F, BASE.box, [1.1, 0.6, 1.1], [0, 0.3, 0], '#a7a397')
      part(B, F, BASE.cyl6, [0.18, 1.8, 0.18], [0, 1.2, 0], '#7a5a3e')
      part(B, F, BASE.ico, [1.8, 1.6, 1.8], [0, 2.4, 0], '#6aa86a')
      part(B, F, BASE.ico, [1.1, 1.0, 1.1], [0.5, 2.0, 0.3], '#7fbb72')
      break
    case 'post':
      part(B, F, BASE.cyl6, [0.12, 1.1, 0.12], [0, 0.55, 0], '#e8e6df')
      break
    case 'lifering':
      part(B, F, BASE.box, [0.12, 1.6, 0.12], [0, 0.8, 0], '#e8e6df')
      part(B, F, BASE.torus, [0.75, 0.75, 1.4], [0, 1.25, 0.1], '#e0622f')
      part(B, F, BASE.box, [0.12, 0.12, 0.2], [0.36, 1.25, 0.1], '#f2efe6')
      part(B, F, BASE.box, [0.12, 0.12, 0.2], [-0.36, 1.25, 0.1], '#f2efe6')
      break
  }
}

function overpass(B, o) {
  const F = new THREE.Matrix4().compose(o.origin, o.q, new THREE.Vector3(1, 1, 1))
  const G = '#78c4a0'
  const Gd = '#5fa88a'
  const H = 5.6
  part(B, F, BASE.box, [16, 0.45, 2.4], [0, H, 0], G)
  for (const z of [-1.2, 1.2]) {
    part(B, F, BASE.box, [16, 0.1, 0.1], [0, H + 1.05, z], G)
    part(B, F, BASE.box, [16, 0.5, 0.05], [0, H + 0.5, z], '#d9efe4')
    for (let x = -7.5; x <= 7.5; x += 1.5) part(B, F, BASE.box, [0.08, 1.05, 0.08], [x, H + 0.55, z], G)
  }
  for (const x of [-6, 6]) part(B, F, BASE.box, [0.55, H, 0.55], [x, H / 2, 0], Gd)
  // stairs at both ends, descending along +z
  for (const sx of [-1, 1]) {
    const x = sx * 8.6
    part(B, F, BASE.box, [1.8, 0.45, 2.4], [x, H, 0], G)
    const steps = 18
    const run = 0.38
    for (let k = 0; k < steps; k++) {
      const y = H - (k + 1) * (H / steps)
      part(B, F, BASE.box, [1.6, 0.18, run + 0.04], [x, y + 0.09, 1.2 + k * run + run / 2], '#e7e5dc')
    }
    const len = Math.hypot(steps * run, H)
    const ang = Math.atan2(H, steps * run)
    for (const ex of [-0.85, 0.85]) {
      part(B, F, BASE.box, [0.1, 0.35, len], [x + ex, H / 2 + 0.05, 1.2 + (steps * run) / 2], G, [ang, 0, 0])
      part(B, F, BASE.box, [0.06, 0.06, len], [x + ex, H / 2 + 1.0, 1.2 + (steps * run) / 2], G, [ang, 0, 0])
    }
    part(B, F, BASE.box, [0.4, H, 0.4], [x, H / 2, -0.8], Gd)
  }
}

// ------------------------------------------------------------------ road ribbons
const LAT = [-WALK_HALF, -3.6, -ROAD_HALF - 0.18, -ROAD_HALF, -1.5, 0, 1.5, ROAD_HALF, ROAD_HALF + 0.18, 3.6, WALK_HALF]
function buildRoads() {
  const pos = []
  const nor = []
  const attr = []
  const idx = []
  let base = 0
  const bridges = []
  ROADS.forEach((road, ri) => {
    const lift = 0.09 + ri * 0.012
    const n = road.pts.length
    const len = n - 1
    let prevRow = -1
    let prevBridge = null
    const sv = new THREE.Vector3()
    const p = new THREE.Vector3()
    for (let i = 0; i < n; i++) {
      const d = road.pts[i]
      const t = road.tans[i]
      const inside = insideSite(d, -1.5)
      if (inside) {
        prevRow = -1
        prevBridge = null
        continue
      }
      sv.crossVectors(d, t).normalize()
      const hc = heightAt(d)
      const bridge = hc < 0.35 || heightAt(p.copy(d).multiplyScalar(R).addScaledVector(sv, 4).normalize()) < 0.2 || heightAt(p.copy(d).multiplyScalar(R).addScaledVector(sv, -4).normalize()) < 0.2
      if (bridge) {
        const cpos = d.clone().multiplyScalar(R + 0.6)
        if (prevBridge) bridges.push({ a: prevBridge, b: cpos, up: d.clone() })
        prevBridge = cpos
      } else prevBridge = null
      const rowStart = base
      for (const l of LAT) {
        p.copy(d).multiplyScalar(R).addScaledVector(sv, l).normalize()
        const h = (bridge ? 0.6 : heightAt(p)) + lift + (Math.abs(l) > ROAD_HALF + 0.1 ? 0.06 : 0)
        pos.push(p.x * (R + h), p.y * (R + h), p.z * (R + h))
        nor.push(p.x, p.y, p.z)
        attr.push(l, Math.min(i, len - i))
        base++
      }
      if (prevRow >= 0) {
        for (let k = 0; k < LAT.length - 1; k++) {
          const a = prevRow + k
          const b = prevRow + k + 1
          const c = rowStart + k
          const e = rowStart + k + 1
          idx.push(a, c, b, b, c, e)
        }
      }
      prevRow = rowStart
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('aRoad', new THREE.Float32BufferAttribute(attr, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return { geo: g, bridges }
}

function roadMaterial() {
  const m = toonMat('#56696a')
  m.polygonOffset = true
  m.polygonOffsetFactor = -2
  m.polygonOffsetUnits = -4
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec2 aRoad;\nvarying vec2 vRoad;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vRoad = aRoad;')
    sh.fragmentShader =
      'varying vec2 vRoad;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float ax = abs(vRoad.x);
        float y = vRoad.y;
        vec3 asphalt = vec3(0.33, 0.41, 0.42);
        vec3 c = asphalt * (0.96 + 0.04 * sin(y * 7.1 + vRoad.x * 3.3));
        if (ax > ${ROAD_HALF.toFixed(2)} + 0.18) {
          vec3 walk = vec3(0.62, 0.68, 0.66);
          float tile = step(0.93, fract(y / 1.1)) + step(0.94, fract((ax - 3.2) / 0.8));
          c = walk * (1.0 - min(tile, 1.0) * 0.12);
        } else if (ax > ${ROAD_HALF.toFixed(2)}) {
          c = vec3(0.78, 0.8, 0.76);
        } else {
          if (ax > 2.55 && ax < 2.72) c = vec3(0.93, 0.93, 0.88);
          if (ax < 0.08 && fract(y / 5.0) < 0.55) c = vec3(0.93, 0.93, 0.88);
          if (y > 1.0 && y < 4.6 && fract(vRoad.x / 1.0) < 0.5 && ax < 2.5) c = vec3(0.93, 0.93, 0.88);
        }
        diffuseColor.rgb = c;`
      )
  }
  m.customProgramCacheKey = () => 'road-v2'
  return m
}

export default function City() {
  const data = useMemo(() => {
    const B = new Builder()
    const E = new Builder()
    for (const b of BUILDINGS) building(B, E, b)
    const P = new Builder()
    for (const p of POLES) pole(P, E, p)
    for (const pr of PROPS) prop(P, E, pr)
    if (OVERPASS) overpass(P, OVERPASS)
    // wires
    const wp = []
    for (const [a, b] of WIRES) {
      const up = a.clone().add(b).normalize()
      const L = a.distanceTo(b)
      const sag = 0.35 + L * 0.03
      let prev = a.clone()
      for (let k = 1; k <= 12; k++) {
        const t = k / 12
        const q = a.clone().lerp(b, t).addScaledVector(up, -sag * 4 * t * (1 - t))
        wp.push(prev.x, prev.y, prev.z, q.x, q.y, q.z)
        prev = q
      }
    }
    const wg = new THREE.BufferGeometry()
    wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3))
    // colliders
    const cols = []
    for (const b of BUILDINGS) {
      const c = new THREE.Vector3(0, b.H / 2, 0).applyQuaternion(b.q).add(b.origin)
      cols.push({ pos: c.toArray(), q: b.q.toArray(), half: [b.W / 2, b.H / 2 + 0.5, b.D / 2] })
      if (b.type === 'house') {
        const wz = b.D / 2 + b.yard - 0.1
        const w = new THREE.Vector3(b.W / 4 + 0.1, 0.62, wz).applyQuaternion(b.q).add(b.origin)
        cols.push({ pos: w.toArray(), q: b.q.toArray(), half: [b.W / 4 + 0.2, 0.62, 0.12] })
      }
    }
    const poleCols = POLES.map((p) => ({ pos: new THREE.Vector3(0, p.H / 2, 0).applyQuaternion(p.q).add(p.origin).toArray(), q: p.q.toArray(), hh: p.H / 2 }))
    for (const pr of PROPS) {
      if (pr.kind === 'planter') cols.push({ pos: new THREE.Vector3(0, 0.6, 0).applyQuaternion(pr.q).add(pr.origin).toArray(), q: pr.q.toArray(), half: [0.55, 0.6, 0.55] })
      if (pr.kind === 'rail') {
        const mid = pr.a.clone().add(pr.b).multiplyScalar(0.5).addScaledVector(pr.up, 0.6)
        const x = pr.b.clone().sub(pr.a).normalize()
        const z = new THREE.Vector3().crossVectors(x, pr.up).normalize()
        const y = new THREE.Vector3().crossVectors(z, x).normalize()
        const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
        cols.push({ pos: mid.toArray(), q: q.toArray(), half: [pr.a.distanceTo(pr.b) / 2, 0.6, 0.06] })
      }
    }
    // overpass colliders
    if (OVERPASS) {
      const o = OVERPASS
      const add = (x, y, z, hx, hy, hz, rx = 0) => {
        const q = o.q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)))
        cols.push({ pos: new THREE.Vector3(x, y, z).applyQuaternion(o.q).add(o.origin).toArray(), q: q.toArray(), half: [hx, hy, hz] })
      }
      add(0, 5.6, 0, 9.5, 0.22, 1.2)
      add(0, 6.2, 1.25, 9.5, 0.6, 0.05)
      add(0, 6.2, -1.25, 9.5, 0.6, 0.05)
      for (const x of [-6, 6]) add(x, 2.8, 0, 0.28, 2.8, 0.28)
      const run = 18 * 0.38
      const ang = Math.atan2(5.6, run)
      const len = Math.hypot(run, 5.6)
      for (const sx of [-1, 1]) {
        add(sx * 8.6, 2.8 - 0.12, 1.2 + run / 2, 0.8, 0.12, len / 2, ang)
        add(sx * 8.6 + 0.9, 3.2, 1.2 + run / 2, 0.05, 0.7, len / 2, ang)
        add(sx * 8.6 - 0.9, 3.2, 1.2 + run / 2, 0.05, 0.7, len / 2, ang)
      }
    }
    const roads = buildRoads()
    for (const br of roads.bridges) {
      const mid = br.a.clone().add(br.b).multiplyScalar(0.5)
      const x = br.b.clone().sub(br.a)
      const len = x.length() + 0.05
      x.normalize()
      const z = new THREE.Vector3().crossVectors(x, br.up).normalize()
      const y = new THREE.Vector3().crossVectors(z, x).normalize()
      const F = new THREE.Matrix4().makeBasis(x, y, z).setPosition(mid)
      part(P, F, BASE.box, [len, 0.5, WALK_HALF * 2 + 0.2], [0, -0.2, 0], '#a9a79d')
      for (const s of [-1, 1]) {
        part(P, F, BASE.box, [len, 1.0, 0.25], [0, 0.5, s * (WALK_HALF + 0.05)], '#d8d5ca')
        part(P, F, BASE.box, [len, 0.12, 0.35], [0, 1.02, s * (WALK_HALF + 0.05)], '#b9b6ab')
      }
      const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z))
      const at = (yy, zz) => new THREE.Vector3(0, yy, zz).applyQuaternion(q).add(mid).toArray()
      cols.push({ pos: at(-0.2, 0), q: q.toArray(), half: [len / 2 + 0.3, 0.3, WALK_HALF + 0.1] })
      cols.push({ pos: at(0.6, WALK_HALF + 0.05), q: q.toArray(), half: [len / 2, 0.6, 0.12] })
      cols.push({ pos: at(0.6, -WALK_HALF - 0.05), q: q.toArray(), half: [len / 2, 0.6, 0.12] })
    }
    return { bGeo: B.build(), eGeo: E.build(), pGeo: P.build(), wGeo: wg, roads: roads.geo, cols, poleCols }
  }, [])
  const mats = useMemo(
    () => ({
      solid: toonVC(),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
      wire: new THREE.LineBasicMaterial({ color: '#2a2f33' }),
      road: roadMaterial(),
    }),
    []
  )
  return (
    <group>
      <mesh geometry={data.roads} material={mats.road} receiveShadow />
      <mesh geometry={data.bGeo} material={mats.solid} castShadow receiveShadow />
      <mesh geometry={data.pGeo} material={mats.solid} castShadow receiveShadow />
      <mesh geometry={data.eGeo} material={mats.glow} />
      <lineSegments geometry={data.wGeo} material={mats.wire} frustumCulled={false} />
      <RigidBody type="fixed" colliders={false}>
        {data.cols.map((c, i) => (
          <CuboidCollider key={i} args={c.half} position={c.pos} quaternion={c.q} />
        ))}
        {data.poleCols.map((c, i) => (
          <CylinderCollider key={'p' + i} args={[c.hh, 0.18]} position={c.pos} quaternion={c.q} />
        ))}
      </RigidBody>
    </group>
  )
}
