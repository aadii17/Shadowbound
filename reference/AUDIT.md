# Shadowbound — Phase 01 Repository Audit

Read-only audit of branch `game-base` (commit `044524f`) against the master brief (`reference/Shadowbound_Master_Brief.md`). No source files were changed to produce this document. Numbers marked *measured* were captured in headless Chrome (software WebGL) by instrumenting WebGL calls from outside the app. Frame times from that renderer are meaningless, so FPS must be re-measured on the target laptop.

---

## 1. Tech stack and versions

| Area | Package | Version (package.json) | Notes |
|---|---|---|---|
| UI | react / react-dom | ^18.3.1 | Plain JS (`.jsx`), no TypeScript yet |
| 3D | three | ^0.169.0 | |
| React renderer | @react-three/fiber | ^8.17.10 | R3F v8 (React 18 line) |
| Helpers | @react-three/drei | ^9.117.0 | Used only for `useGLTF` today |
| Physics | @react-three/rapier | ^1.5.0 | Rapier 0.14 (`@dimforge/rapier3d-compat`) |
| Post FX | @react-three/postprocessing / postprocessing | ^2.16.3 / ^6.36.4 | |
| State | zustand | ^4.5.5 | One store, `src/game/store.js` |
| Audio | howler | ^2.2.4 | All sounds synthesised at runtime, no audio files |
| Bundler | vite + @vitejs/plugin-react | ^5.4.11 / ^4.3.4 | Dev server pinned to **port 5174** (5173 is taken by another local tool) |
| Testing | puppeteer-core (dev) | ^23.10.0 | Only used by ad-hoc smoke scripts; no test suite in the repo |

Build output: a single ~3.5 MB JS chunk (~1.2 MB gzip). Hero model: `public/models/ren.glb`, 2.5 MB, uncompressed.

---

## 2. The globe world: how it is built, rendered, updated

The world is a sphere of radius **R = 68 m** (`src/game/math.js`). Everything lives on its surface, and "up" is always `normalize(position)`.

| Concern | File / function | What it does |
|---|---|---|
| Surface math | `game/math.js` → `makeFrame`, `quatFromUpForward`, `projectTangent`, `slerpDir` | Local tangent frames on the sphere. Sites use flat local coordinates through a frame (`toWorld` / `toLocal`). |
| Layout data | `game/layout.js` → `SITES`, `PATHS`, `RIVERS`, `LAKES`, `CAMPS`, `CHECKPOINTS` | Lat/lon definitions of every place, street, canal and enemy camp. `pathPts` / `riverPts` are packed dirs for distance queries. |
| Terrain | `game/terrain.js` → `heightAt(dir)`, `buildPlanet(detail)`, `groundAt`, `parkAt`, `corruptionAt` | Analytic height = simplex fBm hills, minus canal/lake carving, with each site flattened onto its tangent plane. `buildPlanet` displaces an icosphere (detail 56) and colours it per vertex. It also returns the trimesh collider data. |
| Town | `game/city.js` (runs at **module import**) → `ROADS`, `BUILDINGS` (259), `POLES` (154), `WIRES`, `PROPS`, `OVERPASS`, `buildingPush`, `blockedByCity` | Deterministic town generator: frontage buildings along each street plus back-street infill. Also builds utility poles, wires, street props, canal rails and one pedestrian overpass. |
| Rendering of the world | `components/World.jsx` composes `world/Planet`, `Vegetation`, `City`, `Sites` (Glade, SunkenGate, BrambleCave, Falls, Landmarks), `Puzzles` (EmberCircle, SunTerrace), `Arena`, `Sky`, `Lighting` | `City.jsx` merges all buildings into 3 large meshes (solid, props, emissive) plus 1 `LineSegments` for wires, and builds road ribbons with a lane-marking shader. Sites are many small JSX meshes. |
| Materials / look | `components/materials.js` (`toonMat`, `RAMP` 3-step ramp, `applyWind`), `components/fx/InkOutline.jsx` (screen-space depth + normal edge effect), `world/Sky.jsx` (painted sky shader) | Toon shading is `MeshToonMaterial` + ramp. Outlines are a **post-process** edge detector, not inverted hulls. |
| Per-frame updates | `components/Game.jsx` → `GameLoop` (`useFrame`, priority −1) | Calls the systems in order: `updatePlayer` → `updateTkObjects` → `updateEnemies` → `boss.update` → `updateProjectiles` → `updatePickups` → `updateParticles` → throttled HUD sync (`flow.js`) → fog → `updateCamera`. |
| Shared mutable state | `game/world.js` → `G` | Singleton registry: player state, camera state, aim, enemies, projectiles, TK objects, interactables, fire targets, pickups, boss, physics handles. Dev builds expose it as `window.__G`. |
| Persistent / UI state | `game/store.js` (zustand) | Progression, flags, settings, HUD snapshot (synced ~15 Hz), toasts, dialog. Saved to `localStorage` key `echobound-save-v1` (unversioned schema). |

