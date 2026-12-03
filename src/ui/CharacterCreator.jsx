// Character creator (brief §6). Layout after REF-06 (layout only): categories
// left, live rotatable 3D preview centre, option grid right, background /
// lighting switcher, idle + attack preview. Shadowbound ink-and-violet style.
// Appearance is cosmetic only and saved as JSON.
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { useGame } from '../game/store'
import { G } from '../game/world'
import { input } from '../game/input'
import { sfx } from '../game/audio'
import { setupRen } from '../components/actors/renRig'
import { makeProps } from '../components/actors/Player'
import { applyAppearance } from '../components/actors/appearanceRig'
import { makePoseState, poseTargets, applyPose } from '../components/actors/renPose'
import { SlashTrail } from '../components/fx/CombatVfx'
import { DEFAULT_APPEARANCE, OPTIONS, SWATCHES, PRESETS, sanitizeAppearance, applyPreset, randomAppearance } from '../game/appearance/appearance'

const CREATOR_MODEL = '/models/ren.glb?creator=1'
const CATS = [
  ['presets', 'Presets'],
  ['body', 'Body'],
  ['face', 'Face'],
  ['hair', 'Hair'],
  ['eyes', 'Eyes'],
  ['outfit', 'Outfit'],
  ['accessories', 'Accessories'],
  ['aura', 'Aura'],
]
const CLOSE_CATS = new Set(['face', 'hair', 'eyes'])
const BACKDROPS = {
  shrine: { label: 'Moonlit shrine', bg: ['#0a0918', '#2a1f4e'], key: '#c9ccff', keyI: 2.4, fill: ['#5a4fb8', '#120e22'], fillI: 0.8, rim: '#8f7bff' },
  dusk: { label: 'Dusk street', bg: ['#2a1a2a', '#e88a5a'], key: '#ffd2a8', keyI: 2.6, fill: ['#8a6aa8', '#2a1a22'], fillI: 0.9, rim: '#ffb36b' },
  studio: { label: 'Studio', bg: ['#2b2d36', '#6b6e7a'], key: '#ffffff', keyI: 2.2, fill: ['#b8bcc6', '#3a3c44'], fillI: 1.0, rim: '#ffffff' },
}
const HAIR_LABEL = { tousled: 'Tousled', swept: 'Swept back', spiky: 'Spiky', long: 'Long + topknot', bob: 'Bob', tied: 'Tied bun' }

