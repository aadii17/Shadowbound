// The Root Guardian: a three-phase boss that mixes puzzle mechanics with combat.
// Shield (root anchors) -> burn anchors with Fire -> hurl a Heartstone with Telekinesis
// to crack its bark -> strike the exposed heart.
import * as THREE from 'three'
import { G, addDamageNumber, shake } from '../world'
import { useGame } from '../store'
import { damagePlayer } from '../combat'
import { makeEnemy } from './enemies'
import { burst, ring } from '../fx'
import { sfx, sfxVar, playMusic } from '../audio'
import { clamp } from '../math'

const _v = new THREE.Vector3()
const _l = new THREE.Vector3()
const MAX_HP = 900
const MULT = { melee: 1, fire: 1.5, tk: 1.3, echo: 1.4, burn: 1 }

export function createBoss(frame) {
  const anchorAngles = [Math.PI * 0.5, Math.PI * 0.5 + (Math.PI * 2) / 3, Math.PI * 0.5 + (Math.PI * 4) / 3]
  const b = {
    frame,
    name: 'The Root Guardian',
    hp: MAX_HP,
    max: MAX_HP,
    phase: 1,
    state: 'dormant',
    t: 0,
    active: false,
    shield: true,
    exposedT: 0,
    yaw: Math.PI, // facing local -z (toward the entrance)
    attack: null,
    attackCd: 2,
    summonT: 6,
    anchors: anchorAngles.map((a, i) => ({ i, a, x: Math.cos(a) * 9, z: Math.sin(a) * 9, alive: true, burnT: 0, grow: 1 })),
    tele: [],
    spikes: [],
    waves: [],
    anim: { arm: 0, slam: 0, roar: 0, kneel: 0, flash: 0, rise: 0, open: 0, death: 0, crack: 0 },
    hintT: 0,
    hintsShown: {},
  }

  const toast = (key, text, sub) => {
    if (b.hintsShown[key]) return
    b.hintsShown[key] = true
    useGame.getState().toast(text, sub, 'boss')
  }

  const playerLocal = () => frame.toLocal(G.player.pos, _l)
  const sync = () => {
    useGame.setState({ boss: b.active ? { name: b.name, hp: Math.max(0, b.hp), max: b.max, phase: b.phase, shield: b.shield, exposed: b.state === 'exposed' } : null })
  }

  b.reset = () => {
    Object.assign(b, { hp: MAX_HP, phase: 1, state: 'dormant', t: 0, active: false, shield: true, exposedT: 0, attack: null, attackCd: 2, summonT: 6, hintsShown: {} })
    b.anchors.forEach((a) => Object.assign(a, { alive: true, burnT: 0, grow: 1 }))
    b.tele.length = 0
    b.spikes.length = 0
    b.waves.length = 0
    for (const e of G.enemies) if (e.arena) e.dead = true
    G.enemies = G.enemies.filter((e) => !e.arena)
    Object.assign(b.anim, { arm: 0, slam: 0, roar: 0, kneel: 0, flash: 0, rise: 0, open: 0, death: 0, crack: 0 })
    useGame.setState({ boss: null, bossFight: false })
  }

  b.start = () => {
    b.active = true
    b.state = 'intro'
    b.t = 0
    useGame.setState({ bossFight: true, bossTitle: { name: 'The Root Guardian', sub: 'Fallen Guardian of the Shrine' } })
    useGame.getState().setFlag('bossSeen')
    setTimeout(() => useGame.setState({ bossTitle: null }), 3800)
    playMusic('boss')
    sfx('roar', 0.9)
    shake(0.8)
    sync()
  }

  const hurt = (amount, element, worldPos) => {
    if (!b.active || b.state === 'dying' || b.state === 'dead') return false
    if (b.state !== 'exposed') {
      const p = worldPos || frame.toWorld(0, 3, 0, _v)
      addDamageNumber(p, b.shield ? 'SHIELDED' : 'ARMOURED', 'immune')
      burst(p, { count: 6, color: b.shield ? '#d58cff' : '#c9a27a', speed: 4, life: 0.35, size: 0.14 })
      sfxVar('hitWeak', 0.6)
      if (b.shield) toast('shield', 'The roots shield the Guardian', 'Burn its three glowing anchors with Fire.')
      else toast('armour', 'Its bark is too thick', 'Hurl a Heartstone at it with Telekinesis.')
      return false
    }
    const dmg = Math.round(amount * (MULT[element] ?? 1) * (0.9 + Math.random() * 0.2))
    b.hp -= dmg
    b.anim.flash = 0.2
    G.player.echo = Math.min(100, G.player.echo + dmg * 0.3)
    addDamageNumber(frame.toWorld((Math.random() - 0.5) * 1.5, 3.6 + Math.random(), (Math.random() - 0.5) * 1.5, _v), dmg, element === 'fire' ? 'weak' : 'normal')
    burst(frame.toWorld(0, 3, 0, _v), { count: 12, color: '#ffcf6b', color2: '#ff7ad9', speed: 6, life: 0.5, size: 0.2 })
    sfxVar('hit', 0.7, 0.2)
    if (b.hp <= 0) die()
    else if (b.phase === 1 && b.hp <= MAX_HP * 0.6) phaseShift(2)
    else if (b.phase === 2 && b.hp <= MAX_HP * 0.25) phaseShift(3)
    sync()
    return true
  }
  b.hurt = hurt

  const phaseShift = (n) => {
    b.phase = n
    b.state = 'shift'
    b.t = 0
    b.attack = null
    b.tele.length = 0
    b.shield = true
    b.anchors.forEach((a) => Object.assign(a, { alive: true, burnT: 0, grow: 0 }))
    sfx('roar', 1)
    shake(1)
    ring(frame.toWorld(0, 0.1, 0, new THREE.Vector3()), frame.dir, { radius: 12, dur: 0.9, color: '#d58cff', width: 0.8 })
    const lp = playerLocal()
    const d = Math.hypot(lp.x, lp.z)
    if (d < 8) damagePlayer(8, frame.toWorld(0, 0, 0, _v), 14)
    useGame.getState().toast(n === 2 ? 'The Guardian rages!' : 'The Guardian is desperate!', 'Its anchors regrow. Burn them again.', 'boss')
    sync()
  }

  const die = () => {
    b.state = 'dying'
    b.t = 0
    b.hp = 0
    b.tele.length = 0
    b.waves.length = 0
    for (const e of G.enemies) if (e.arena && !e.dead) {
      e.dead = true
      e.deathT = 0
      burst(e.pos, { count: 16, color: '#b46bff', speed: 5, life: 0.6 })
    }
    sfx('roar', 1, 0.7)
    shake(1.2)
    sync()
  }

  // ---- interfaces used by combat systems ----
  b.meleeHit = (pos, facing, range, cosArc, dmg, element, radial) => {
    if (!b.active) return false
    const lp = frame.toLocal(pos, _l)
    const d = Math.hypot(lp.x, lp.z)
    if (d > range + 2.3) return false
    if (!radial) {
      const lf = _v.copy(facing).applyQuaternion(frame.qInv)
      const dot = (-lp.x * lf.x - lp.z * lf.z) / Math.max(d, 0.001)
      if (dot < cosArc - 0.25) return false
    }
    return hurt(dmg, element, frame.toWorld(lp.x * 0.6, 2.4, lp.z * 0.6, new THREE.Vector3()))
  }
  b.fireHit = (pr) => {
    if (!b.active) return false
    const lp = frame.toLocal(pr.pos, _l)
    if (Math.hypot(lp.x, lp.z) < 2.4 && lp.y < 7.5) {
      hurt(pr.dmg, 'fire', pr.pos.clone())
      return true
    }
    return false
  }
  b.tkHit = (o, wpos) => {
    if (!b.active || b.state === 'dying' || b.state === 'dead' || b.state === 'intro') return false
    const lp = frame.toLocal(wpos, _l)
    if (Math.hypot(lp.x, lp.z) > 3.3 || lp.y > 7) return false
    const lv = o.body.linvel()
    o.body.setLinvel({ x: -lv.x * 0.25, y: -lv.y * 0.25, z: -lv.z * 0.25 }, true)
    if (b.shield) {
      addDamageNumber(wpos.clone(), 'DEFLECTED', 'immune')
      burst(wpos, { count: 14, color: '#d58cff', speed: 5, life: 0.5 })
      sfx('hitWeak', 0.8, 0.6)
      toast('deflect', 'The root shield deflects the stone', 'Burn the three anchors first.')
      return true
    }
    if (b.state === 'exposed') {
      hurt(30, 'tk', wpos.clone())
      o.shatter && o.shatter()
      return true
    }
    // crack the bark
    b.state = 'exposed'
    b.t = 0
    b.exposedT = b.phase === 3 ? 6 : 7.5
    b.attack = null
    b.tele.length = 0
    b.anim.crack = 1
    sfx('shieldBreak', 1)
    sfx('slam', 0.8)
    shake(0.7)
    G.hitstop = 0.12
    burst(frame.toWorld(0, 3, 0, _v), { count: 40, color: '#8a5a3a', color2: '#ffcf6b', kind: 'solid', speed: 8, life: 1, size: 0.3, grav: 10 })
    o.shatter && o.shatter()
    toast('expose' + b.phase, 'Its heart is exposed!', 'Strike it with blade and flame!')
    sync()
    return true
  }
  b.echoHit = (pos) => {
    if (!b.active) return
    const lp = frame.toLocal(pos, _l)
    const d = Math.hypot(lp.x, lp.z)
    if (d > 9) return
    if (b.state === 'exposed') hurt(40, 'echo', frame.toWorld(0, 3, 0, new THREE.Vector3()))
    else if (b.state === 'attack' && b.attack && b.attack.type !== 'summon') {
      // interrupt
      b.attack = null
      b.tele.length = 0
      b.state = 'idle'
      b.attackCd = 1.4
      addDamageNumber(frame.toWorld(0, 5, 0, new THREE.Vector3()), 'INTERRUPTED', 'xp')
    }
  }
  b.burnAnchor = (a) => {
    if (!a.alive || !b.active) return
    a.alive = false
    a.burnT = 1
    const wp = frame.toWorld(a.x, 1, a.z, new THREE.Vector3())
    burst(wp, { count: 30, color: '#ffcf6b', color2: '#ff4a1a', speed: 6, life: 0.8, size: 0.25 })
    sfx('ignite', 0.9)
    sfx('burn', 0.7)
    const left = b.anchors.filter((x) => x.alive).length
    if (left === 0) {
      b.shield = false
      sfx('shieldBreak', 1)
      shake(0.5)
      toast('shieldDown' + b.phase, 'The root shield shatters!', 'Hurl a Heartstone to crack its bark.')
    } else useGame.getState().toast(`Anchor burned`, `${left} remaining`, 'boss')
    sync()
  }

  // ---- telegraphs ----
  const tele = (o) => b.tele.push({ t: 0, ...o })

  const spikeAt = (x, z) => {
    b.spikes.push({ x, z, t: 0 })
    const wp = frame.toWorld(x, 0.2, z, new THREE.Vector3())
    burst(wp, { count: 14, color: '#6b4a32', color2: '#b46bff', kind: 'solid', speed: 6, life: 0.6, size: 0.22, upBias: 1.2, grav: 12 })
    sfxVar('spike', 0.6)
    const lp = playerLocal()
    if (Math.hypot(lp.x - x, lp.z - z) < 1.55 && lp.y - 0.85 < 1.6) damagePlayer(16, wp, 6)
  }

  const chooseAttack = (dist) => {
    const ph = b.phase
    if (dist < 4.8 && Math.random() < 0.75) return 'stomp'
    const opts = [['spikes', 3], ['sweep', 3]]
    if (ph >= 2) opts.push(['barrage', 3])
    if (ph >= 3) opts.push(['wave', 3])
    const alive = G.enemies.filter((e) => e.arena && !e.dead).length
    if (b.summonT <= 0 && alive < 3) opts.push(['summon', 4])
    let sum = opts.reduce((s, o) => s + o[1], 0)
    let r = Math.random() * sum
    for (const [k, w] of opts) {
      r -= w
      if (r <= 0) return k
    }
    return 'spikes'
  }

  const startAttack = (type) => {
    b.state = 'attack'
    b.attack = { type, t: 0, n: 0 }
    const lp = playerLocal()
    if (type === 'sweep') {
      const yaw = Math.atan2(lp.x, lp.z)
      b.yaw = yaw
      b.attack.yaw = yaw
      tele({ type: 'sector', x: 0, z: 0, r0: 2.2, r1: 10.5, a: yaw, w: 1.15, dur: 1.15, color: '#ff5a3a' })
    } else if (type === 'stomp') {
      tele({ type: 'circle', x: 0, z: 0, r: 4.8, dur: 0.8, color: '#ff5a3a' })
    } else if (type === 'wave') {
      tele({ type: 'circle', x: 0, z: 0, r: 3, dur: 0.7, color: '#d58cff' })
    } else if (type === 'summon') {
      b.summonT = 22
      sfx('roar', 0.7, 1.2)
    } else if (type === 'barrage') {
      sfx('spore', 0.8, 0.6)
    }
  }

  const fireRing = (n, offset) => {
    for (let i = 0; i < n; i++) {
      const a = offset + (i / n) * Math.PI * 2
      const dx = Math.sin(a)
      const dz = Math.cos(a)
      const start = frame.toWorld(dx * 2.6, 1.0, dz * 2.6, new THREE.Vector3())
      const vel = frame.dirToWorld(dx, 0, dz, new THREE.Vector3()).multiplyScalar(b.phase === 3 ? 8.5 : 7.5)
      G.projectiles.push({ id: Math.random(), kind: 'spore', owner: 'enemy', pos: start, prev: start.clone(), vel, alt: 1.0, dmg: 12, life: 2.2, radius: 0.32 })
    }
    sfxVar('spore', 0.7)
  }

  const updateAttack = (dt) => {
    const a = b.attack
    a.t += dt
    const lp = playerLocal()
    const ph = b.phase
    switch (a.type) {
      case 'spikes': {
        const count = 2 + ph
        const interval = ph === 3 ? 0.38 : 0.5
        b.anim.slam = Math.min(1, b.anim.slam + dt * 3)
        if (a.n < count && a.t >= a.n * interval) {
          a.n++
          const lead = _v.copy(G.player.vel).applyQuaternion(frame.qInv).multiplyScalar(0.35)
          const x = clamp(lp.x + lead.x, -11, 11)
          const z = clamp(lp.z + lead.z, -11, 11)
          tele({ type: 'circle', x, z, r: 1.55, dur: 0.85, color: '#ff5a3a', onEnd: () => spikeAt(x, z) })
          sfxVar('slam', 0.35, 0.3)
        }
        if (a.t > count * interval + 1.0) return true
        break
      }
      case 'sweep':
        b.anim.arm = Math.min(1, a.t / 1.0)
        if (a.t >= 1.15 && !a.done) {
          a.done = true
          sfx('swingHeavy', 1, 0.5)
          sfx('slam', 0.6)
          shake(0.5)
          const d = Math.hypot(lp.x, lp.z)
          let ang = Math.atan2(lp.x, lp.z) - a.yaw
          ang = Math.atan2(Math.sin(ang), Math.cos(ang))
          if (d < 11 && Math.abs(ang) < 1.2 && lp.y - 0.85 < 0.75) damagePlayer(20, frame.toWorld(0, 0, 0, _v), 11)
          for (let k = 0; k < 16; k++) {
            const aa = a.yaw - 1.15 + (k / 15) * 2.3
            const wp = frame.toWorld(Math.sin(aa) * 7, 0.5, Math.cos(aa) * 7, new THREE.Vector3())
            burst(wp, { count: 3, color: '#7a5a3a', kind: 'solid', speed: 4, life: 0.5, size: 0.2, grav: 10 })
          }
        }
        if (a.t > 1.8) return true
        break
      case 'stomp':
        b.anim.slam = Math.min(1, a.t / 0.7)
        if (a.t >= 0.8 && !a.done) {
          a.done = true
          shake(0.8)
          sfx('slam', 1)
          ring(frame.toWorld(0, 0.15, 0, new THREE.Vector3()), frame.dir, { radius: 5, dur: 0.5, color: '#ffb36b', width: 0.6 })
          const d = Math.hypot(lp.x, lp.z)
          if (d < 5 && lp.y - 0.85 < 1.0) damagePlayer(14, frame.toWorld(0, 0, 0, _v), 13)
        }
        if (a.t > 1.4) return true
        break
      case 'wave':
        b.anim.slam = Math.min(1, a.t / 0.6)
        if (a.t >= 0.7 && a.n < (ph === 3 ? 2 : 1)) {
          if (a.t >= 0.7 + a.n * 1.1) {
            a.n++
            b.waves.push({ r: 2.5, hit: false })
            sfx('slam', 0.9)
            shake(0.4)
          }
        }
        if (a.t > 3.4) return true
        break
      case 'barrage':
        b.anim.open = Math.min(1, a.t / 0.8)
        if (a.t >= 0.9 && a.n === 0) {
          a.n = 1
          fireRing(ph === 3 ? 14 : 10, Math.random())
        }
        if (a.t >= 1.6 && a.n === 1) {
          a.n = 2
          fireRing(ph === 3 ? 14 : 10, Math.random() + 0.3)
        }
        if (a.t > 2.4) return true
        break
      case 'summon':
        b.anim.roar = Math.min(1, a.t / 0.5)
        if (a.t >= 0.6 && a.n === 0) {
          a.n = 1
          const cnt = ph === 3 ? 3 : 2
          for (let i = 0; i < cnt; i++) {
            const ang = Math.random() * Math.PI * 2
            const rr = 5 + Math.random() * 4
            const wp = frame.toWorld(Math.cos(ang) * rr, 0, Math.sin(ang) * rr, new THREE.Vector3())
            const e = makeEnemy('thornling', wp, { arena: true, spawnT: 0 })
            e.aggro = true
            e.state = 'chase'
            G.enemies.push(e)
            burst(wp, { count: 16, color: '#6b4a32', kind: 'solid', speed: 4, life: 0.7, size: 0.2, grav: 10, upBias: 1 })
          }
        }
        if (a.t > 1.6) return true
        break
    }
    return false
  }

  b.update = (dt) => {
    const st = useGame.getState()
    const an = b.anim
    an.flash = Math.max(0, an.flash - dt)
    an.crack = Math.max(0, an.crack - dt * 0.5)
    // relax animation channels
    if (!b.attack || b.attack.type !== 'sweep') an.arm = Math.max(0, an.arm - dt * 2.5)
    if (!b.attack || (b.attack.type !== 'spikes' && b.attack.type !== 'stomp' && b.attack.type !== 'wave')) an.slam = Math.max(0, an.slam - dt * 3)
    if (!b.attack || b.attack.type !== 'barrage') an.open = Math.max(0, an.open - dt * 2)
    if (!b.attack || b.attack.type !== 'summon') an.roar = Math.max(0, an.roar - dt * 2)
    an.kneel += ((b.state === 'exposed' ? 1 : 0) - an.kneel) * (1 - Math.exp(-5 * dt))
    an.rise += ((b.state === 'dormant' ? 0 : 1) - an.rise) * (1 - Math.exp(-1.5 * dt))
    b.anchors.forEach((a) => {
      a.grow = Math.min(1, a.grow + dt * 0.8)
      a.burnT = Math.max(0, a.burnT - dt)
    })
    // telegraphs
    for (let i = b.tele.length - 1; i >= 0; i--) {
      const t = b.tele[i]
      t.t += dt
      if (t.t >= t.dur) {
        b.tele.splice(i, 1)
        t.onEnd && t.onEnd()
      }
    }
    for (let i = b.spikes.length - 1; i >= 0; i--) {
      b.spikes[i].t += dt
      if (b.spikes[i].t > 1.1) b.spikes.splice(i, 1)
    }
    const lp = playerLocal()
    const pd = Math.hypot(lp.x, lp.z)
    for (let i = b.waves.length - 1; i >= 0; i--) {
      const w = b.waves[i]
      w.r += dt * 7.5
      if (!w.hit && Math.abs(pd - w.r) < 0.6 && lp.y - 0.85 < 0.55) {
        w.hit = true
        damagePlayer(18, frame.toWorld(0, 0, 0, _v), 8)
      }
      if (w.r > 13) b.waves.splice(i, 1)
    }

    const p = G.player
    if (b.state === 'dormant') {
      if (st.flags.p1 && st.flags.p2 && st.flags.p3 && !st.flags.bossDefeated && pd < 10.5 && !p.dead && G.mode === 'play') b.start()
      return
    }
    if (b.state === 'dead') return
    b.t += dt
    if (p.dead) return

    // face the player
    if (b.state === 'idle' || (b.state === 'attack' && b.attack && b.attack.type !== 'sweep')) {
      const target = Math.atan2(lp.x, lp.z)
      let d = target - b.yaw
      d = Math.atan2(Math.sin(d), Math.cos(d))
      b.yaw += clamp(d, -dt * 1.4, dt * 1.4)
    }

    switch (b.state) {
      case 'intro':
        if (b.t > 3.6) {
          b.state = 'idle'
          b.attackCd = 1.2
          toast('intro', 'Roots shield the Guardian', 'Burn its three glowing anchors with Fire.')
        }
        break
      case 'idle':
        b.attackCd -= dt
        b.summonT -= dt
        if (b.attackCd <= 0) startAttack(chooseAttack(pd))
        break
      case 'attack':
        if (updateAttack(dt)) {
          b.attack = null
          b.state = 'idle'
          b.attackCd = b.phase === 1 ? 1.9 : b.phase === 2 ? 1.5 : 1.1
        }
        break
      case 'exposed':
        b.exposedT -= dt
        if (Math.random() < dt * 20) burst(frame.toWorld((Math.random() - 0.5) * 1.2, 3 + Math.random(), (Math.random() - 0.5) * 1.2, _v), { count: 1, color: '#ffcf6b', speed: 1.5, life: 0.6, size: 0.18, grav: -2 })
        if (b.exposedT <= 0) {
          b.state = 'idle'
          b.attackCd = 1.0
          sfx('gate', 0.4, 1.6)
          useGame.getState().toast('The bark regrows', 'Hurl another Heartstone.', 'boss')
          sync()
        }
        break
      case 'shift':
        an.roar = Math.min(1, b.t / 0.5)
        if (b.t > 2.6) {
          b.state = 'idle'
          b.attackCd = 0.8
          b.summonT = 0
        }
        break
      case 'dying':
        an.death = Math.min(1, b.t / 4)
        if (Math.random() < dt * 30) {
          const wp = frame.toWorld((Math.random() - 0.5) * 4, Math.random() * 7, (Math.random() - 0.5) * 4, _v)
          burst(wp, { count: 3, color: '#ffe9a8', color2: '#9ff7ff', speed: 4, life: 1, size: 0.25, grav: -3 })
        }
        if (b.t > 4.5) {
          b.state = 'dead'
          b.active = false
          b.onDefeat && b.onDefeat()
          sync()
        }
        break
    }
  }
  b.sync = sync
  return b
}
