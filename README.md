# Shadowbound

Single-player, open-world anime action game (React + Three.js / React Three Fiber).

- **`reference/`**: the design source of truth. It holds the master brief (`Shadowbound_Master_Brief.md` / `.pdf` / `.docx`), the seven concept images REF-01 to REF-07 under the file names the brief uses, and the original Claude Code pack zip.
- **`CLAUDE.md`**: project rules for Claude Code (brief Prompt 0).
- **Code at the root**: the existing globe-shaped world the brief builds on. It is a playable chapter on a tiny planet town with movement, camera, combat, puzzles, a boss, progression and saving, documented below. The Shadowbound phases (brief Section 20) are added around it without rebuilding the world.

---
# Echobound: Chapter I, Midori Ward

An anime-styled 3D action-adventure set in a modern Japanese town that wraps a tiny planet. It has cel shading, ink outlines and a painted sky. Gravity, the camera and the player all follow the planet's surface.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
```

## Controls (Messenger-style)
| Input | Action |
|---|---|
| WASD | Move (relative to the camera) |
| Click + drag | Look around (the camera also swings back behind you while you walk) |
| Space | Jump · double jump in the air · ascend while flying |
| F | Take off / land (flight energy refills on the ground) |
| V | Descend while flying |
| Shift (hold) / Shift (tap) or C | Run / Dodge roll · in flight: boost / aerial dash |
| Click / J | Sword combo (snaps to nearby foes) |
| Hold click / J | Charged spin attack |
| Right click / K | Use power where you face (auto-aims the most centred target) |
| Q, 1–4 | Switch power |
| R | Echo Burst |
| T / middle click | Lock on (again to release) · Z / X or a mouse flick switches target |

Combat: J / click light chain, L / hold click heavy (hold longer to charge), light ×2 then heavy = launcher (jump to follow), attacks in the air juggle, heavy in the air slams. G guards (tap just before a hit to parry), dodge just before a hit for a perfect dodge, Tab swaps katana / energy bow. Open with `?training` for a training dummy and press the backquote key to show hitboxes (or open with `?hitboxes`). Attack data lives in `src/game/combat/attacks.config.ts`.

Boss arena (Phase 06): a violet torii portal stands just outside Old Shrine Park. Press E there to enter the Forgotten Shrine and fight Ren Arata (Boss 01): intro card (any key skips), three phases at 66% / 33%, telegraphed moves (Shadow Step, Umbral Strike, Shadow Snare, Shade Clone, Aerial Ambush, ultimate Eclipse Fall: stand in a lantern's light or hide behind cover). Losing offers an instant retry; winning unlocks Shadow Step and returns you to the same spot. `?arena=shrine` jumps straight in. Boss tuning lives in `src/game/boss/configs/ren.ts`, the reusable AI in `src/game/boss/BossStateMachine.ts`, the arena layout in `src/game/arena/shrine.layout.ts`.

Boss 02 (Phase 09a): a lilac gate near Canal Falls leads to the Wisteria Garden and Kurohana Ren, an illusionist who keeps her distance: Petal Volley fans, Wisteria Bind vine lanes (crossing roots you), Veil Clone decoys (only the real one casts a shadow; popping a decoy up close binds you), Sensory Blur mist (slow + soft blur), and the ultimate Hanging Garden (dodge the falling wisteria, then stand on a white blossom pad). Reward: Wisteria Bind (root 1.2 s, 0.6 s on bosses in phase 3, 10 s). `?arena=garden` jumps in. Config: `src/game/boss/configs/kurohana.ts`; layout `src/game/arena/garden.layout.ts`.

Boss 03 (Phase 09b): an orange gate near Mirror Crossing leads to the Spiritwood and Kiriko, a fast fox trickster. Her moves: Spirit Claw combos, Fox Step dashes, a curved Pounce (the landing marker follows you, then locks just before impact), Foxfire Orbs (homing), a Fox Pack (homing fox spirits), and Trickster Trail (decoys that bound around and fire orbs, and flare when popped up close). Look for the red glow: only the real Kiriko has a red outline. Her ultimate, Hundred-Tail Illusion, turns her into a white spirit fox that laps the arena laying burning trails, then bursts. Stand in a lantern's light to survive it. Reward: Foxfire Dash, a curved 10 m dash with i-frames that fires a homing bolt (7 s cooldown). `?arena=spiritwood` jumps in. Config: `src/game/boss/configs/kiriko.ts`; layout `src/game/arena/spiritwood.layout.ts`.

Boss 04 (Phase 09c): a crimson gate near the Sunken Warehouse leads to the Umbral Citadel and Kazuki Araya, who never stops pressing. Umbral Arms (shadow-arm 3-hit combo ending in a slam), Shadow Bind (a chain lane: caught = rooted, pulled in and hit), Veil Step (vanishes to your flank; dodge the same way twice and he cuts you off), Crescent Construct (ground crescents that carve through cover), Dusk Rush (phase 2+ charge). Crates with a crimson seam are breakable cover; they come back on retry. Ultimate Silent Dusk darkens the arena: break the three glowing seals in the shadow pockets before it ends (each standing seal adds damage); break them all and he is left exhausted. Reward: Umbral Arms (3-hit construct combo, 12 s). `?arena=citadel` jumps in. Config: `src/game/boss/configs/kazuki.ts`; layout `src/game/arena/citadel.layout.ts`.

Character creator (Phase 08): New Game opens the creator (also Pause → Appearance). Categories on the left, a live rotatable 3D preview in the centre (idle + attack preview, three backdrops), options on the right: body build / height, skin, brows, marks, five clump-hair styles with base + highlight colours, eye shape / iris / highlight / glow, outfit style and colours, accessories on bone sockets, aura colour + particles, plus boss-inspired presets, randomise and JSON export / import. The appearance is saved in the save file and applied to the in-game player; it is cosmetic only. Schema: `src/game/appearance/appearance.ts`; rig application: `src/components/actors/appearanceRig.js`.

Abilities & saving (Phase 07): the arena gate opens a four-slot loadout screen (also in Pause → Loadout; locked during a fight). Keys 1–4 cast loadout abilities inside arenas (on the globe they still select world powers). Starters: Echo Pulse, Spirit Bolt, Guard Ward; defeating Ren Arata permanently unlocks Shadow Step (8 m shadow teleport, 6 s, i-frames on exit). Ability data: `src/game/abilities/abilities.config.ts`. Saves are versioned (`progression/SaveManager.ts`, key `shadowbound-save`, v2) behind a backend interface with localStorage by default and an IndexedDB backend ready; older saves migrate on load.

Rendering (Phase 05): characters use a custom toon material (`src/game/render/toonMaterial.ts`: banded ramp, purple-navy shadow tint, rim light, hair angel ring) with inverted-hull outlines (`outline.ts`). The post stack and quality tiers live in `components/fx/PostStack.jsx` and `game/render/quality.config.ts` (High / Medium default / Low, in Settings, with an AgX / ACES switch). Press F3 for the performance overlay. Open `?lookdev` for the look-dev scene (night arena, Ren Arata, quality / tone-map / pose / view controls).

Camera test target: open the game with `?dummy` (e.g. http://localhost:5174/?dummy) to spawn a pink capsule that drifts and teleports every 4 s: near, far, straight overhead, behind the camera, high to the side. Camera tunables live in `src/game/camera/camera.config.ts`; combat code can call `cameraFx.shake(0..1)` and `cameraFx.fovPunch(degrees, seconds)`.
| E | Interact |
| H | Healing draught |
| Wheel | Zoom (or push / pull a held object). R / V raise or lower it |
| Z / X, arrow keys | Turn the camera |
| Esc / M | Pause menu / map |

## Chapter I walkthrough (spoilers)
1. **Old Shrine Park**: touch the shrine to awaken **Telekinesis**.
2. **Sunken Warehouse**: standing on the plate opens the shutter only while you stand there. Lift a stone block onto the plate with Telekinesis. Inside is the **Fire** shrine. Carry the inner block to the high ledge and use it as a step to reach a chest and a fragment.
3. **Lantern Court**: light the lanterns with Fire in order of stone rings, from 1 to 4.
4. **Mirror Crossing**: burn the thorns covering the sun lamp, then turn the mirrors with E so the beam reaches the receptor. The floor grooves show the path. The caged mirror can only be turned with Telekinesis (right click).
5. **Heartroot Shrine**: all three seals open the Warden's Door. To defeat the **Root Guardian**:
   - Burn its three anchors with Fire.
   - Hurl a Heartstone at it with Telekinesis to crack its bark.
   - Strike the exposed heart.

   It has three phases. Jump over its sweeps and root waves, dodge the spike circles, and use Echo Burst to interrupt its attacks.

Optional content: 5 Ancient Fragments (each gives +1 Echo Point), 5 chests, 6 lore inscriptions, Heartblooms (max HP), Thorn Alley and Canal Falls.

## Architecture
```
src/game/            pure game logic (no React)
  math.js            sphere math, frames on the planet surface
  terrain.js         height function, planet mesh + collider generation
  layout.js          sites, street network, canals, enemy camps, checkpoints
  city.js            deterministic town generator: buildings, poles + wires, street props, overpass
  world.js           mutable world registry (G) shared by systems
  store.js           Zustand store: progression, UI state, save/load
  data.js            powers, upgrades, lore, enemy definitions
  audio.js           procedural SFX + music synthesised into WAV, played via Howler
  fx.js, combat.js, flow.js, input.js
  systems/           player controller, powers, enemies, boss
src/components/      React Three Fiber scene (world, sites, puzzles, arena, actors, fx)
src/ui/              DOM HUD and menus
```
Stack: React, Vite, Three.js, React Three Fiber, Drei, Zustand, Rapier (`@react-three/rapier`), Howler.js and postprocessing (bloom, SMAA). Rendering uses toon materials (`MeshToonMaterial` with a 3-step ramp), crisp shadows and a custom screen-space ink-outline effect (`components/fx/InkOutline.jsx`, depth and normal edges). All art is procedural geometry and all audio is synthesised at runtime, so there are no external assets.

The player uses Rapier's kinematic character controller, with its "up" vector re-aimed at the planet centre every frame. Dynamic objects get radial gravity impulses.

## Expanding
Frost and Blink are already in the HUD and data as sealed powers. New regions plug in as new `SITES` / `CAMPS` in `layout.js` plus site components. The distant Ember, Frost and Void planets are visible in the sky as teasers.