World content today ("Chapter I, Midori Ward"): spawn shrine, three puzzle sites (weight plate, lantern order, mirror beam), the Heartroot Shrine boss arena with a three-phase Root Guardian, eight enemy camps, collectibles, waystone checkpoints, and saving.

---

## 3. Player, input, camera, animation, model loading, physics

### Input — `game/input.js`
- Key sets with per-frame `pressed` / `released` edges, cleared by `input.endFrame()`.
- Mouse model (Messenger-style): click-and-drag rotates the camera, a quick click is a `tap`, and holding still is a `hold`. Canvas-only mouse-down listener (`onCanvasMouseDown`).
- No rebinding layer. Codes are hard-coded in `systems/player.js` and `systems/powers.js`. No gamepad.

### Player — `game/systems/player.js` (`updatePlayer`, `placePlayer`, `updateAim`, `meleeLockDir`)
- Kinematic Rapier body + capsule (`components/actors/Player.jsx`), moved with Rapier's **KinematicCharacterController**. The controller's `up` is re-aimed at the planet centre every frame (`ctl.setUp(p.up)`).
- Ground locomotion: walk 5.6 m/s, sprint 9.2 m/s (hold Shift), dodge roll (tap Shift or C), jump with coyote time and jump buffer, landing squash. Water slows movement.
- Gravity is a manual vertical speed `vUp` along the radial up. **No flight and no double jump.**
- Actions as a small state machine on `p.action`: `attack` (3-hit combo), `charge`, `spin`, `dodge`. Plus timers: `hurtT`, `castT`, `iframes`.
- Aim: camera-forward with soft auto-aim to the most-centred enemy or fire target. Melee snaps toward the nearest enemy in front.

### Powers — `game/systems/powers.js`
- Telekinesis (grab, carry, throw dynamic bodies, activate switches) and Fire (homing bolt). Energy cost and cooldowns.
- Projectile simulation (`updateProjectiles`) re-projects onto the terrain sphere every step and raycasts Rapier for walls.

### Camera — `game/systems/player.js` → `updateCamera`
- Close over-the-shoulder follow camera with drag-to-look, auto-follow behind the movement direction, wheel zoom, and Rapier **raycast** collision pull-in. FOV blends from 38° on the menu orbit to 62° in play. Includes a fly-in blend from the menu.
- Shake through `G.cam.shake`. **No lock-on, no target switching, no spherecast.**

### Animation — `components/actors/Player.jsx` + `renRig.js`
- **Procedural only.** No `AnimationMixer`, no clips, no animation events. Target joint angles are computed per action, damped onto invisible "driver" groups, and retargeted onto the GLB skeleton with `poseBone()`, a model-space rotation conjugated by each bone's rest pose.
- Blink: eye meshes re-parented under the head bone and scaled. Fringe sway: spring on the `bangs` bone.
- Enemies and the boss are procedural primitive meshes animated in `useFrame` (`actors/Enemies.jsx`, `world/Arena.jsx`).

