// Space provider: the single place that answers "which way is up?" and
// "where is the ground?". The globe world uses radial gravity; arenas
// (Phase 06) will switch to a flat frame without touching callers.
import * as THREE from 'three'
import { R } from './math'
import { heightAt } from './terrain'

export type SpaceMode = 'world' | 'arena'

const state = {
  mode: 'world' as SpaceMode,
  /** arena frame: flat ground at `arenaGroundY`, up = +Y */
  arenaGroundY: 0,
}

const _d = new THREE.Vector3()

export const space = {
  get mode(): SpaceMode {
    return state.mode
  },
  setWorld() {
    state.mode = 'world'
  },
  setArena(groundY: number) {
    state.mode = 'arena'
    state.arenaGroundY = groundY
  },
}

/** unit "up" at a world position */
export function getUp(pos: THREE.Vector3, out = new THREE.Vector3()): THREE.Vector3 {
  if (state.mode === 'arena') return out.set(0, 1, 0)
  return out.copy(pos).normalize()
}

/** height of `pos` above the ground directly beneath it (metres) */
export function altitude(pos: THREE.Vector3): number {
  if (state.mode === 'arena') return pos.y - state.arenaGroundY
  _d.copy(pos).normalize()
  return pos.length() - (R + heightAt(_d))
}
