// Mounted only while an arena is active (store.arena). Unmounting disposes the
// arena's colliders, meshes and materials; the boss GLB copy is dropped too.
import { Suspense, useEffect } from 'react'
import { useGLTF } from '@react-three/drei'
import { useGame } from '../../game/store'
import { ARENAS } from '../../game/arena/arena.config'
import { arenaReady } from '../../game/arena/ArenaManager'
import ForgottenShrine from './ForgottenShrine'
import BossRen, { BOSS_MODEL_URL } from './BossRen'

export default function ArenaRoot() {
  const id = useGame((s) => s.arena)
  const def = id ? ARENAS[id] : null
  useEffect(() => {
    if (!id) return
    return () => {
      // free the boss's GLB copy when leaving
      useGLTF.clear(BOSS_MODEL_URL)
    }
  }, [id])
  if (!def) return null
  return (
    <Suspense fallback={null}>
      <ForgottenShrine def={def} onReady={arenaReady} />
      <BossRen />
    </Suspense>
  )
}
