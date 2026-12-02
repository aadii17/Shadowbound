// F3 debug overlay: fps, frame time, draw calls, triangles, GPU memory objects, JS heap.
// Also opens with ?perf in the URL.
import { useEffect, useState } from 'react'
import { perf } from '../game/render/perf'
import { tier } from '../game/render/quality.config'

export default function PerfOverlay({ quality }) {
  const [open, setOpen] = useState(() => typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('perf'))
  const [, tick] = useState(0)
  useEffect(() => {
    const onKey = (e) => {
      if (e.code === 'F3') {
        e.preventDefault()
        setOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => {
    if (!open) return
    const id = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(id)
  }, [open])
  if (!open) return null
  const T = tier(quality)
  const fpsCls = perf.fps >= T.fpsTarget * 0.95 ? 'ok' : perf.fps >= T.fpsTarget * 0.6 ? 'warn' : 'bad'
  return (
    <div className="perf-overlay">
      <div className={`perf-fps ${fpsCls}`}>
        {perf.fps.toFixed(0)} <small>fps</small>
      </div>
      <div>{perf.frameMs.toFixed(1)} ms</div>
      <div>draw calls {perf.calls.toLocaleString()}</div>
      <div>triangles {perf.triangles.toLocaleString()}</div>
      <div>
        geo {perf.geometries} · tex {perf.textures} · prog {perf.programs}
      </div>
      <div>heap {perf.heapMB == null ? 'n/a' : perf.heapMB + ' MB'}</div>
      <div>
        {T.label} · {perf.width}×{perf.height} @ {perf.dpr.toFixed(2)}x · target {T.fpsTarget}
      </div>
      <small className="perf-hint">F3 to close</small>
    </div>
  )
}
