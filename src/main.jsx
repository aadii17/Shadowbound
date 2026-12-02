import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './styles.css'

// ?lookdev opens the Phase 05 look-dev scene instead of the game (separate chunk)
const LookDev = lazy(() => import('./lookdev/LookDev'))
const lookdev = new URLSearchParams(window.location.search).has('lookdev')

ReactDOM.createRoot(document.getElementById('root')).render(
  lookdev ? (
    <Suspense fallback={null}>
      <LookDev />
    </Suspense>
  ) : (
    <App />
  )
)