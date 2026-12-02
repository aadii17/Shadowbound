// Event queue for pooled VFX (hit spark flipbooks, shockwave rings) and the
// anchors the slash trail samples. Gameplay code calls vfx.spark / vfx.shockwave;
// components under components/fx consume the queues every frame.
import * as THREE from 'three'

export interface SparkEvent {
  pos: THREE.Vector3
  scale: number
  color: THREE.Color
}
export interface ShockEvent {
  pos: THREE.Vector3
  up: THREE.Vector3
  radius: number
  color: THREE.Color
  duration: number
}

const MAX_QUEUE = 32

export const vfx = {
  sparks: [] as SparkEvent[],
  shocks: [] as ShockEvent[],
  /** blade base / tip markers for the slash trail (set by the player model) */
  blade: { base: null as THREE.Object3D | null, tip: null as THREE.Object3D | null },
  /** global particle multiplier from the quality tier */
  particleScale: 1,
  spark(pos: THREE.Vector3, scale = 1, color: THREE.ColorRepresentation = '#fff2b3') {
    if (this.sparks.length >= MAX_QUEUE) this.sparks.shift()
    this.sparks.push({ pos: pos.clone(), scale, color: new THREE.Color(color) })
  },
  shockwave(pos: THREE.Vector3, up: THREE.Vector3, radius = 4, color: THREE.ColorRepresentation = '#b9a8ff', duration = 0.45) {
    if (this.shocks.length >= MAX_QUEUE) this.shocks.shift()
    this.shocks.push({ pos: pos.clone(), up: up.clone().normalize(), radius, color: new THREE.Color(color), duration })
  },
}