// ---------------------------------------------------------------- 2-D thumbnails
function drawThumb(g, kind, v, a, w, h) {
  g.clearRect(0, 0, w, h)
  g.fillStyle = '#14112a'
  g.fillRect(0, 0, w, h)
  const cx = w / 2
  const cy = h * 0.56
  const skin = a.face.skin
  const head = (r = h * 0.22) => {
    g.fillStyle = skin
    g.beginPath()
    g.ellipse(cx, cy, r * 0.85, r, 0, 0, Math.PI * 2)
    g.fill()
  }
  const spikes = (pts, col) => {
    g.fillStyle = col
    g.beginPath()
    pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * w, cy + y * h) : g.moveTo(cx + x * w, cy + y * h)))
    g.closePath()
    g.fill()
  }
  if (kind === 'hairStyle') {
    head()
    const c = a.hair.base
    const shapes = {
      tousled: [[-0.24, 0.05], [-0.26, -0.18], [-0.18, -0.3], [-0.06, -0.36], [0.08, -0.34], [0.2, -0.28], [0.27, -0.14], [0.24, 0.06], [0.16, -0.1], [0.08, -0.04], [0, -0.12], [-0.08, -0.03], [-0.16, -0.1]],
      swept: [[-0.22, 0.02], [-0.24, -0.2], [-0.1, -0.34], [0.14, -0.36], [0.3, -0.26], [0.36, -0.1], [0.24, 0.0], [0.2, -0.16], [-0.12, -0.16]],
      spiky: [[-0.24, 0.0], [-0.34, -0.2], [-0.2, -0.24], [-0.22, -0.42], [-0.06, -0.3], [0.0, -0.46], [0.08, -0.3], [0.22, -0.42], [0.2, -0.24], [0.34, -0.2], [0.24, 0.0], [0.1, -0.12], [-0.1, -0.12]],
      long: [[-0.26, 0.4], [-0.27, -0.2], [-0.12, -0.34], [0.12, -0.34], [0.27, -0.2], [0.26, 0.4], [0.18, 0.4], [0.18, -0.06], [0.04, -0.14], [-0.04, -0.14], [-0.18, -0.06], [-0.18, 0.4]],
      tied: [[-0.24, 0.06], [-0.26, -0.18], [-0.14, -0.32], [0.1, -0.34], [0.26, -0.18], [0.24, 0.06], [0.14, -0.08], [0, -0.12], [-0.14, -0.08]],
      bob: [[-0.26, 0.16], [-0.27, -0.2], [-0.12, -0.34], [0.12, -0.34], [0.27, -0.2], [0.26, 0.16], [0.18, 0.16], [0.2, -0.08], [-0.2, -0.08], [-0.18, 0.16]],
    }
    spikes(shapes[v], c)
    if (v === 'long' || v === 'tied') {
      g.fillStyle = c
      g.beginPath()
      g.arc(cx, cy - h * 0.4, h * 0.07, 0, Math.PI * 2)
      g.fill()
    }
    g.strokeStyle = a.hair.highlight
    g.lineWidth = 2
    g.beginPath()
    g.arc(cx, cy - h * 0.1, h * 0.17, Math.PI * 1.15, Math.PI * 1.55)
    g.stroke()
  } else if (kind === 'eyeShape' || kind === 'highlight') {
    const shape = kind === 'eyeShape' ? v : a.eyes.shape
    const open = shape === 'round' ? 0.34 : shape === 'narrow' ? 0.18 : 0.26
    g.fillStyle = '#f3eff6'
    g.beginPath()
    g.ellipse(cx, cy - h * 0.06, w * 0.34, h * open, shape === 'sharp' ? -0.12 : 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = a.eyes.iris
    g.beginPath()
    g.ellipse(cx, cy - h * 0.06, w * 0.14, h * Math.min(0.24, open * 0.95), 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#120e22'
    g.beginPath()
    g.ellipse(cx, cy - h * 0.06, w * 0.06, h * 0.1, 0, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#fff'
    const hl = kind === 'highlight' ? v : a.eyes.highlight
    if (hl === 'star') {
      g.font = `${h * 0.22}px sans-serif`
      g.fillText('✦', cx - w * 0.12, cy - h * 0.08)
    } else {
      g.beginPath()
      g.arc(cx - w * 0.05, cy - h * 0.13, h * 0.05, 0, Math.PI * 2)
      g.fill()
      if (hl === 'double') {
        g.beginPath()
        g.arc(cx + w * 0.05, cy + h * 0.0, h * 0.025, 0, Math.PI * 2)
        g.fill()
      }
    }
    g.strokeStyle = '#16111f'
    g.lineWidth = 4
    g.beginPath()
    g.ellipse(cx, cy - h * 0.06, w * 0.34, h * open, shape === 'sharp' ? -0.12 : 0, Math.PI * 1.05, Math.PI * 1.95)
    g.stroke()
  } else if (kind === 'brows' || kind === 'mark') {
    head(h * 0.3)
    g.strokeStyle = '#1b1630'
    g.lineWidth = kind === 'brows' && v === 'soft' ? 2 : 3
    const b = kind === 'brows' ? v : a.face.brows
    for (const s of [-1, 1]) {
      g.beginPath()
      const iy = b === 'angled' ? cy - h * 0.08 : cy - h * 0.12
      g.moveTo(cx + s * w * 0.05, iy)
      g.quadraticCurveTo(cx + s * w * 0.14, b === 'soft' ? cy - h * 0.2 : cy - h * 0.15, cx + s * w * 0.24, cy - h * 0.12)
      g.stroke()
    }
    const m = kind === 'mark' ? v : a.face.mark
    if (m === 'mole') {
      g.fillStyle = '#2b1f2c'
      g.beginPath()
      g.arc(cx + w * 0.16, cy + h * 0.06, 2, 0, Math.PI * 2)
      g.fill()
    } else if (m === 'markings') {
      g.strokeStyle = '#b0384a'
      g.lineWidth = 2
      for (const s of [-1, 1]) for (let k = 0; k < 2; k++) (g.beginPath(), g.moveTo(cx + s * w * 0.12, cy + h * (0.06 + k * 0.05)), g.lineTo(cx + s * w * 0.24, cy + h * (0.05 + k * 0.05)), g.stroke())
    } else if (m === 'scar') {
      g.strokeStyle = '#8c4650'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(cx - w * 0.12, cy - h * 0.02)
      g.lineTo(cx + w * 0.12, cy + h * 0.08)
      g.stroke()
    }
  } else if (kind === 'outfit' || kind === 'build') {
    const bw = kind === 'build' ? (v === 'slim' ? 0.8 : v === 'broad' ? 1.22 : 1) : 1
    g.fillStyle = skin
    g.beginPath()
    g.arc(cx, h * 0.2, h * 0.09, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = a.outfit.coat
    g.beginPath()
    g.moveTo(cx - w * 0.15 * bw, h * 0.32)
    g.lineTo(cx + w * 0.15 * bw, h * 0.32)
    g.lineTo(cx + w * 0.22 * bw, h * 0.9)
    g.lineTo(cx - w * 0.22 * bw, h * 0.9)
    g.closePath()
    g.fill()
    g.fillStyle = a.outfit.trim
    g.fillRect(cx - 1.5, h * 0.32, 3, h * 0.58)
    const st = kind === 'outfit' ? v : a.outfit.style
    if (st === 'haori') {
      g.fillStyle = a.outfit.trim
      g.fillRect(cx - w * 0.3, h * 0.86, w * 0.6, h * 0.04)
      g.fillStyle = a.outfit.coat
      g.fillRect(cx - w * 0.34, h * 0.34, w * 0.12, h * 0.22)
      g.fillRect(cx + w * 0.22, h * 0.34, w * 0.12, h * 0.22)
    } else if (st === 'armored') {
      g.fillStyle = '#8e95a8'
      g.beginPath()
      g.ellipse(cx - w * 0.17, h * 0.34, w * 0.1, h * 0.06, 0, 0, Math.PI * 2)
      g.ellipse(cx + w * 0.17, h * 0.34, w * 0.1, h * 0.06, 0, 0, Math.PI * 2)
      g.fill()
    }
  } else if (kind === 'auraFx') {
    g.fillStyle = a.aura.color
    for (let i = 0; i < (v === 'none' ? 0 : 9); i++) {
      g.globalAlpha = 0.4 + (i % 3) * 0.2
      g.beginPath()
      g.arc(w * (0.2 + ((i * 37) % 60) / 100), h * (0.25 + ((i * 53) % 60) / 100), v === 'embers' ? 2.5 : 4, 0, Math.PI * 2)
      g.fill()
    }
    g.globalAlpha = 1
  } else if (kind === 'back') {
    g.strokeStyle = '#c9ccd6'
    g.lineWidth = 2
    if (v === 'scabbard') {
      g.fillStyle = '#17151d'
      g.save()
      g.translate(cx, cy)
      g.rotate(0.6)
      g.fillRect(-4, -h * 0.35, 8, h * 0.7)
      g.restore()
    } else if (v === 'gourd') {
      g.fillStyle = '#c3ad8f'
      g.beginPath()
      g.arc(cx, cy + h * 0.1, h * 0.16, 0, Math.PI * 2)
      g.arc(cx, cy - h * 0.14, h * 0.1, 0, Math.PI * 2)
      g.fill()
    } else {
      g.fillStyle = 'rgba(255,255,255,0.3)'
      g.font = `${h * 0.18}px sans-serif`
      g.textAlign = 'center'
      g.fillText('none', cx, cy)
    }
  }
}

function Thumb({ kind, value, app, label, on, onClick }) {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current
    if (c) drawThumb(c.getContext('2d'), kind, value, app, c.width, c.height)
  }, [kind, value, app])
  return (
    <button className={`cc-thumb ${on ? 'on' : ''}`} onClick={onClick} title={label}>
      <canvas ref={ref} width={88} height={88} />
      <span>{label}</span>
    </button>
  )
}

function Swatches({ label, value, list, onPick }) {
  return (
    <div className="cc-swatches">
      <div className="cc-sw-label">{label}</div>
      <div className="cc-sw-row">
        {list.map((c) => (
          <button key={c} className={`cc-sw ${c.toLowerCase() === value.toLowerCase() ? 'on' : ''}`} style={{ background: c }} onClick={() => onPick(c)} />
        ))}
        <input type="color" value={value} onChange={(e) => onPick(e.target.value)} title="Custom colour" />
      </div>
    </div>
  )
}

function Toggle({ label, on, onClick }) {
  return (
    <button className={`cc-toggle ${on ? 'on' : ''}`} onClick={onClick}>
      <i />
      {label}
    </button>
  )
}

// ---------------------------------------------------------------- 3-D preview
function PreviewRig({ app, attackAt }) {
  const gltf = useGLTF(CREATOR_MODEL)
  const props = useMemo(() => makeProps(false), [])
  const rig = useMemo(() => setupRen(gltf.scene, { sword: props.sword, artifact: props.artifact, palette: 'protagonist' }), [gltf, props])
  const pose = useRef(makePoseState())
  const swing = useRef(false)
  const timer = useRef(null)
  // debounce: hair rebuilds raycast the head, so wait for the user to settle
  useEffect(() => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => applyAppearance(rig, app), 60)
    return () => clearTimeout(timer.current)
  }, [rig, app])
  useEffect(() => {
    if (import.meta.env.DEV) window.__creatorRig = rig
  }, [rig])
  useFrame((state, delta) => {
    const dt = Math.min(delta, 1 / 20)
    const t = state.clock.elapsedTime
    // the button flags -1; start the preview on this canvas's clock
    if (attackAt.current === -1) attackAt.current = t
    const since = t - attackAt.current
    let name = 'stance'
    let k = 0
    if (since >= 0 && since < 1.3) {
      // attack preview: two slashes
      name = since < 0.65 ? 'slashR' : 'slashL'
      k = Math.min(1, Math.max(0, ((since % 0.65) - 0.15) / 0.25))
    }
    swing.current = since >= 0 && since < 1.3 && k > 0 && k < 1
    applyPose(rig, pose.current, poseTargets(name, k, t), dt, name !== 'stance')
    rig.scene.position.y = -pose.current.drop
    props.blade.emissiveIntensity = swing.current ? 2 : 0
    props.artifactMat.color.set(app.aura.color)
    props.artifactMat.emissive.set(app.aura.color)
    rig.face?.setFrame(name === 'stance' ? 'open' : 'focus')
  })
  return (
    <>
      <primitive object={rig.scene} />
      <SlashTrail active={() => swing.current} base={props.bladeBase} tip={props.bladeTip} color={app.aura.color} />
    </>
  )
}

