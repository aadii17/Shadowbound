// Apply an Appearance (game/appearance/appearance.ts) to a Ren-skeleton rig:
// material recolours, painted face, hair style, body scale, outfit overlays and
// accessories on named sockets (head, back, hip, hand_L, hand_R). Cosmetic only.
// Overlay / accessory meshes are placeholders until real modular meshes exist.
import * as THREE from 'three'
import { createToonMaterial } from '../../game/render/toonMaterial'
import { addOutlines } from '../../game/render/outline'
import { sanitizeAppearance } from '../../game/appearance/appearance'
import { rebuildHair, attachRigid } from './renAnime'

const SOCKETS = { head: 'head', back: 'chest', hip: 'hips', hand_L: 'hand_L', hand_R: 'hand_R', chest: 'chest', arm_L: 'upper_arm_L', arm_R: 'upper_arm_R' }

/** named attachment sockets; children are placed in rest-pose model space */
export function ensureSockets(rig) {
  if (rig.sockets) return rig.sockets
  rig.sockets = {}
  for (const [name, boneName] of Object.entries(SOCKETS)) {
    const bone = rig.bones[boneName]
    if (!bone) continue
    const s = new THREE.Group()
    s.name = 'socket_' + name
    attachRigid(bone, s, rig.restMat?.[boneName])
    rig.sockets[name] = s
  }
  return rig.sockets
}

const toon = (color, o = {}) => createToonMaterial({ color, shadowTint: '#3a3170', rimStrength: 0.3, ...o })
const dark = (hex, k) => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString()

function mesh(geo, mat, pos, rot = [0, 0, 0], scale = [1, 1, 1]) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(...pos)
  m.rotation.set(...rot)
  m.scale.set(...scale)
  m.castShadow = true
  return m
}

// ---------------------------------------------------------------- outfit overlays (placeholders)
function buildOutfit(style, a, sockets, add) {
  if (style === 'haori') {
    // open-front overcoat: upper shell on the chest, skirt panels on the hips
    const coat = toon(a.outfit.overlay || a.outfit.coat, { side: THREE.DoubleSide })
    const trim = toon(a.outfit.trim, { side: THREE.DoubleSide, rimStrength: 0.15 })
    const upper = new THREE.CylinderGeometry(0.21, 0.27, 0.46, 18, 1, true, Math.PI * 0.2, Math.PI * 1.6)
    add('chest', mesh(upper, coat, [0, 1.2, -0.01]))
    const lower = new THREE.CylinderGeometry(0.27, 0.36, 0.5, 18, 1, true, Math.PI * 0.22, Math.PI * 1.56)
    add('hip', mesh(lower, coat, [0, 0.74, -0.01]))
    const hem = new THREE.CylinderGeometry(0.362, 0.365, 0.05, 18, 1, true, Math.PI * 0.22, Math.PI * 1.56)
    add('hip', mesh(hem, trim, [0, 0.5, -0.01]))
    // wide sleeves
    for (const s of [-1, 1]) {
      const sleeve = new THREE.CylinderGeometry(0.075, 0.13, 0.3, 12, 1, true)
      add(s > 0 ? 'arm_L' : 'arm_R', mesh(sleeve, coat, [s * 0.33, 1.3, 0], [0, 0, s * 1.2]))
    }
  } else if (style === 'armored') {
    const plate = toon(a.outfit.overlay && a.outfit.overlay !== a.outfit.coat ? a.outfit.overlay : dark(a.outfit.coat, 1.6), { rimStrength: 0.55, rimColor: '#ffffff' })
    const trim = toon(a.outfit.trim)
    for (const s of [-1, 1]) {
      const pauldron = new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)
      add(s > 0 ? 'arm_L' : 'arm_R', mesh(pauldron, plate, [s * 0.215, 1.405, 0], [0, 0, -s * 0.45], [1, 0.75, 1.05]))
      add(s > 0 ? 'arm_L' : 'arm_R', mesh(new THREE.TorusGeometry(0.096, 0.008, 6, 20), trim, [s * 0.215, 1.405, 0], [Math.PI / 2, 0, -s * 0.45]))
    }
    add('chest', mesh(new THREE.BoxGeometry(0.22, 0.17, 0.035), plate, [0, 1.31, 0.122], [-0.1, 0, 0]))
    add('chest', mesh(new THREE.BoxGeometry(0.23, 0.02, 0.04), trim, [0, 1.225, 0.126], [-0.1, 0, 0]))
  }
}

