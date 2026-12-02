// Inverted-hull outlines (brief §2.2): a back-face-only copy of each mesh pushed
// out along its normals in view space. Width grows with camera distance (so the
// line stays roughly constant on screen) and is clamped so far objects thin out.
// Skinned meshes get a SkinnedMesh outline bound to the same skeleton.
import * as THREE from 'three'

export interface OutlineOptions {
  color?: THREE.ColorRepresentation
  /** metres of push per metre of camera distance */
  width?: number
  minDist?: number
  maxDist?: number
  /** skip meshes whose name matches */
  exclude?: RegExp
}

export const outlineUniforms = {
  uWidth: { value: 0.0035 },
  uMinDist: { value: 1.5 },
  uMaxDist: { value: 22 },
  uEnabled: { value: 1 },
}

export function createOutlineMaterial(o: OutlineOptions = {}) {
  const m = new THREE.MeshBasicMaterial({ color: o.color ?? '#14112a', side: THREE.BackSide })
  m.userData.outline = true
  const local = {
    uWidth: o.width !== undefined ? { value: o.width } : outlineUniforms.uWidth,
    uMinDist: o.minDist !== undefined ? { value: o.minDist } : outlineUniforms.uMinDist,
    uMaxDist: o.maxDist !== undefined ? { value: o.maxDist } : outlineUniforms.uMaxDist,
    uEnabled: outlineUniforms.uEnabled,
  }
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, local)
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nuniform float uWidth;\nuniform float uMinDist;\nuniform float uMaxDist;\nuniform float uEnabled;'
    )
    shader.vertexShader = shader.vertexShader.replace(
      '#include <project_vertex>',
      /* glsl */ `#include <project_vertex>
      #if defined( USE_ENVMAP ) || defined( USE_SKINNING )
        vec3 olN = normalize( transformedNormal );
      #else
        vec3 olN = normalize( normalMatrix * normal );
      #endif
      float olDist = clamp( -mvPosition.z, uMinDist, uMaxDist );
      mvPosition.xyz += olN * uWidth * olDist * uEnabled;
      gl_Position = projectionMatrix * mvPosition;`
    )
  }
  m.customProgramCacheKey = () => 'sb-outline'
  return m
}

/** add hull outlines to every mesh under `root`; returns a remover */
export function addOutlines(root: THREE.Object3D, o: OutlineOptions = {}) {
  const mat = createOutlineMaterial(o)
  const made: THREE.Mesh[] = []
  const targets: THREE.Mesh[] = []
  root.traverse((n) => {
    const mesh = n as THREE.Mesh
    if (!mesh.isMesh || mesh.userData.isOutline || mesh.userData.noOutline || !mesh.visible) return
    if (o.exclude && o.exclude.test(mesh.name)) return
    targets.push(mesh)
  })
  for (const mesh of targets) {
    let ol: THREE.Mesh
    const sk = mesh as THREE.SkinnedMesh
    if (sk.isSkinnedMesh) {
      const s = new THREE.SkinnedMesh(sk.geometry, mat)
      s.bind(sk.skeleton, sk.bindMatrix)
      s.bindMode = sk.bindMode
      ol = s
    } else ol = new THREE.Mesh(mesh.geometry, mat)
    ol.name = mesh.name + '_outline'
    ol.userData.isOutline = true
    ol.castShadow = false
    ol.receiveShadow = false
    ol.frustumCulled = mesh.frustumCulled
    ol.position.copy(mesh.position)
    ol.quaternion.copy(mesh.quaternion)
    ol.scale.copy(mesh.scale)
    mesh.parent?.add(ol)
    made.push(ol)
  }
  return {
    material: mat,
    meshes: made,
    remove() {
      for (const m of made) m.parent?.remove(m)
      mat.dispose()
    },
  }
}
