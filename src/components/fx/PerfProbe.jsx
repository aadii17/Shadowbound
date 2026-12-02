// Collects renderer stats each frame for the F3 overlay. info.autoReset is
// turned off so draw calls from every composer pass add up; we read last
// frame's totals and reset at the start of the next frame.
import { useEffect, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { perf } from '../../game/render/perf'

export default function PerfProbe() {
  const gl = useThree((s) => s.gl)
  const acc = useRef({ t: 0, n: 0 })
  useEffect(() => {
    gl.info.autoReset = false
    return () => {
      gl.info.autoReset = true
    }
  }, [gl])
  useFrame((state, delta) => {
    const info = gl.info
    perf.calls = info.render.calls
    perf.triangles = info.render.triangles
    perf.geometries = info.memory.geometries
    perf.textures = info.memory.textures
    perf.programs = info.programs ? info.programs.length : 0
    info.reset()
    const a = acc.current
    a.t += delta
    a.n++
    if (a.t >= 0.5) {
      perf.fps = a.n / a.t
      perf.frameMs = (a.t / a.n) * 1000
      a.t = 0
      a.n = 0
      const mem = performance.memory
      perf.heapMB = mem ? Math.round(mem.usedJSHeapSize / 1048576) : null
      perf.dpr = state.viewport.dpr
      perf.width = state.size.width
      perf.height = state.size.height
    }
  }, -100)
  return null
}
