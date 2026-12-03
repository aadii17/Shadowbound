import { useEffect } from 'react'
import Game from './components/Game'
import HUD, { Dialog } from './ui/HUD'
import { MainMenu, Intro, PauseMenu, DeathScreen, VictoryScreen } from './ui/Menus'
import { useGame } from './game/store'
import { attachInput, input } from './game/input'
import { sfx } from './game/audio'
import PerfOverlay from './ui/PerfOverlay'
import LoadoutScreen from './ui/LoadoutScreen'
import CharacterCreator from './ui/CharacterCreator'

export default function App() {
  const screen = useGame((s) => s.screen)
  const paused = useGame((s) => s.paused)
  const quality = useGame((s) => s.settings.quality)
  const creator = useGame((s) => s.creator)

  useEffect(() => {
    attachInput(document.body)
    const onKey = (e) => {
      const st = useGame.getState()
      if (st.dialog && ['KeyE', 'Enter', 'Escape', 'Space'].includes(e.code)) {
        e.preventDefault()
        // don't let the same E press re-trigger an interaction
        setTimeout(() => {
          useGame.getState().closeDialog()
          input.clear()
        }, 0)
        return
      }
      if ((e.code === 'Escape' || e.code === 'KeyP') && st.screen === 'play' && !st.loadoutScreen && !st.creator) {
        st.setPaused(!st.paused)
        sfx(st.paused ? 'uiBack' : 'ui', 0.5)
        input.clear()
      }
      // M opens the map (Tab is weapon swap since Phase 04)
      if (e.code === 'KeyM' && st.screen === 'play') {
        e.preventDefault()
        if (!st.paused) st.setPaused(true)
        useGame.setState({ pauseTab: 'map' })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div className="app">
      <Game />
      <PerfOverlay quality={quality} />
      {screen === 'play' && <LoadoutScreen />}
      {creator && <CharacterCreator />}
      {(screen === 'play' || screen === 'dead' || screen === 'victory') && <HUD />}
      {screen === 'play' && <Dialog />}
      {screen === 'menu' && <MainMenu />}
      {screen === 'intro' && <Intro />}
      {screen === 'play' && paused && <PauseMenu />}
      {screen === 'dead' && <DeathScreen />}
      {screen === 'victory' && <VictoryScreen />}
    </div>
  )
}
