// Mounted only while an arena is active (store.arena). Unmounting disposes the
// arena's colliders, meshes and materials; the boss GLB copy is dropped too.
import { Suspense, useEffect } from 'react'
import { useGLTF } from '@react-three/drei'
import { useGame } from '../../game/store'
import { ARENAS } from '../../game/arena/arena.config'
import { arenaReady } from '../../game/arena/ArenaManager'
import ForgottenShrine from './ForgottenShrine'
import WisteriaGarden from './WisteriaGarden'
import Spiritwood from './Spiritwood'
import UmbralCitadel from './UmbralCitadel'
import BossRen, { BOSS_VISUALS } from './BossRen'

const SCENES = { shrine: ForgottenShrine, garden: WisteriaGarden, spiritwood: Spiritwood, citadel: UmbralCitadel }

export default function ArenaRoot() {
  const id = useGame((s) => s.arena)
  const def = id ? ARENAS[id] : null
  useEffect(() => {
    if (!def) return
    const url = BOSS_VISUALS[def.boss]?.url
    return () => {
      // free the boss's GLB copy when leaving
      if (url) useGLTF.clear(url)
    }
  }, [def])
  if (!def) return null
  const Scene = SCENES[def.layout]
  return (
    <Suspense fallback={null}>
      <Scene def={def} onReady={arenaReady} />
      <BossRen boss={def.boss} />
    </Suspense>
  )
}