### Model loading
- `useGLTF('/models/ren.glb')` (preloaded). `setupRen()` converts materials to toon, strips the GLB's embedded preview lights and cameras, caches the rig on `scene.userData`, and attaches the sword and artifact to the `hand_L` / `hand_R` bones.
- *Measured* `ren.glb`: 4 meshes / **27 primitives**, **69,642 triangles**, **19 materials**, no textures, 1 skin / 18 joints, 1 animation (a leftover pose action), 3 lights and 3 cameras (stripped at runtime).

### Physics — `@react-three/rapier`
- `<Physics gravity=[0,0,0] timeStep="vary">`: one world, **variable timestep**.
- Static colliders: planet trimesh (icosphere detail 56 ≈ 65k triangles), several hundred cuboids (one per building plus house walls, bridges, canal rails, planters and the overpass), 154 pole cylinders, tree trunks and rocks, and site geometry.
- Dynamic bodies: TK blocks and boulders, with radial gravity applied by hand (`updateTkObjects`).
- Enemies have **no colliders**. They are surface-projected points with separation, site keep-out and building push-out.

---

## 4. Render loop, performance, fragile spots

### Render loop
R3F's default loop: one `useFrame` per component plus `GameLoop` at priority −1. `dt` is clamped to 1/30 s. Hit-stop is implemented by scaling `dt` by 0.1. Post stack (`Game.jsx` → `Effects`): `InkOutline` (normal pass on High only), `Bloom` (mipmap), `Vignette`, `ToneMapping` (NEUTRAL), `SMAA`. Low quality disables the composer. Shadows: one directional light, PCF, 2048 (High) / 1024 maps, box fitted around the player.

### Measured in the world (opening area, 1280×720)

| Tier | Draw calls / frame | Triangles / frame | Budget (brief §19, Medium) |
|---|---|---|---|
| High | ~2,150–2,300 | ~1.32 M | — |
| Medium | ~1,110–1,270 | ~0.80 M | ≤ 250 calls, ≤ 1.5 M tris |
| Low | ~740–1,020 | ~0.48 M | — |

JS heap ~114 MB after entering play. Page load to main menu ~4 s (local server).

**Draw calls are 4–9× over budget.** Likely causes, in order:
1. **Enemies:** each Thornling / Maw Bloom is ~20–30 separate meshes plus a health bar. 23 enemies ≈ 600 draws, and they are rendered again in the shadow pass.
2. **Site props:** waystones, lore stones, chests, braziers, pillars, mirrors, the torii and the boss model are all individual JSX meshes.
3. The hero's 27 primitives.
4. The multiplier from extra passes: the shadow map, plus the normal pass on High.

The city itself is cheap because it is merged.

### Fragile or non-compliant spots
- **Spherical assumptions are everywhere.** `up = normalize(pos)` and re-projection with `heightAt()` appear in the player, camera, projectiles, enemies, TK gravity, particles (`fx.js`), lighting and sky. Flight and flat arenas need these routed through one "space / up provider".
- **`setTimeout` in gameplay**, which CLAUDE.md forbids:
  - `world/props.jsx:143` and `:318` (chest loot, shrine unlock)
  - `world/Puzzles.jsx:51` and `:61`
  - `world/Arena.jsx:382` (victory screen)
  - `game/systems/boss.js:73` (title card)
  - `game/store.js:84` (toast expiry)
  - `App.jsx:20` (dialog close)

  The ones in `audio.js` and the map render in `Menus.jsx` are non-gameplay and acceptable.