function Backdrop({ id }) {
  const b = BACKDROPS[id]
  const scene = useThree((s) => s.scene)
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 256
    const g = c.getContext('2d')
    const gr = g.createLinearGradient(0, 0, 0, 256)
    gr.addColorStop(0, b.bg[0])
    gr.addColorStop(1, b.bg[1])
    g.fillStyle = gr
    g.fillRect(0, 0, 4, 256)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [b])
  useEffect(() => {
    scene.background = tex
  }, [scene, tex])
  return (
    <>
      <hemisphereLight args={[b.fill[0], b.fill[1], b.fillI]} />
      <directionalLight position={[2.5, 4, 3]} color={b.key} intensity={b.keyI} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-3, 2.5, -3]} color={b.rim} intensity={1.2} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[2.2, 48]} />
        <meshToonMaterial color={id === 'studio' ? '#4a4c56' : '#1d1a30'} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.005, 0]}>
        <ringGeometry args={[0.7, 0.74, 64]} />
        <meshBasicMaterial color={new THREE.Color(b.rim).multiplyScalar(1.5)} toneMapped={false} />
      </mesh>
    </>
  )
}

function CameraFrame({ close }) {
  const controls = useRef(null)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    const target = close ? [0, 1.6, 0] : [0, 1.0, 0]
    const pos = close ? [0.35, 1.66, 1.05] : [0.9, 1.25, 3.4]
    camera.position.set(...pos)
    controls.current?.target.set(...target)
    controls.current?.update()
  }, [close, camera])
  return <OrbitControls ref={controls} enablePan={false} minDistance={0.6} maxDistance={5} minPolarAngle={0.6} maxPolarAngle={1.75} enableDamping />
}