// ---------------------------------------------------------------- accessories (placeholders)
function buildAccessories(a, add) {
  const metal = toon('#c9ccd6', { rimStrength: 0.6, rimColor: '#ffffff' })
  const acc = a.accessories
  if (acc.earCuff) {
    add('head', mesh(new THREE.TorusGeometry(0.0085, 0.0016, 6, 20), metal, [-0.104, 1.6, -0.006], [0, Math.PI / 2, 0]), false)
    add('head', mesh(new THREE.TorusGeometry(0.006, 0.0014, 6, 16), metal, [-0.103, 1.622, -0.012], [0, Math.PI / 2, 0]), false)
  }
  if (acc.mask) {
    // fox half-mask worn on the side of the head
    const white = toon('#f1ede4')
    const red = toon('#c33b45')
    const m = mesh(new THREE.SphereGeometry(0.06, 14, 10, 0, Math.PI, 0, Math.PI * 0.75), white, [-0.1, 1.69, 0.035], [0.3, -1.25, 0.25], [1, 1.15, 0.55])
    add('head', m)
    add('head', mesh(new THREE.BoxGeometry(0.004, 0.04, 0.004), red, [-0.118, 1.705, 0.055], [0, -1.25, 0.6]), false)
    for (const s of [-1, 1]) add('head', mesh(new THREE.ConeGeometry(0.014, 0.035, 4), white, [-0.105 + s * 0.012, 1.755, 0.04], [0, -1.25, s * 0.4]))
  }
  if (acc.ornament) {
    // wisteria hair ornament: blossom cluster + hanging strands
    const lilac = toon('#b89cff', { emissive: '#6a4cff', emissiveIntensity: 0.25 })
    const gold = toon('#d4b96b')
    const base = [0.085, 1.735, 0.01]
    for (let i = 0; i < 5; i++) add('head', mesh(new THREE.SphereGeometry(0.011, 8, 6), lilac, [base[0] + Math.cos(i * 1.3) * 0.014, base[1] + Math.sin(i * 1.3) * 0.01, base[2] + (i - 2) * 0.006]), false)
    for (let i = 0; i < 3; i++) add('head', mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.07, 4), gold, [base[0] + 0.01, base[1] - 0.045, base[2] - 0.01 + i * 0.01]), false)
  }
  if (acc.foxEars) {
    const fur = toon(a.hair.base)
    const inner = toon(a.hair.highlight)
    for (const s of [-1, 1]) {
      add('head', mesh(new THREE.ConeGeometry(0.035, 0.085, 5), fur, [s * 0.062, 1.8, -0.02], [-0.15, 0, -s * 0.38]))
      add('head', mesh(new THREE.ConeGeometry(0.02, 0.055, 5), inner, [s * 0.064, 1.795, -0.008], [-0.15, 0, -s * 0.38]), false)
    }
  }
  if (acc.tail) {
    // one large fox tail from the small of the back: tapered segments, base colour fading to the highlight
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.98, -0.15), new THREE.Vector3(0, 0.82, -0.42), new THREE.Vector3(0.05, 0.62, -0.62), new THREE.Vector3(0.12, 0.48, -0.66), new THREE.Vector3(0.2, 0.42, -0.5)])
    const n = 7
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1)
      const p = curve.getPoint(t)
      const r = 0.07 + Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.11
      const col = new THREE.Color(a.hair.base).lerp(new THREE.Color(a.hair.highlight), THREE.MathUtils.smoothstep(t, 0.55, 1))
      const seg = mesh(new THREE.SphereGeometry(r, 12, 10), toon('#' + col.getHexString(), { rimStrength: 0.45, rimColor: '#ffffff' }), [p.x, p.y, p.z], [0, 0, 0], [1, 1, 1.35])
      add('hip', seg, i === 0 || i === n - 1)
    }
  }
  if (acc.charm) {
    // hanging charm tag at the hip (REF-01 detail)
    const cord = toon('#6a4cff')
    const tag = toon('#d8cfb6')
    add('hip', mesh(new THREE.CylinderGeometry(0.003, 0.003, 0.08, 4), cord, [0.19, 0.93, 0.05]), false)
    add('hip', mesh(new THREE.BoxGeometry(0.035, 0.065, 0.006), tag, [0.19, 0.86, 0.05]))
  }
  if (acc.back === 'scabbard') {
    const lac = toon('#17151d', { rimStrength: 0.45 })
    const band = toon(a.outfit.trim)
    add('back', mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.92, 8), lac, [0.02, 1.12, -0.17], [0, 0, 0.62]))
    add('back', mesh(new THREE.CylinderGeometry(0.027, 0.027, 0.03, 8), band, [-0.12, 1.32, -0.17], [0, 0, 0.62]), false)
  } else if (acc.back === 'gourd') {
    const gourd = toon('#c3ad8f')
    const rope = toon('#a93c4a')
    add('hip', mesh(new THREE.SphereGeometry(0.06, 12, 10), gourd, [-0.17, 0.86, -0.1]))
    add('hip', mesh(new THREE.SphereGeometry(0.042, 12, 10), gourd, [-0.17, 0.95, -0.1]))
    add('hip', mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14), rope, [-0.17, 0.905, -0.1], [Math.PI / 2, 0, 0]), false)
  }
}

