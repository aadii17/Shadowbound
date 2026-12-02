import * as THREE from 'three'
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { R, WATER_H, clamp, lerp, smoothstep } from './math'
import { fbm, noise3 } from './noise'
import { SITES, LAKES, riverPts, pathPts, distToPts } from './layout'

const siteList = Object.values(SITES).map((s) => ({
  s,
  dir: s.dir,
  cosMax: Math.cos((s.r + s.blend) / R),
}))
const arena = SITES.arena

/** terrain height (metres above R) along unit direction d */
export function heightAt(d) {
  // gentle city hills: streets climb and dip like a hillside town
  let h = 0.7 + fbm(d.x * 1.8 + 5.2, d.y * 1.8, d.z * 1.8, 3) * 1.5
  h += Math.max(0, noise3(d.x * 3.0 + 11, d.y * 3.0 - 3, d.z * 3.0)) * 1.6
  if (h < 0.25) h = 0.25 + (h - 0.25) * 0.15

  // rivers
  const rd = distToPts(d, riverPts)
  if (rd < 5) h = lerp(h, -1.0, smoothstep(5, 1.6, rd))
  for (const l of LAKES) {
    const ld = Math.acos(clamp(d.dot(l.dir), -1, 1)) * R
    if (ld < l.r + 4) h = lerp(h, -1.35, smoothstep(l.r + 4, l.r - 1, ld))
  }
  // flatten sites onto their tangent plane
  for (let i = 0; i < siteList.length; i++) {
    const it = siteList[i]
    const c = d.dot(it.dir)
    if (c < it.cosMax) continue
    const dist = Math.acos(clamp(c, -1, 1)) * R
    const planeH = (R + it.s.h) / c - R
    h = lerp(h, planeH, smoothstep(it.s.r + it.s.blend, it.s.r, dist))
  }
  return h
}

export function corruptionAt(d) {
  const dist = Math.acos(clamp(d.dot(arena.dir), -1, 1)) * R
  return smoothstep(34, 14, dist)
}

const _d = new THREE.Vector3()
/** project a world position onto the terrain surface, with offset along up */
export function groundAt(p, offset = 0, out = new THREE.Vector3()) {
  _d.copy(p).normalize()
  return out.copy(_d).multiplyScalar(R + heightAt(_d) + offset)
}
export function surfacePoint(dir, offset = 0, out = new THREE.Vector3()) {
  return out.copy(dir).multiplyScalar(R + heightAt(dir) + offset)
}

export function isWater(d) {
  return heightAt(d) < WATER_H - 0.05
}

const C = (hex) => new THREE.Color(hex)
const PAL = {
  lot: C('#c9c6bb'),
  lotDark: C('#b5b2a7'),
  gravel: C('#d6d3c8'),
  grass: C('#7fb873'),
  grassLight: C('#9fcc84'),
  grassDark: C('#679f62'),
  bank: C('#9aa7a0'),
  bed: C('#4f8f8f'),
  plaza: C('#d3ccb8'),
}

/** green park zones scattered through the town */
export function parkAt(d) {
  return smoothstep(0.12, 0.3, noise3(d.x * 3.4 + 30, d.y * 3.4, d.z * 3.4 - 7))
}

/** builds render geometry (smooth, vertex-coloured) and collider data */
export function buildPlanet(detail = 56) {
  let geo = new THREE.IcosahedronGeometry(1, detail)
  geo.deleteAttribute('normal')
  geo.deleteAttribute('uv')
  geo = mergeVertices(geo, 1e-6)
  const pos = geo.attributes.position
  const dir = new THREE.Vector3()
  const colors = new Float32Array(pos.count * 3)
  const corrupt = new Float32Array(pos.count)
  const col = new THREE.Color()
  const hs = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    dir.fromBufferAttribute(pos, i).normalize()
    const h = heightAt(dir)
    hs[i] = h
    const r = R + h
    pos.setXYZ(i, dir.x * r, dir.y * r, dir.z * r)
    const nz = noise3(dir.x * 11, dir.y * 11, dir.z * 11)
    const nz2 = noise3(dir.x * 31 + 4, dir.y * 31, dir.z * 31)
    // urban ground: compacted earth / gravel lots
    col.copy(PAL.lot).lerp(PAL.gravel, clamp(nz * 0.7 + 0.5, 0, 1))
    if (nz2 > 0.4) col.lerp(PAL.lotDark, 0.4)
    // parks
    const pk = parkAt(dir)
    if (pk > 0) {
      const g = PAL.grass.clone().lerp(nz2 > 0 ? PAL.grassLight : PAL.grassDark, Math.abs(nz2) * 0.8)
      col.lerp(g, pk)
    }
    // plazas
    for (const it of siteList) {
      const dd = Math.acos(clamp(dir.dot(it.dir), -1, 1)) * R
      if (dd < it.s.r + 2) col.lerp(PAL.plaza, smoothstep(it.s.r + 2, it.s.r - 1, dd) * 0.7)
    }
    // canal banks & bed (concrete)
    if (h < 0.1) col.lerp(PAL.bank, smoothstep(0.1, -0.2, h))
    if (h < -0.5) col.lerp(PAL.bed, smoothstep(-0.5, -0.9, h))
    colors[i * 3] = col.r
    colors[i * 3 + 1] = col.g
    colors[i * 3 + 2] = col.b
    corrupt[i] = corruptionAt(dir) * (0.8 + nz * 0.2)
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  geo.setAttribute('aCorrupt', new THREE.BufferAttribute(corrupt, 1))
  geo.computeVertexNormals()
  const colVerts = new Float32Array(pos.array)
  const colIdx = new Uint32Array(geo.index.array)
  return { geometry: geo, colVerts, colIdx }
}
export const CORRUPT_COLOR = new THREE.Color('#6a4a82')