- **Variable physics step.** The Rapier step and the controller run with frame `dt`. Frame-accurate combat data needs a fixed 1/60 s accumulator.
- **Hit detection is distance checks** (`combat.js` → `meleeSweep`, projectile proximity). There are no hitbox or hurtbox shapes, no startup/active/recovery frames, and no posture.
- **Module-import side effects.** `city.js` generates the town at import, and `Planet` builds terrain in `useMemo`. Both are synchronous and block the first frame.
- **Procedural audio** is synthesised synchronously on "New Game" (music after a 50 ms tick).
- **Save schema is unversioned**, and keys are still named `echobound-*`.
- **No automated tests or lint config.**
- **Branding:** the in-game title, package name and save keys still say "Echobound".

---

## 5. Where new systems plug in (without touching the world)

### Recommended integration pattern
1. **Space / up provider** (`src/game/space.js`, new). `getUp(pos)` and `groundHeight(pos)` return radial values in the world and flat values in arenas. Player, camera, projectiles, particles and TK gravity call it instead of `normalize(pos)` / `heightAt`. This is the one cross-cutting change. It is mechanical, and the world keeps behaving identically.
2. **Arenas as pocket spaces.** The `ArenaManager` mounts an arena subtree far outside the planet (e.g. 2 km away) inside the same Rapier world, and sets `space.mode = 'arena'`. The world stays mounted, but its meshes are hidden and its per-frame systems (enemies, boss, puzzles, wind) are gated off.
   - On entry: store the player's world position, facing and camera.
   - On exit: dispose the arena subtree, restore the world and place the player back.
   - This meets "return to the same spot" with no world rebuild.
3. **Combat** lives in `src/game/combat/` as new, data-driven modules. The existing `combat.js` stays as the world-combat adapter until it is replaced.
4. **Bosses:** a new `src/game/bosses/` with a reusable `BossStateMachine`. The existing Root Guardian (`systems/boss.js`) remains world content.
5. **UI:** new components in `src/ui/combat/`, `src/ui/loadout/` and `src/ui/creator/`. They read new store slices. `HUD.jsx` keeps the world HUD, and the arena HUD swaps in by `space.mode`.

### Proposed folder layout (brief §18, adapted; existing files stay where they are)

```
src/game/
  space.js                 NEW  up/gravity/ground provider (world radial | arena flat)
  input/                   NEW  bindings.config.js (rebindable action map), actions.js (action layer over input.js), gamepad.js
  world/                   (existing world modules stay in src/game + src/components/world)
    ArenaManager.js        NEW
    ArenaPortal.jsx        NEW  entrance landmark + map marker in the existing world
  player/
    MovementController.js  NEW  shared ground + flight locomotion with per-character tuning
    FlightController.js    NEW
    movement.config.js     NEW
  camera/
    ThirdPersonCamera.js   NEW  (extracted from systems/player.js#updateCamera once stable)
    LockOnController.js    NEW
  combat/                  NEW  CombatManager, HitboxSystem, ComboSystem, DodgeSystem, HitStop, attacks.config.js
  weapons/                 NEW  MeleeWeapon, RangedWeapon, weapons.config.js
  abilities/               NEW  AbilityManager, AbilityRegistry, abilities.config.js
  bosses/                  NEW  BossAI, BossStateMachine, configs/{ren,kurohana,kiriko,kazuki,shuzan}.js
  rendering/               NEW  ToonMaterial (rim + shadow tint + hair band), OutlineMesh (inverted hull), QualityTiers, DebugOverlay (F3)
  vfx/                     NEW  VFXPool, Flipbook, Trail, ShockwaveShader
  audio/                   (audio.js stays; AudioManager wrapper + sfx.config.js later)
  progression/             NEW  SaveManager (versioned), AbilityUnlocks, LoadoutManager
  util/frameTimers.js      NEW  frame-loop timers to replace gameplay setTimeout
src/ui/combat|loadout|creator/  NEW
```

