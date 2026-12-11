import Lighting from './world/Lighting'
import Sky from './world/Sky'
import Planet from './world/Planet'
import Vegetation from './world/Vegetation'
import City from './world/City'
import { Glade, GladeChest, SunkenGate, BrambleCave, Falls, Landmarks } from './world/Sites'
import { EmberCircle, SunTerrace } from './world/Puzzles'
import { Arena } from './world/Arena'
import ArenaGate from './world/ArenaGate'
import Player from './actors/Player'
import Enemies from './actors/Enemies'
import Effects from './fx/Effects'
import { useGame } from '../game/store'

export default function World() {
  // while a boss arena is loaded the globe stays mounted (state is kept) but hidden
  const inArena = useGame((s) => !!s.arena)
  return (
    <>
      <group visible={!inArena}>
        <Lighting />
        <Sky />
        <Planet />
        <Vegetation />
        <City />
        <Glade />
        <GladeChest />
        <SunkenGate />
        <BrambleCave />
        <EmberCircle />
        <SunTerrace />
        <Falls />
        <Landmarks />
        <Arena />
        <ArenaGate arenaId="shrine" />
        <ArenaGate arenaId="garden" />
        <ArenaGate arenaId="spiritwood" />
        <ArenaGate arenaId="citadel" />
        <Enemies />
      </group>
      <Player />
      <Effects />
    </>
  )
}