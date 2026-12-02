import { useMemo } from 'react'
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RigidBody, CylinderCollider, BallCollider } from '@react-three/rapier'
import { R, mulberry32, randomDir, quatFromUpForward, clamp } from '../../game/math'
import { heightAt, corruptionAt, parkAt } from '../../game/terrain'
import { blockedByCity, WALK_HALF } from '../../game/city'
import { SITES, pathPts, riverPts, distToPts } from '../../game/layout'
import { useGame } from '../../game/store'
import { applyWind, RAMP } from '../materials'

// ---------- geometry helpers ----------
function colored(geo, color, opts = {}) {
  let g = geo.index ? geo.toNonIndexed() : geo
  g.deleteAttribute('uv')
  if (opts.matrix) g.applyMatrix4(opts.matrix)
  const c = new THREE.Color(color)
  const n = g.attributes.position.count
  const arr = new Float32Array(n * 3)
  const c2 = opts.tip ? new THREE.Color(opts.tip) : null
  for (let i = 0; i < n; i++) {
    let cc = c
    if (c2) {
      const y = g.attributes.position.getY(i)
      cc = c.clone().lerp(c2, clamp(y / (opts.tipH || 1), 0, 1))
    }
    arr[i * 3] = cc.r
    arr[i * 3 + 1] = cc.g
    arr[i * 3 + 2] = cc.b
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3))
  return g
}
const M = (x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz))

function oakGeo(leaf = '#74c35e', leaf2 = '#5fae52') {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.16, 0.28, 1.8, 6), '#8a5f3e', { matrix: M(0, 0.9) }),
    colored(new THREE.IcosahedronGeometry(1.15, 0), leaf, { matrix: M(0, 2.35, 0) }),
    colored(new THREE.IcosahedronGeometry(0.85, 0), leaf2, { matrix: M(0.7, 1.95, 0.25, 1, 1, 1, 0.4, 0.3) }),
    colored(new THREE.IcosahedronGeometry(0.75, 0), leaf, { matrix: M(-0.55, 2.75, -0.35, 1, 1, 1, 0.2, 1) }),
  ])
}
function pineGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.12, 0.2, 1.4, 5), '#7a5236', { matrix: M(0, 0.7) }),
    colored(new THREE.ConeGeometry(1.15, 1.6, 7), '#3f9a63', { matrix: M(0, 1.7) }),
    colored(new THREE.ConeGeometry(0.9, 1.4, 7), '#4aa86b', { matrix: M(0, 2.5, 0, 1, 1, 1, 0, 0.4) }),
    colored(new THREE.ConeGeometry(0.6, 1.2, 7), '#58b876', { matrix: M(0, 3.25, 0, 1, 1, 1, 0, 0.9) }),
  ])
}
function deadGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.14, 0.3, 2.4, 5), '#3e2c3a', { matrix: M(0, 1.2) }),
    colored(new THREE.CylinderGeometry(0.05, 0.1, 1.2, 4), '#3e2c3a', { matrix: M(0.35, 2.1, 0, 1, 1, 1, 0, 0, -0.9) }),
    colored(new THREE.CylinderGeometry(0.05, 0.1, 1.0, 4), '#3e2c3a', { matrix: M(-0.3, 2.3, 0.1, 1, 1, 1, 0.3, 0, 0.8) }),
    colored(new THREE.OctahedronGeometry(0.22, 0), '#c27bff', { matrix: M(0.75, 2.6, 0, 1, 1.6, 1) }),
  ])
}
function grassGeo() {
  const blade = (rot, h, lean) => {
    const g = new THREE.BufferGeometry()
    const w = 0.06
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, w, 0, 0, lean, h, 0], 3))
    g.computeVertexNormals()
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2))
    g.rotateY(rot)
    return colored(g, '#4f9a4a', { tip: '#bfe58a', tipH: h })
  }
  return mergeGeometries([blade(0, 0.5, 0.05), blade(2.1, 0.42, -0.06), blade(4.2, 0.36, 0.08)])
}
function flowerGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.015, 0.02, 0.35, 3), '#5f9d4c', { matrix: M(0, 0.17) }),
    colored(new THREE.IcosahedronGeometry(0.08, 0), '#ffffff', { matrix: M(0, 0.37, 0, 1.4, 0.6, 1.4) }),
    colored(new THREE.IcosahedronGeometry(0.035, 0), '#ffe36a', { matrix: M(0, 0.41) }),
  ])
}
function mushroomGeo() {
  return mergeGeometries([
    colored(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 5), '#f3ead6', { matrix: M(0, 0.15) }),
    colored(new THREE.ConeGeometry(0.2, 0.18, 7), '#e8584a', { matrix: M(0, 0.36) }),
  ])
}