**Language decision needed:** CLAUDE.md asks for TypeScript where the repo supports it. Vite supports `.ts`/`.tsx` with no new dependencies, and JS and TS can live side by side. I propose writing new modules in TypeScript and leaving existing JS untouched.

---

## 6. Risks, open decisions, and Phase 2 file plan

### Risks (highest first)
1. **Control-scheme conflict.** The brief's input table (§9) collides with the current world controls, which the preservation rule says to keep:

   | Key | Brief | Currently |
   |---|---|---|
   | F | flight toggle | Echo Burst |
   | Q | lock-on | cycle power |
   | E | ranged attack | interact |
   | RMB | heavy attack | use power |
   | Tab | weapon swap | map |
   | 1–4 | abilities | select power |
   | R | ultimate | raise held object |
   | C | guard | dodge |
   | Shift tap | — | dodge |

   **Decision needed:** (a) context-sensitive bindings (world map vs combat map, switched in arenas), or (b) adopt the brief's map everywhere and remap world interactions (e.g. interact → G). Proposal: (a) for Phase 2 with a single rebindable `bindings.config`, converging on (b) later.
2. **Spherical-world coupling** (see §4). Flight above a sphere also needs a defined behaviour: up stays radial, with an altitude ceiling and a soft boundary.
3. **Draw calls 4–9× budget** before any arena exists. Enemy and prop meshes need merging or instancing (Phase 10, or earlier if Phase 5 look-dev adds more).
4. **Hero asset over budget:** 69.6k triangles (≤ 60k) and 19 materials (≤ 4). It also has no textures, no finger or twist bones, and no animation clips. The brief's clip/AnimationMixer/event pipeline (§18) needs authored animations: Blender, or licensed clips (check the terms).
5. **No fixed-step simulation** for frame-data combat.
6. **Gameplay `setTimeout`s** must move to frame timers (they would also break under pause and hit-stop).
7. **Arena loading:** the brief targets ≤ 5 s loads with a loading screen. Arenas should be lazily imported chunks, and the GLB should go through glTF-Transform (Meshopt).
8. **Existing Heartroot boss vs the brief's five dedicated arenas.** Decide whether it stays as world content or is retired.
9. **Save migration:** renaming `echobound-*` keys to `shadowbound-*` without a migration would wipe existing saves.
10. **Originality** (brief §22): Ren Arata shares cues with a well-known character. A distinct shadow motif is advised before release.
11. **Environment:** the repo sits inside OneDrive (sync can fight `node_modules`), and port 5173 is taken on this machine.

### Files expected for Phase 2 (Movement & flight)
**Add**
- `src/game/space.js`: up/ground provider. World mode returns exactly today's values.
- `src/game/input/bindings.config.js`, `src/game/input/actions.js`: rebindable action map over `input.js`, plus gamepad if trivial.
- `src/game/player/movement.config.js`: per-character tuning (walk/run/sprint speeds, accel, turn rate, jump, double jump, flight speed / accel / damping, energy).
- `src/game/player/MovementController.js`: ground locomotion moved out of `updatePlayer`, plus double jump and the input buffer.
- `src/game/player/FlightController.js`: toggle, hover, ascend/descend, aerial dash, inertia, energy, landing transition.
- `src/game/util/frameTimers.js`.

**Change**
- `src/game/systems/player.js`: delegate locomotion to `MovementController` / `FlightController`. Combat and interaction logic stay.
- `src/game/world.js`: player fields (`mode: 'ground'|'flight'`, `flightEnergy`, `jumpsUsed`).
- `src/components/actors/Player.jsx`: flight idle / forward / boost poses in the procedural retarget.
- `src/ui/HUD.jsx`: flight / energy meter.
- `src/game/store.js`: keybinding settings (persisted).

**Not touched:** terrain, layout, city, sites, puzzles, world rendering.

---
*Stop point: Phase 01 complete. Awaiting review of the open decisions (controls, TypeScript, Heartroot boss, save keys) before Phase 02.*
