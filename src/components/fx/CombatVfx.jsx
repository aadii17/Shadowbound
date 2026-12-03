// Sample VFX set (brief §2.2): slash trail ribbon, hit-spark flipbook, shockwave shader.
// All pooled; additive blending on small screen areas only.
import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { vfx } from '../../game/render/vfx'

/** skip drawing during override-material passes (the normal pass behind the ink edges) */
export function hideFromOverride(obj) {
  obj.onBeforeRender = (_r, scene, _c, geometry) => {
    if (scene.overrideMaterial) {
      if (geometry.drawRange.count !== 0) {
        obj.userData.drawCount = geometry.drawRange.count
        geometry.drawRange.count = 0
      }
    } else if (geometry.drawRange.count === 0 && obj.userData.drawCount !== undefined) geometry.drawRange.count = obj.userData.drawCount
  }
  return obj
}

// ---------------------------------------------------------------- slash trail
const TRAIL_SAMPLES = 28
const TRAIL_LIFE = 0.16

const trailMat = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: { uInner: { value: new THREE.Color('#6a4cff') }, uOuter: { value: new THREE.Color('#f2eeff') }, uBoost: { value: 2.2 } },
    vertexShader: /* glsl */ `
      attribute float aAge;
      attribute float aSide;
      varying float vAge;
      varying float vSide;
      void main() {
        vAge = aAge;
        vSide = aSide;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uInner;
      uniform vec3 uOuter;
      uniform float uBoost;
      varying float vAge;
      varying float vSide;
      void main() {
        float fade = pow(clamp(1.0 - vAge, 0.0, 1.0), 1.6);
        float edge = smoothstep(0.0, 0.85, vSide);          // transparent at the hilt, bright at the tip
        float core = smoothstep(0.75, 1.0, vSide) * 0.8;    // hot edge along the blade path
        vec3 col = mix(uInner, uOuter, edge) * uBoost + core;
        gl_FragColor = vec4(col * fade * edge, fade * edge);
      }`,
  })

/**
 * Ribbon swept by the blade. `active()` says when to emit (e.g. the player is
 * mid-swing); anchors default to vfx.blade (set by the player model).
 */
export function SlashTrail({ active, base, tip, color }) {
  const mesh = useRef(null)
  const state = useMemo(() => {
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array(TRAIL_SAMPLES * 2 * 3)
    const age = new Float32Array(TRAIL_SAMPLES * 2)
    const side = new Float32Array(TRAIL_SAMPLES * 2)
    for (let i = 0; i < TRAIL_SAMPLES; i++) {
      side[i * 2] = 0
      side[i * 2 + 1] = 1
    }
    const idx = []
    for (let i = 0; i < TRAIL_SAMPLES - 1; i++) {
      const a = i * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
    geo.setIndex(idx)
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('aAge', new THREE.BufferAttribute(age, 1))
    geo.setAttribute('aSide', new THREE.BufferAttribute(side, 1))
    geo.setDrawRange(0, 0)
    const mat = trailMat()
    if (color) mat.uniforms.uInner.value.set(color)
    return { geo, mat, samples: [], a: new THREE.Vector3(), b: new THREE.Vector3() }
  }, [color])

  useFrame((_, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const s = state.samples
    for (const x of s) x.t += dt
    while (s.length && s[0].t > TRAIL_LIFE) s.shift()
    const bA = base || vfx.blade.base
    const bB = tip || vfx.blade.tip
    if (active() && bA && bB && bB.visible !== false) {
      bA.getWorldPosition(state.a)
      bB.getWorldPosition(state.b)
      // interpolate when the blade moved far in one frame so fast swings stay smooth
      const last = s[s.length - 1]
      const steps = last ? Math.min(4, Math.ceil(last.tip.distanceTo(state.b) / 0.25)) : 1
      for (let k = 1; k <= steps; k++) {
        const f = k / steps
        s.push({
          base: last ? last.base.clone().lerp(state.a, f) : state.a.clone(),
          tip: last ? last.tip.clone().lerp(state.b, f) : state.b.clone(),
          t: (1 - f) * dt,
        })
      }
      while (s.length > TRAIL_SAMPLES) s.shift()
    }
    const pos = state.geo.attributes.position.array
    const age = state.geo.attributes.aAge.array
    for (let i = 0; i < s.length; i++) {
      const x = s[i]
      pos.set([x.base.x, x.base.y, x.base.z, x.tip.x, x.tip.y, x.tip.z], i * 6)
      age[i * 2] = age[i * 2 + 1] = x.t / TRAIL_LIFE
    }
    state.geo.attributes.position.needsUpdate = true
    state.geo.attributes.aAge.needsUpdate = true
    state.geo.setDrawRange(0, Math.max(0, (s.length - 1) * 6))
    state.geo.computeBoundingSphere()
  })
  return <mesh ref={(m) => { mesh.current = m; if (m) hideFromOverride(m) }} geometry={state.geo} material={state.mat} frustumCulled={false} renderOrder={5} />
}

// ---------------------------------------------------------------- hit spark flipbook
const SPARK_POOL = 16
const FRAMES = 16 // 4×4 sheet
const SPARK_DUR = 0.2

/** procedural 4×4 flipbook: a star burst that expands, thins and fades */
function makeSparkSheet() {
  const cell = 64
  const c = document.createElement('canvas')
  c.width = c.height = cell * 4
  const g = c.getContext('2d')
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const rays = Array.from({ length: 9 }, () => ({ a: rnd() * Math.PI * 2, l: 0.55 + rnd() * 0.45, w: 1.5 + rnd() * 2.5 }))
  for (let f = 0; f < FRAMES; f++) {
    const k = f / (FRAMES - 1)
    const cx = (f % 4) * cell + cell / 2
    const cy = Math.floor(f / 4) * cell + cell / 2
    const fade = 1 - k
    // core flash
    const core = g.createRadialGradient(cx, cy, 0, cx, cy, cell * (0.18 + k * 0.25))
    core.addColorStop(0, `rgba(255,255,255,${fade})`)
    core.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = core
    g.fillRect(cx - cell / 2, cy - cell / 2, cell, cell)
    // rays: grow out, the inner end chases the outer end
    g.strokeStyle = `rgba(255,255,255,${Math.min(1, fade * 1.4)})`
    g.lineCap = 'round'
    for (const r of rays) {
      const outer = (0.15 + k * 0.85) * r.l * cell * 0.48
      const inner = Math.max(0, k * 1.3 - 0.3) * outer
      g.lineWidth = r.w * (1 - k * 0.7)
      g.beginPath()
      g.moveTo(cx + Math.cos(r.a) * inner, cy + Math.sin(r.a) * inner)
      g.lineTo(cx + Math.cos(r.a) * outer, cy + Math.sin(r.a) * outer)
      g.stroke()
    }
  }
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.repeat.set(0.25, 0.25)
  return tex
}

export function HitSparks() {
  const group = useRef(null)
  const pool = useMemo(() => {
    if (typeof document === 'undefined') return []
    const sheet = makeSparkSheet()
    return Array.from({ length: SPARK_POOL }, () => {
      const tex = sheet.clone()
      tex.needsUpdate = true
      const mat = new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false })
      const sp = hideFromOverride(new THREE.Sprite(mat))
      sp.visible = false
      sp.renderOrder = 6
      return { sp, tex, t: 1, dur: SPARK_DUR, size: 1 }
    })
  }, [])
  const next = useRef(0)
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    if (!g.children.length && pool.length) g.add(...pool.map((p) => p.sp))
    while (vfx.sparks.length) {
      const e = vfx.sparks.shift()
      const p = pool[next.current++ % pool.length]
      if (!p) break
      p.t = 0
      p.size = 1.1 * e.scale
      p.sp.position.copy(e.pos)
      p.sp.material.rotation = Math.random() * Math.PI * 2
      // HDR colour so the spark core blooms
      p.sp.material.color.copy(e.color).multiplyScalar(2.4)
      p.sp.visible = true
    }
    const dt = Math.min(delta, 1 / 20)
    for (const p of pool) {
      if (!p.sp.visible) continue
      p.t += dt / p.dur
      if (p.t >= 1) {
        p.sp.visible = false
        continue
      }
      const f = Math.min(FRAMES - 1, Math.floor(p.t * FRAMES))
      p.tex.offset.set((f % 4) * 0.25, 0.75 - Math.floor(f / 4) * 0.25)
      p.sp.scale.setScalar(p.size * (0.7 + p.t * 0.6))
    }
  })
  return <group ref={group} />
}