// ---------------------------------------------------------------- creator
export default function CharacterCreator() {
  const open = useGame((s) => s.creator)
  const saved = useGame((s) => s.appearance)
  const [app, setApp] = useState(() => sanitizeAppearance(saved || DEFAULT_APPEARANCE))
  const [cat, setCat] = useState('presets')
  const [bg, setBg] = useState('shrine')
  const attackAt = useRef(-99)
  const fileRef = useRef(null)
  const mode = open?.mode || 'new'

  useEffect(() => {
    // the game behind the creator is frozen while it is open
    G.frozenT = 999
    input.clear()
    return () => {
      if (!useGame.getState().arena) G.frozenT = 0
    }
  }, [])
  useEffect(() => {
    if (import.meta.env.DEV) window.__creator = { app, setApp, finish: () => finish() }
  })

  const set = (path, value) => {
    setApp((a) => {
      const n = structuredClone(a)
      const [k1, k2] = path.split('.')
      if (k2) n[k1][k2] = value
      else n[k1] = value
      return sanitizeAppearance(n)
    })
    sfx('ui', 0.3, 1.4)
  }
  const finish = () => {
    useGame.getState().setAppearance(app)
    sfx('unlock', 0.6)
    if (mode === 'new') useGame.setState({ creator: null, screen: 'intro' })
    else useGame.setState({ creator: null })
  }
  const cancel = () => {
    if (mode === 'new') useGame.setState({ creator: null, screen: 'intro' })
    else useGame.setState({ creator: null })
  }
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(app, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `shadowbound-appearance-${app.name.replace(/\W+/g, '_')}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importJson = (file) => {
    file.text().then((t) => {
      try {
        setApp(sanitizeAppearance(JSON.parse(t)))
      } catch {
        useGame.getState().toast('Could not read that file', 'Expected an appearance JSON.', 'locked')
      }
    })
  }

  const grid = () => {
    switch (cat) {
      case 'presets':
        return (
          <>
            <div className="cc-grid">
              {Object.entries(PRESETS).map(([k, p]) => (
                <button key={k} className="cc-preset" onClick={() => setApp((a) => applyPreset({ ...a }, k))}>
                  {p.label}
                </button>
              ))}
            </div>
            <button className="cc-preset wide" onClick={() => setApp(randomAppearance(app.name))}>
              Randomise
            </button>
            <button className="cc-preset wide ghost" onClick={() => setApp(sanitizeAppearance({ ...DEFAULT_APPEARANCE, name: app.name }))}>
              Reset to default
            </button>
          </>
        )
      case 'body':
        return (
          <>
            <div className="cc-grid">
              {OPTIONS.build.map((v) => (
                <Thumb key={v} kind="build" value={v} app={app} label={v} on={app.body.build === v} onClick={() => set('body.build', v)} />
              ))}
            </div>
            <label className="cc-slider">
              Height <input type="range" min={0.94} max={1.06} step={0.01} value={app.body.height} onChange={(e) => set('body.height', parseFloat(e.target.value))} />
              <b>{Math.round(178 * app.body.height)} cm</b>
            </label>
          </>
        )
      case 'face':
        return (
          <>
            <Swatches label="Skin tone" value={app.face.skin} list={SWATCHES.skin} onPick={(c) => set('face.skin', c)} />
            <div className="cc-sub">Brows</div>
            <div className="cc-grid">
              {OPTIONS.brows.map((v) => (
                <Thumb key={v} kind="brows" value={v} app={app} label={v} on={app.face.brows === v} onClick={() => set('face.brows', v)} />
              ))}
            </div>
            <div className="cc-sub">Marks</div>
            <div className="cc-grid">
              {OPTIONS.mark.map((v) => (
                <Thumb key={v} kind="mark" value={v} app={app} label={v} on={app.face.mark === v} onClick={() => set('face.mark', v)} />
              ))}
            </div>
          </>
        )
      case 'hair':
        return (
          <>
            <div className="cc-grid">
              {OPTIONS.hairStyle.map((v) => (
                <Thumb key={v} kind="hairStyle" value={v} app={app} label={HAIR_LABEL[v]} on={app.hair.style === v} onClick={() => set('hair.style', v)} />
              ))}
            </div>
            <Swatches label="Base colour" value={app.hair.base} list={SWATCHES.hair} onPick={(c) => set('hair.base', c)} />
            <Swatches label="Highlight colour" value={app.hair.highlight} list={SWATCHES.accent} onPick={(c) => set('hair.highlight', c)} />
          </>
        )
      case 'eyes':
        return (
          <>
            <div className="cc-grid">
              {OPTIONS.eyeShape.map((v) => (
                <Thumb key={v} kind="eyeShape" value={v} app={app} label={v} on={app.eyes.shape === v} onClick={() => set('eyes.shape', v)} />
              ))}
            </div>
            <Swatches label="Iris colour" value={app.eyes.iris} list={SWATCHES.iris} onPick={(c) => set('eyes.iris', c)} />
            <div className="cc-sub">Highlight</div>
            <div className="cc-grid">
              {OPTIONS.highlight.map((v) => (
                <Thumb key={v} kind="highlight" value={v} app={app} label={v} on={app.eyes.highlight === v} onClick={() => set('eyes.highlight', v)} />
              ))}
            </div>
            <Toggle label="Supernatural glow" on={app.eyes.glow} onClick={() => set('eyes.glow', !app.eyes.glow)} />
          </>
        )
      case 'outfit':
        return (
          <>
            <div className="cc-grid">
              {OPTIONS.outfit.map((v) => (
                <Thumb key={v} kind="outfit" value={v} app={app} label={v === 'tactical' ? 'Tactical coat' : v === 'haori' ? 'Haori overcoat' : 'Armoured'} on={app.outfit.style === v} onClick={() => set('outfit.style', v)} />
              ))}
            </div>
            <Swatches label="Coat" value={app.outfit.coat} list={SWATCHES.cloth} onPick={(c) => set('outfit.coat', c)} />
            <Swatches label="Trim" value={app.outfit.trim} list={SWATCHES.accent} onPick={(c) => set('outfit.trim', c)} />
            <Swatches label="Trousers" value={app.outfit.pants} list={SWATCHES.cloth} onPick={(c) => set('outfit.pants', c)} />
          </>
        )
      case 'accessories':
        return (
          <>
            <div className="cc-toggles">
              <Toggle label="Silver ear cuff" on={app.accessories.earCuff} onClick={() => set('accessories.earCuff', !app.accessories.earCuff)} />
              <Toggle label="Fox half-mask" on={app.accessories.mask} onClick={() => set('accessories.mask', !app.accessories.mask)} />
              <Toggle label="Wisteria ornament" on={app.accessories.ornament} onClick={() => set('accessories.ornament', !app.accessories.ornament)} />
              <Toggle label="Fox ears" on={app.accessories.foxEars} onClick={() => set('accessories.foxEars', !app.accessories.foxEars)} />
              <Toggle label="Fox tail" on={!!app.accessories.tail} onClick={() => set('accessories.tail', !app.accessories.tail)} />
              <Toggle label="Hip charm" on={app.accessories.charm} onClick={() => set('accessories.charm', !app.accessories.charm)} />
            </div>
            <div className="cc-sub">Back item</div>
            <div className="cc-grid">
              {OPTIONS.back.map((v) => (
                <Thumb key={v} kind="back" value={v} app={app} label={v} on={app.accessories.back === v} onClick={() => set('accessories.back', v)} />
              ))}
            </div>
          </>
        )
      case 'aura':
        return (
          <>
            <Swatches label="Energy colour (trails, idle particles)" value={app.aura.color} list={SWATCHES.accent} onPick={(c) => set('aura.color', c)} />
            <div className="cc-grid">
              {OPTIONS.auraFx.map((v) => (
                <Thumb key={v} kind="auraFx" value={v} app={app} label={v} on={app.aura.fx === v} onClick={() => set('aura.fx', v)} />
              ))}
            </div>
          </>
        )
      default:
        return null
    }
  }

  return (
    <div className="creator">
      <div className="cc-left">
        <div className="cc-kicker">Shadowbound</div>
        <h2>Create your character</h2>
        <label className="cc-name">
          Name
          <input value={app.name} maxLength={20} onChange={(e) => set('name', e.target.value)} />
        </label>
        {CATS.map(([k, l]) => (
          <button key={k} className={`cc-cat ${cat === k ? 'on' : ''}`} onClick={() => (setCat(k), sfx('ui', 0.3))}>
            {l}
          </button>
        ))}
        <div className="cc-note">Appearance is cosmetic only. It never changes combat stats.</div>
        <div className="cc-left-actions">
          <button className="btn primary" onClick={finish}>
            {mode === 'new' ? 'Begin' : 'Save appearance'}
          </button>
          <button className="btn" onClick={cancel}>
            {mode === 'new' ? 'Skip (default look)' : 'Cancel'}
          </button>
        </div>
      </div>
      <div className="cc-stage">
        <Canvas shadows dpr={[1, 1.5]} camera={{ fov: 30, position: [0.9, 1.25, 3.4] }} gl={{ toneMapping: THREE.AgXToneMapping }}>
          <Suspense fallback={null}>
            <Backdrop id={bg} />
            <PreviewRig app={app} attackAt={attackAt} />
          </Suspense>
          <CameraFrame close={CLOSE_CATS.has(cat)} />
        </Canvas>
        <div className="cc-stage-hint">Drag to rotate · scroll to zoom</div>
        <div className="cc-stage-actions">
          <button className="btn" onClick={() => (attackAt.current = -1)}>
            Attack preview
          </button>
          <button className="btn ghost" onClick={exportJson}>
            Export JSON
          </button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            Import JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={(e) => e.target.files[0] && importJson(e.target.files[0])} />
        </div>
      </div>
      <div className="cc-right">
        <div className="cc-cat-title">{CATS.find((c) => c[0] === cat)[1]}</div>
        <div className="cc-options">{grid()}</div>
        <div className="cc-bg">
          {Object.entries(BACKDROPS).map(([k, b]) => (
            <button key={k} className={`cc-bg-btn ${bg === k ? 'on' : ''}`} style={{ background: `linear-gradient(${b.bg[0]}, ${b.bg[1]})` }} onClick={() => setBg(k)} title={b.label}>
              <span>{b.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
