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
  /** layout table key (arena/*.layout.ts) */
  layout: 'shrine' | 'garden' | 'spiritwood' | 'citadel'
  /** ability unlocked on victory (abilities.config.ts) */
  reward: string
  /** world entrance: placed on a ring around this site */
  gate: { site: string; color: string; ring: number[] }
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
    layout: 'shrine',
    reward: 'shadow_step',
    gate: { site: 'glade', color: '#7a5cff', ring: [12.5, 14, 16, 18.5] },
  },
  garden: {
    id: 'garden',
    name: 'Wisteria Garden',
    boss: 'kurohana',
    origin: new THREE.Vector3(0, 4000, 0),
    radius: 32,
    ceiling: 45,
    playerSpawn: [0, 1.2, 23],
    bossSpawn: [0, 0, 6],
    // moonlit lilac, falling petals, soft bloom (brief §8)
    mood: { fog: '#211b3a', fogNear: 20, fogFar: 100, background: '#0f0c20' },
    layout: 'garden',
    reward: 'wisteria_bind',
    gate: { site: 'falls', color: '#b89cff', ring: [10, 12, 14, 16.5] },
  },
  spiritwood: {
    id: 'spiritwood',
    name: 'Spiritwood',
    boss: 'kiriko',
    origin: new THREE.Vector3(0, 5000, 0),
    radius: 33,
    ceiling: 45,
    playerSpawn: [0, 1.2, 25],
    bossSpawn: [0, 0, 4],
    // heavy fog, foxfire glows, lantern pools of light (brief §8)
    mood: { fog: '#141a2a', fogNear: 9, fogFar: 62, background: '#0a0d18' },
    layout: 'spiritwood',
    reward: 'foxfire_dash',
    gate: { site: 'mirrors', color: '#ff6b4a', ring: [13, 15, 17] },
  },
  citadel: {
    id: 'citadel',
    name: 'Umbral Citadel',
    boss: 'kazuki',
    origin: new THREE.Vector3(0, 6000, 0),
    radius: 33,
    ceiling: 45,
    playerSpawn: [0, 1.2, 22],
    bossSpawn: [0, 0, 5],
    // low red-violet key, deep blacks, embers (brief §8)
    mood: { fog: '#1a0f18', fogNear: 14, fogFar: 80, background: '#08050a' },
    layout: 'citadel',
    reward: 'umbral_arms',
    gate: { site: 'gate', color: '#d6455a', ring: [15, 17, 19.5] },
  },
}
export const toArena = (def: ArenaDef, x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(def.origin.x + x, def.origin.y + y, def.origin.z + z)
