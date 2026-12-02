// Lock-on reticle + off-screen arrow. Positioned every frame by CameraRig
// (direct DOM writes, no React re-renders).
import { useEffect, useRef } from 'react'
import { lockHud } from '../game/camera/CameraRig'

export default function LockIndicator() {
  const root = useRef<HTMLDivElement>(null)
  const reticle = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLDivElement>(null)
  useEffect(() => {
    lockHud.root = root.current
    lockHud.reticle = reticle.current
    lockHud.arrow = arrow.current
    return () => {
      lockHud.root = lockHud.reticle = lockHud.arrow = null
    }
  }, [])
  return (
    <div ref={root} className="lock-ind" style={{ opacity: 0 }}>
      <div ref={reticle} className="lock-reticle">
        {/* spin lives on an inner node: CSS rotate applies before transform and would swing the position */}
        <div className="lock-spin">
          <span />
          <span />
          <span />
          <span />
        </div>
      </div>
      <div ref={arrow} className="lock-arrow" />
    </div>
  )
}