function clearExtras(rig) {
  for (const o of rig.extras || []) {
    o.parent?.remove(o)
    o.traverse((n) => n.geometry && n.geometry.dispose())
  }
  rig.extras = []
  for (const r of rig.extraOutlines || []) r.remove()
  rig.extraOutlines = []
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** apply an appearance to a rig (cheap when only colours change) */
export function applyAppearance(rig, raw) {
  const a = sanitizeAppearance(raw)
  const prev = rig.appliedAppearance
  ensureSockets(rig)

  // ---- material recolours ----
  const map = {
    M_coat: a.outfit.coat,
    M_coat_dark: dark(a.outfit.coat, 0.72),
    M_violet: a.outfit.trim,
    M_pants: a.outfit.pants,
    M_boot: a.outfit.boots,
    M_glove: a.outfit.gloves,
    M_strap: dark(a.outfit.coat, 1.25),
    M_skin: a.face.skin,
    M_lips: a.face.skin,
  }
  rig.scene.traverse((o) => {
    if (!o.isMesh || !o.material || o.userData.isOutline) return
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      const col = map[m.name]
      if (!col) continue
      m.color.set(col)
      if (m.name === 'M_violet') m.emissive?.set(col)
    }
  })

  // ---- face ----
  if (!prev || !same(prev.eyes, a.eyes) || prev.face.brows !== a.face.brows || prev.face.mark !== a.face.mark)
    rig.face?.repaint({ iris: a.eyes.iris, eyeShape: a.eyes.shape, highlight: a.eyes.highlight, glow: a.eyes.glow, brows: a.face.brows, mark: a.face.mark })

  // ---- hair ----
  if (!prev || !same(prev.hair, a.hair)) rebuildHair(rig, a.hair.style, a.hair.base, a.hair.highlight)

  // ---- body (uniform height, slight build width) ----
  const w = a.body.build === 'slim' ? 0.94 : a.body.build === 'broad' ? 1.07 : 1
  rig.scene.scale.set(w * a.body.height, a.body.height, w * a.body.height)

  // ---- outfit overlays + accessories ----
  if (!prev || !same(prev.outfit, a.outfit) || !same(prev.accessories, a.accessories) || prev.hair.base !== a.hair.base || prev.hair.highlight !== a.hair.highlight) {
    clearExtras(rig)
    const groups = {}
    const add = (socket, obj, outline = true) => {
      const s = rig.sockets[socket]
      if (!s) return
      if (!groups[socket]) {
        groups[socket] = new THREE.Group()
        groups[socket].name = 'extras_' + socket
        s.add(groups[socket])
        rig.extras.push(groups[socket])
      }
      if (!outline) obj.userData.noOutline = true
      groups[socket].add(obj)
    }
    buildOutfit(a.outfit.style, a, rig.sockets, add)
    buildAccessories(a, add)
    for (const g of Object.values(groups)) rig.extraOutlines.push(addOutlines(g, { width: 0.0024 }))
  }

  rig.aura = a.aura
  rig.appliedAppearance = structuredClone(a)
  return a
}
