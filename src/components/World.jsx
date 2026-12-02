import Lighting from './world/Lighting'
import Sky from './world/Sky'
import Planet from './world/Planet'
import Vegetation from './world/Vegetation'
import City from './world/City'
import { Glade, GladeChest, SunkenGate, BrambleCave, Falls, Landmarks } from './world/Sites'
import { EmberCircle, SunTerrace } from './world/Puzzles'
import { Arena } from './world/Arena'
import Player from './actors/Player'
import Enemies from './actors/Enemies'
import Effects from './fx/Effects'

export default function World() {
  return (
    <>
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
      <Player />
      <Enemies />
      <Effects />
    </>
  )
}