// ---------- placement ----------
const siteList = Object.values(SITES)
function placeOK(d, pathClear, siteClear, waterClear = 4) {
  const h = heightAt(d)
  if (h < 0.12) return null
  if (distToPts(d, riverPts) < waterClear) return null
  if (distToPts(d, pathPts) < Math.max(pathClear, WALK_HALF + 0.6)) return null
  if (blockedByCity(d, 0.8)) return null
  for (const s of siteList) {
    if (Math.acos(clamp(d.dot(s.dir), -1, 1)) * R < s.r + siteClear) return null
  }
  return h
}

function scatter(count, seed, pathClear, siteClear, fn, waterClear) {
  const rng = mulberry32(seed)
  const out = []
  const d = new THREE.Vector3()
  let tries = 0
  while (out.length < count && tries < count * 6) {
    tries++
    randomDir(rng, d)
    const h = placeOK(d, pathClear, siteClear, waterClear)
    if (h === null) continue
    const item = fn(d.clone(), h, rng)
    if (item) out.push(item)
  }
  return out
}

function toMatrix(dir, h, yaw, s, sink = 0.1, tiltRng) {
  const up = dir
  const f = new THREE.Vector3(Math.cos(yaw), 0.3, Math.sin(yaw))
  const q = quatFromUpForward(up, f)
  if (tiltRng) q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler((tiltRng() - 0.5) * 0.2, 0, (tiltRng() - 0.5) * 0.2)))
  const pos = dir.clone().multiplyScalar(R + h - sink)
  return { m: new THREE.Matrix4().compose(pos, q, new THREE.Vector3(s, s, s)), pos, q }
}

function Instanced({ geo, material, items, castShadow = true, receiveShadow = true, colors }) {
  const ref = (m) => {
    if (!m) return
    items.forEach((it, i) => {
      m.setMatrixAt(i, it.m)
      if (colors) m.setColorAt(i, it.color)
    })
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    m.computeBoundingSphere()
  }
  if (!items.length) return null
  return <instancedMesh ref={ref} args={[geo, material, items.length]} castShadow={castShadow} receiveShadow={receiveShadow} frustumCulled={false} />
}