// ---------------------------------------------------------------- shockwave shader
const SHOCK_POOL = 6
const shockVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`
const shockFrag = /* glsl */ `
  uniform float uT;
  uniform vec3 uColor;
  uniform float uSeed;
  varying vec2 vUv;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float noise(float x) { float i = floor(x); float f = fract(x); return mix(hash(i + uSeed), hash(i + 1.0 + uSeed), f * f * (3.0 - 2.0 * f)); }
  void main() {
    vec2 p = vUv * 2.0 - 1.0;
    float r = length(p);
    float a = atan(p.y, p.x);
    float t = uT;
    float radius = 1.0 - pow(1.0 - t, 2.4);              // fast out, slow settle
    float wobble = (noise(a * 6.0 + t * 4.0) - 0.5) * 0.08 * (1.0 - t);
    float w = mix(0.16, 0.025, t);
    float ring = 1.0 - smoothstep(0.0, w, abs(r - radius * 0.92 - wobble));
    float inner = smoothstep(radius * 0.92, 0.0, r) * 0.18 * (1.0 - t);
    float fade = pow(1.0 - t, 1.3);
    float a2 = (ring + inner) * fade * step(r, 1.0);
    gl_FragColor = vec4(uColor * (0.9 + ring * 1.3) * a2, a2);
  }`

export function Shockwaves() {
  const group = useRef(null)
  const pool = useMemo(
    () =>
      Array.from({ length: SHOCK_POOL }, () => {
        const mat = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
          uniforms: { uT: { value: 1 }, uColor: { value: new THREE.Color() }, uSeed: { value: 0 } },
          vertexShader: shockVert,
          fragmentShader: shockFrag,
        })
        const m = hideFromOverride(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat))
        m.visible = false
        m.renderOrder = 4
        return { m, t: 1, dur: 0.45 }
      }),
    []
  )
  const next = useRef(0)
  const z = useMemo(() => new THREE.Vector3(0, 0, 1), [])
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    if (!g.children.length) g.add(...pool.map((p) => p.m))
    while (vfx.shocks.length) {
      const e = vfx.shocks.shift()
      const p = pool[next.current++ % pool.length]
      p.t = 0
      p.dur = e.duration
      p.m.position.copy(e.pos).addScaledVector(e.up, 0.06)
      p.m.quaternion.setFromUnitVectors(z, e.up)
      p.m.scale.setScalar(e.radius)
      p.m.material.uniforms.uColor.value.copy(e.color)
      p.m.material.uniforms.uSeed.value = Math.random() * 100
      p.m.visible = true
    }
    const dt = Math.min(delta, 1 / 20)
    for (const p of pool) {
      if (!p.m.visible) continue
      p.t += dt / p.dur
      if (p.t >= 1) p.m.visible = false
      else p.m.material.uniforms.uT.value = p.t
    }
  })
  return <group ref={group} />
}
