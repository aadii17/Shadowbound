import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { G } from '../../game/world'
import { windUniforms } from '../materials'

const skyVert = `
varying vec3 vDir;
void main() {
  vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

// painted anime sky: flat teal gradient + hard-edged streaky clouds with ink-like rims
const skyFrag = `
uniform vec3 uUp;
uniform vec3 uSun;
uniform float uTime;
varying vec3 vDir;
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 5; i++) { s += a * noise(p); p *= 2.07; a *= 0.5; } return s; }
void main() {
  vec3 d = normalize(vDir);
  float h = dot(d, uUp);
  vec3 horizon = vec3(0.70, 0.93, 0.87);
  vec3 mid = vec3(0.45, 0.83, 0.80);
  vec3 top = vec3(0.30, 0.70, 0.74);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.25, h));
  col = mix(col, top, smoothstep(0.3, 0.9, h));
  col = mix(col, vec3(0.62, 0.82, 0.80), smoothstep(0.0, -0.4, h));
  // streaky clouds stretched along a wind direction
  vec3 w = normalize(cross(uUp, vec3(0.3, 0.1, 0.9)));
  vec3 p = d * 3.0;
  p += w * dot(d, w) * 2.0;
  vec3 q = vec3(dot(p, w) * 0.55 + uTime * 0.01, dot(p, uUp) * 2.6, dot(p, cross(w, uUp)) * 1.3);
  float n = fbm(q * 1.4);
  float n2 = fbm(q * 2.6 + 7.0);
  float band = smoothstep(-0.05, 0.6, h) * (1.0 - smoothstep(0.75, 1.0, h) * 0.5);
  float c1 = step(0.56, n) * band;
  float c2 = step(0.6, n2) * band * 0.7;
  float rim = (step(0.545, n) - step(0.56, n)) * band;
  col = mix(col, vec3(0.78, 0.96, 0.92), c1 * 0.75);
  col = mix(col, vec3(0.92, 1.0, 0.97), c2 * c1);
  col = mix(col, vec3(0.36, 0.68, 0.70), rim * 0.6);
  float s = max(dot(d, uSun), 0.0);
  col += vec3(1.0, 0.97, 0.85) * pow(s, 400.0) * 1.5 + vec3(1.0, 0.95, 0.8) * pow(s, 12.0) * 0.12;
  gl_FragColor = vec4(col, 1.0);
}`

export const skyState = { sun: new THREE.Vector3(0.4, 1, 0.3).normalize() }

function DistantWorlds() {
  const ref = useRef()
  useFrame((_, dt) => {
    if (!ref.current) return
    ref.current.children.forEach((c, i) => (c.rotation.y += dt * (0.04 + i * 0.015)))
  })
  const mk = (c, e) => new THREE.MeshBasicMaterial({ color: c, fog: false, transparent: true, opacity: 0.85 })
  const ember = useMemo(() => mk('#e88a5a'), [])
  const frost = useMemo(() => mk('#e6f6ff'), [])
  const voidM = useMemo(() => mk('#a08ad8'), [])
  const ringM = useMemo(() => new THREE.MeshBasicMaterial({ color: '#d8c8ff', fog: false, transparent: true, opacity: 0.5, side: THREE.DoubleSide }), [])
  return (
    <group ref={ref}>
      <mesh material={ember} position={[320, 150, -220]}>
        <icosahedronGeometry args={[30, 3]} />
      </mesh>
      <mesh material={frost} position={[-300, -110, -320]}>
        <icosahedronGeometry args={[24, 3]} />
      </mesh>
      <group position={[-150, 260, 360]}>
        <mesh material={voidM}>
          <icosahedronGeometry args={[20, 3]} />
        </mesh>
        <mesh material={ringM} rotation={[1.2, 0.3, 0]}>
          <ringGeometry args={[28, 33, 64]} />
        </mesh>
      </group>
    </group>
  )
}

export default function Sky() {
  const ref = useRef()
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVert,
        fragmentShader: skyFrag,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uUp: { value: new THREE.Vector3(0, 1, 0) },
          uSun: { value: new THREE.Vector3(0.4, 1, 0.3).normalize() },
          uTime: windUniforms.uTime,
        },
      }),
    []
  )
  useFrame(({ camera }) => {
    if (!ref.current) return
    ref.current.position.copy(camera.position)
    const e = G.cam.blend
    mat.uniforms.uUp.value.set(0, 1, 0).lerp(G.player.up, e).normalize()
    mat.uniforms.uSun.value.copy(skyState.sun)
  })
  return (
    <>
      <mesh ref={ref} material={mat} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[1000, 48, 24]} />
      </mesh>
      <DistantWorlds />
    </>
  )
}