export default function Vegetation() {
  const quality = useGame((s) => s.settings.quality)
  const data = useMemo(() => {
    const trees = { oak: [], pine: [], blossom: [], dead: [] }
    const colliders = []
    scatter(240, 11, 3.2, 3, (d, h, rng) => {
      const cor = corruptionAt(d)
      if (parkAt(d) < 0.35 && cor < 0.45) return null
      const type = cor > 0.45 ? 'dead' : rng() < 0.42 ? 'pine' : rng() < 0.28 ? 'blossom' : 'oak'
      const s = 0.85 + rng() * 0.6
      const t = toMatrix(d, h, rng() * 6.28, s, 0.15)
      const c = new THREE.Color().setHSL(0, 0, 0.9 + rng() * 0.2)
      trees[type].push({ ...t, color: c })
      colliders.push({ pos: t.pos.clone().addScaledVector(d, 0.9 * s), q: t.q, r: 0.3 * s, hh: 0.9 * s })
      return true
    })
    const rocks = []
    const rockCols = []
    scatter(40, 23, 2.2, 2, (d, h, rng) => {
      if (parkAt(d) < 0.3) return null
      const s = 0.3 + rng() * rng() * 1.6
      const t = toMatrix(d, h, rng() * 6.28, s, 0.25 * s, rng)
      t.m.multiply(new THREE.Matrix4().makeScale(1 + rng() * 0.5, 0.6 + rng() * 0.5, 1 + rng() * 0.4))
      t.color = new THREE.Color().setHSL(0.1, 0.08, 0.62 + rng() * 0.15)
      rocks.push(t)
      if (s > 0.8) rockCols.push({ pos: t.pos.clone().addScaledVector(d, 0.2 * s), r: s * 0.85 })
      return true
    })
    const grassCount = quality === 'high' ? 9000 : quality === 'medium' ? 5000 : 2500
    const grass = scatter(grassCount, 37, 1.1, 0, (d, h, rng) => {
      if (corruptionAt(d) > 0.6 || parkAt(d) < 0.25) return null
      const t = toMatrix(d, h, rng() * 6.28, 0.7 + rng() * 0.8, 0.02)
      t.color = new THREE.Color().setHSL(0.27 + rng() * 0.05, 0.4, 0.8 + rng() * 0.3)
      return t
    }, 2.2)
    const flowerCols = ['#ffd1e8', '#ffffff', '#ffe36a', '#d9c2ff', '#ff9fb2', '#9fd8ff']
    const flowers = scatter(quality === 'low' ? 400 : 1000, 41, 1.4, 0, (d, h, rng) => {
      if (corruptionAt(d) > 0.4 || parkAt(d) < 0.3) return null
      const t = toMatrix(d, h, rng() * 6.28, 0.8 + rng() * 0.7, 0.02)
      t.color = new THREE.Color(flowerCols[Math.floor(rng() * flowerCols.length)])
      return t
    }, 2.5)
    const bushes = scatter(110, 53, 2.2, 1.5, (d, h, rng) => {
      if (parkAt(d) < 0.2 && rng() > 0.25) return null
      const t = toMatrix(d, h, rng() * 6.28, 0.4 + rng() * 0.5, 0.15)
      t.m.multiply(new THREE.Matrix4().makeScale(1.2, 0.8, 1.1))
      const cor = corruptionAt(d)
      t.color = cor > 0.4 ? new THREE.Color('#6a4a7a') : new THREE.Color().setHSL(0.28 + rng() * 0.06, 0.45, 0.42 + rng() * 0.12)
      return t
    })
    const mush = scatter(40, 67, 1.5, 1, (d, h, rng) => (parkAt(d) < 0.4 ? null : toMatrix(d, h, rng() * 6.28, 0.7 + rng() * 0.8, 0.02)))
    const crystals = scatter(60, 71, 2, 1, (d, h, rng) => {
      if (corruptionAt(d) < 0.35) return null
      const t = toMatrix(d, h, rng() * 6.28, 0.5 + rng() * 0.9, 0.2, rng)
      t.m.multiply(new THREE.Matrix4().makeScale(0.6, 1.8, 0.6))
      return t
    })
    return { trees, colliders, rocks, rockCols, grass, flowers, bushes, mush, crystals }
  }, [quality])

  const mats = useMemo(() => {
    const tree = applyWind(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP }), 0.018, 0.7, 'tree')
    const grass = applyWind(new THREE.MeshToonMaterial({ vertexColors: true, side: THREE.DoubleSide, gradientMap: RAMP }), 0.55, 1.4, 'grass')
    const flower = applyWind(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP }), 0.4, 1.2, 'flower')
    const rock = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: RAMP })
    const bush = applyWind(new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: RAMP }), 0.05, 1.0, 'bush')
    const plain = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP })
    const crystal = new THREE.MeshStandardMaterial({ color: '#b46bff', emissive: '#7a2fd0', emissiveIntensity: 1.6, flatShading: true, roughness: 0.3 })
    return { tree, grass, flower, rock, bush, plain, crystal }
  }, [])
  const geos = useMemo(
    () => ({
      oak: oakGeo(),
      blossom: oakGeo('#ffc1da', '#f7a8c8'),
      pine: pineGeo(),
      dead: deadGeo(),
      grass: grassGeo(),
      flower: flowerGeo(),
      mush: mushroomGeo(),
      rock: new THREE.DodecahedronGeometry(1, 0),
      bush: new THREE.IcosahedronGeometry(1, 0),
      crystal: new THREE.OctahedronGeometry(0.5, 0),
    }),
    []
  )
  const bossDefeated = useGame((s) => s.flags.bossDefeated)

  return (
    <group>
      <RigidBody type="fixed" colliders={false}>
        {data.colliders.map((c, i) => (
          <CylinderCollider key={i} args={[c.hh, c.r]} position={c.pos.toArray()} quaternion={c.q.toArray()} />
        ))}
        {data.rockCols.map((c, i) => (
          <BallCollider key={'r' + i} args={[c.r]} position={c.pos.toArray()} />
        ))}
      </RigidBody>
      {Object.entries(data.trees).map(([k, items]) => (
        <Instanced key={k} geo={geos[k]} material={mats.tree} items={items} colors />
      ))}
      <Instanced geo={geos.rock} material={mats.rock} items={data.rocks} colors />
      <Instanced geo={geos.bush} material={mats.bush} items={data.bushes} colors />
      <Instanced geo={geos.grass} material={mats.grass} items={data.grass} colors castShadow={false} />
      <Instanced geo={geos.flower} material={mats.flower} items={data.flowers} colors castShadow={false} />
      <Instanced geo={geos.mush} material={mats.plain} items={data.mush} castShadow={false} />
      {!bossDefeated && <Instanced geo={geos.crystal} material={mats.crystal} items={data.crystals} />}
    </group>
  )
}
