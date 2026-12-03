// Binds the Blender-built, rigged Ren Arata GLB to the game:
// toon materials, bone lookup with rest poses, blinkable eyes,
// and hand attachments (sword + artifact glow).
import * as THREE from 'three'
import { createToonMaterial, renToonPreset } from '../../game/render/toonMaterial'
import { addOutlines } from '../../game/render/outline'
import { applyAnimeDetail, PALETTES } from './renAnime'

// rig cache lives outside userData so the set-up scene can still be cloned (SkeletonUtils)
const RIGS = new WeakMap()
const _qa = new THREE.Quaternion()
const _qb = new THREE.Quaternion()
const _e = new THREE.Euler()

// materials that should keep a glow
const GLOW = { M_violet: 0.5, M_hair_violet: 0.35, M_eye_hi: 1.2, M_iris: 0.25 }

function toonify(src) {
  const name = src.name || ''
  // Phase 05: banded toon with tinted shadows, rim light and a hair angel ring (game/render/toonMaterial.ts)
  const m = createToonMaterial(renToonPreset(name, src))
  if (GLOW[name] !== undefined) {
    m.emissive = src.color.clone()
    m.emissiveIntensity = GLOW[name]
  }
  return m
}

/**
 * @param scene   gltf.scene (used directly: there is one player)
 * @param opts    { sword: Object3D, artifact: Object3D, palette?: 'ren' | 'protagonist' }
 */
export function setupRen(scene, opts = {}) {
  // useGLTF caches the scene: set it up once and reuse it on remounts
  if (RIGS.has(scene)) return RIGS.get(scene)
  // the export carries the Blender preview rig (lights, cameras): drop it
  const strip = []
  scene.traverse((o) => {
    if (o.isLight || o.isCamera) strip.push(o)
  })
  for (const o of strip) o.parent && o.parent.remove(o)
  scene.updateMatrixWorld(true)
  const cache = {}
  const bones = {}
  const eyes = []
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (o.isMesh) {
      o.castShadow = true
      o.receiveShadow = true
      o.frustumCulled = false
      const mats = Array.isArray(o.material) ? o.material : [o.material]
      const conv = mats.map((mm) => cache[mm.uuid] || (cache[mm.uuid] = toonify(mm)))
      o.material = Array.isArray(o.material) ? conv : conv[0]
    }
  })
  // rest pose: local + model-space quaternion for every bone
  const rest = {}
  for (const [n, b] of Object.entries(bones)) {
    rest[n] = { local: b.quaternion.clone(), world: b.getWorldQuaternion(new THREE.Quaternion()), pos: b.position.clone() }
  }

  // eyes: re-parent as rigid meshes under the head bone so they can blink
  const head = bones.head
  const toBlink = []
  scene.traverse((o) => {
    if (o.isSkinnedMesh && /eye/i.test(o.name)) toBlink.push(o)
  })
  for (const sm of toBlink) {
    const geo = sm.geometry.clone()
    geo.deleteAttribute('skinIndex')
    geo.deleteAttribute('skinWeight')
    geo.applyMatrix4(sm.matrixWorld)
    geo.computeBoundingBox()
    const c = geo.boundingBox.getCenter(new THREE.Vector3())
    geo.translate(-c.x, -c.y, -c.z)
    const mesh = new THREE.Mesh(geo, sm.material)
    const holder = attach(head, c, rest.head.world)
    holder.add(mesh)
    mesh.userData.noOutline = true
    eyes.push(mesh)
    sm.visible = false
  }

  // inverted-hull ink outlines on the body and hair (eyes and props excluded)
  const outlines = addOutlines(scene, { exclude: /eye/i })

  // hand attachments, offsets given in model space (character faces +Z, +X = his left)
  if (opts.sword && bones.hand_L) {
    const h = attach(bones.hand_L, worldPoint(bones.hand_L, new THREE.Vector3(0.005, -0.075, 0.0)), rest.hand_L.world)
    h.add(opts.sword)
  }
  if (opts.artifact && bones.hand_R) {
    const h = attach(bones.hand_R, worldPoint(bones.hand_R, new THREE.Vector3(-0.01, -0.06, 0.03)), rest.hand_R.world)
    h.add(opts.artifact)
  }
  const rig = { scene, bones, rest, eyes, outlines }
  // anime detail pass: painted face, sculpted clump hair, earring (renAnime.js)
  applyAnimeDetail(rig, PALETTES[opts.palette || 'ren'] || PALETTES.ren)
  RIGS.set(scene, rig)
  if (import.meta.env && import.meta.env.DEV) window.__renRig = rig
  return rig
}

function worldPoint(bone, offset) {
  return bone.getWorldPosition(new THREE.Vector3()).add(offset)
}

/** a holder under `bone` whose axes match model space in the rest pose, placed at model-space point p */
function attach(bone, p, boneRestWorld) {
  const holder = new THREE.Group()
  bone.add(holder)
  holder.position.copy(bone.worldToLocal(p.clone()))
  holder.quaternion.copy(boneRestWorld).invert()
  const s = bone.getWorldScale(new THREE.Vector3())
  holder.scale.set(1 / s.x, 1 / s.y, 1 / s.z)
  return holder
}

/**
 * Pose a bone with a rotation expressed in model axes (x = pitch, y = yaw, z = roll),
 * relative to its rest pose. Matches the old hand-built rig's conventions.
 */
export function poseBone(rig, name, x = 0, y = 0, z = 0) {
  const b = rig.bones[name]
  if (!b) return
  const r = rig.rest[name]
  _qa.setFromEuler(_e.set(x, y, z, 'XYZ'))
  // local = restLocal * (restWorld^-1 * delta * restWorld)
  _qb.copy(r.world).invert().multiply(_qa).multiply(r.world)
  b.quaternion.copy(r.local).multiply(_qb)
}
