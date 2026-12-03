// Arena definitions (brief §8). Arenas live in their own flat space far above
// the globe (space.ts switches "up" to +Y), are mounted on demand and
// unmounted (colliders + GPU resources disposed) when the player leaves.
import * as THREE from 'three'

export interface ArenaDef {
  id: string
  name: string
  boss: string
  /** world-space origin of the arena floor */
  origin: THREE.Vector3
  /** playable radius (soft boundary just outside) */
  radius: number
  /** flight space above the floor */
  ceiling: number
  playerSpawn: [number, number, number]
  bossSpawn: [number, number, number]
  mood: { fog: string; fogNear: number; fogFar: number; background: string }
}

export const ARENAS: Record<string, ArenaDef> = {
  shrine: {
    id: 'shrine',
    name: 'Forgotten Shrine',
    boss: 'ren',
    origin: new THREE.Vector3(0, 3000, 0),
    radius: 34,
    ceiling: 45,
    playerSpawn: [0, 1.2, 24],
    bossSpawn: [0, 0, 6],
    mood: { fog: '#151630', fogNear: 18, fogFar: 95, background: '#0a0a18' },
  },
}

export const toArena = (def: ArenaDef, x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(def.origin.x + x, def.origin.y + y, def.origin.z + z)
