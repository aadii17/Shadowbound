import { useMemo } from 'react'
import * as THREE from 'three'
import { RigidBody, TrimeshCollider } from '@react-three/rapier'
import { buildPlanet } from '../../game/terrain'
import { R, WATER_H } from '../../game/math'
import { windUniforms, RAMP } from '../materials'

export const corruptionUniforms = { uCleanse: { value: 0 } }

function terrainMaterial() {
  const m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: RAMP })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCleanse = corruptionUniforms.uCleanse
    sh.uniforms.uTime = windUniforms.uTime
    sh.uniforms.uCorruptColor = { value: new THREE.Color('#6a4a82') }
    sh.vertexShader = 'attribute float aCorrupt;\nvarying float vCorrupt;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vCorrupt = aCorrupt;')
    sh.fragmentShader =
      'uniform float uCleanse;\nuniform float uTime;\nuniform vec3 uCorruptColor;\nvarying float vCorrupt;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float cc = vCorrupt * (1.0 - uCleanse);
        vec3 cor = uCorruptColor * (0.75 + 0.35 * diffuseColor.g) + vec3(0.12, 0.0, 0.18) * (0.5 + 0.5 * sin(uTime * 1.3));
        diffuseColor.rgb = mix(diffuseColor.rgb, cor, cc);`
      )
  }
  m.customProgramCacheKey = () => 'terrain-v2'
  return m
}

function waterMaterial() {
  const m = new THREE.MeshToonMaterial({ color: '#4fb8c4', transparent: true, opacity: 0.88, gradientMap: RAMP })
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = windUniforms.uTime
    sh.vertexShader =
      'uniform float uTime;\nvarying vec3 vWPos;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wv = sin(position.x * 0.9 + uTime * 1.4) * cos(position.z * 0.8 + uTime * 1.1) + sin(position.y * 1.1 - uTime);
        transformed += normalize(position) * wv * 0.05;
        vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
      )
    sh.fragmentShader =
      'uniform float uTime;\nvarying vec3 vWPos;\n' +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float s = sin(vWPos.x * 1.7 + uTime * 1.6) * sin(vWPos.z * 1.5 - uTime * 1.3) * sin(vWPos.y * 1.6 + uTime * 0.9);
        diffuseColor.rgb += vec3(0.85, 1.0, 1.0) * step(0.72, s) * 0.5;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.36, 0.72, 0.86), 0.25);`
      )
  }
  m.customProgramCacheKey = () => 'water-v1'
  return m
}

export default function Planet() {
  const { geometry, colVerts, colIdx } = useMemo(() => buildPlanet(56), [])
  const tMat = useMemo(terrainMaterial, [])
  const wMat = useMemo(waterMaterial, [])
  const wGeo = useMemo(() => new THREE.IcosahedronGeometry(R + WATER_H, 34), [])
  return (
    <group>
      <RigidBody type="fixed" colliders={false} friction={1}>
        <TrimeshCollider args={[colVerts, colIdx]} friction={1} />
      </RigidBody>
      <mesh geometry={geometry} material={tMat} receiveShadow />
      <mesh geometry={wGeo} material={wMat} receiveShadow renderOrder={2} />
    </group>
  )
}
