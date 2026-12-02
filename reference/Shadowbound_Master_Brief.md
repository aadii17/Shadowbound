**SHADOWBOUND**

**OPEN-WORLD ANIME ACTION GAME**

Master Game Design Brief + Claude Code Prompt Pack · v2



*Key visual direction: Boss 05, Shuzan Kagorō, The Drunken Wanderer (REF-05).*

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>PROJECT PURPOSE</strong></p>
<p>A single-player, open-world anime action game built with React + Three.js. The existing globe-shaped world is already built and must be preserved. This brief adds five boss arenas, a character creator, ground and aerial 1v1 combat, weapons, traps, magic abilities, boss AI, progression, and a <strong>stylized AAA visual target</strong> with the rendering, VFX and game-feel standards needed to reach it.</p></td>
</tr>
</tbody>
</table>

*Prepared as a working brief for Claude Code. Owner: Aadarsh Choudhari. Revised 2 December 2026.*

# Contents

*If page numbers show as blank, right-click the table and choose Update Field (Word) or Tools → Update → Update All (LibreOffice).*

# 0. How to Use This Document

This file does two jobs. Sections 1–20 are the design brief: the single source of truth for what the game is. Section 21 is the prompt pack: copy-ready prompts that tell Claude Code how to build it in order.

1.  **Open the existing game repository** in Claude Code (terminal, desktop or VS Code).

2.  **Create a folder** called **docs/design/** in the repo and copy into it: this document exported as PDF or Markdown, plus the seven reference images listed in Section 4, using the exact file names in that table.

3.  **Paste Prompt 0 (Project Context)** into a file named **CLAUDE.md** at the repo root. Claude Code reads it automatically every session, so you never have to repeat the rules.

4.  **Run Prompts 1 → 10 in order**, one per session or milestone. Do not move on until that phase's acceptance criteria (Section 20) pass.

5.  **When a prompt references an image**, attach or @-mention the file from docs/design/ so Claude can actually see it.

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>AUTHORITY ORDER</strong></p>
<p>When sources disagree, follow this order: <strong>(1) this written brief → (2) the reference image index in Section 4 → (3) the text printed on the concept sheets.</strong> Sheet text such as ages, roles or affiliations is placeholder art text and is overridden by this brief.</p></td>
</tr>
</tbody>
</table>

# 1. Project Overview

The player explores an existing globe-shaped world, travels to five boss arenas, prepares a loadout, fights each boss in fully three-dimensional ground and aerial combat, earns that boss's signature ability, and returns to the world.

| **Decision**    | **Confirmed direction**                                                       |
|-----------------|-------------------------------------------------------------------------------|
| Engine          | React + Three.js. React Three Fiber (R3F) where it fits the current project.  |
| World           | Existing globe-shaped open world. Preserve it; do not rebuild it.             |
| Mode            | Single-player only.                                                           |
| Camera          | Third-person with target lock-on and free-camera mode.                        |
| Combat          | Real-time 1v1, free ground movement and full aerial combat.                   |
| Bosses / arenas | Five original bosses, five dedicated arenas.                                  |
| Weapons         | One short-range slot and one long-range slot.                                 |
| Abilities       | Four active ability slots; loadout is changed before fights only.             |
| Progression     | Defeating a boss permanently unlocks its signature ability.                   |
| Visual target   | Stylized anime cel-shaded look at a "AAA polish" quality bar (Section 2).     |
| Platform target | Desktop browser (Chrome/Edge latest), keyboard + mouse first, gamepad second. |

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>NON-NEGOTIABLE PRESERVATION RULE</strong></p>
<p>Inspect the existing repository before making changes. Keep the globe, terrain, world generation, current camera, player controls, interactions and working systems intact. Add new systems around the existing architecture. Do not replace the world or rewrite working code without a stated technical reason.</p></td>
</tr>
</tbody>
</table>

# 2. AAA Visual Target

"AAA-looking" in a browser does not mean photorealism or console-scale content. It means the polish signals players read as high budget: a consistent art style, strong lighting, crisp silhouettes, expressive animation, heavy-feeling hits, layered VFX, clean UI and a stable frame rate. A small game that nails these looks more premium than a large one that doesn't.

## 2.1 Art pillars

| **Pillar**                  | **What it means in practice**                                                                                                                                                                                         |
|-----------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Anime cel-shading, not flat | Two- to three-band ramp shading, hand-tuned shadow color (purple-navy, never grey), rim light, ink outlines. Characters must read like the concept sheets in-engine.                                                  |
| Silhouette first            | Every boss is recognizable as a black silhouette at 30 m: Ren's spiky hair and high collar, Kurohana's hair ornament and sleeves, Kiriko's ears and tail, Kazuki's swept silver hair, Shuzan's gourd and loose robes. |
| Purple as the world's magic | Violet (#6A4CFF family) is reserved for supernatural energy. Each boss adds one secondary accent (wisteria lilac, fox red, construct crimson, sake gold).                                                             |
| Night-lit drama             | Arenas favor moonlight, lanterns and emissive magic over flat daylight. Strong key/fill contrast; volumetric-looking fog via cheap height fog and sprite light shafts.                                                |
| Impact you can feel         | Hit-stop, camera shake, impact frames, sparks and sound on every connected hit. Combat should feel good even with grey boxes.                                                                                         |
| Readable chaos              | VFX may be loud, but boss telegraphs, the player and the lock-on target must stay readable at all times.                                                                                                              |

## 2.2 Rendering pipeline

| **Layer**         | **Technique**                                                                                                                        | **Notes**                                                                                                   |
|-------------------|--------------------------------------------------------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------|
| Character shading | Custom toon material (onBeforeCompile or ShaderMaterial): ramp texture, shadow tint, rim light, specular "angel ring" band on hair   | Face uses an SDF/threshold face-shadow map or flattened normals so shadows don't look dirty.                |
| Outlines          | Inverted-hull outline mesh (scaled along normals, front-face culled), width scaled by camera distance                                | Cheaper and more controllable than post-process edge detection. Vertex-color masks thin lines where needed. |
| Environment       | MeshStandardMaterial or toon variant, baked lightmaps / AO where possible, stylized hand-painted textures                            | Keep environment slightly less saturated than characters so fighters pop.                                   |
| Lighting          | One shadow-casting directional light (moon/sun), hemisphere fill, a few non-shadowed point lights for lanterns                       | Cascaded or tightly fitted shadow camera around the fight; no dynamic shadows from VFX.                     |
| Tone mapping      | AgX or ACES Filmic, sRGB output, per-arena exposure                                                                                  | Set renderer.toneMapping once; never mix tone-mapped and non-tone-mapped UI in 3D.                          |
| Post-processing   | pmndrs/postprocessing: selective bloom, SMAA, vignette, color-grading LUT, chromatic aberration on big hits only                     | Depth of field only in intros, finishers and the victory screen. Each effect has a quality toggle.          |
| VFX               | Sprite-sheet flipbooks, ribbon/trail meshes, scrolling-noise shaders, instanced particles, screen-space distortion for spatial magic | All VFX pooled. Additive blending kept to small screen areas to limit overdraw.                             |
| Sky & atmosphere  | Per-arena skydome with painted gradient, moon, stars, drifting clouds; height fog                                                    | The Wandering Hollow uses a slowly rotating sky to sell "space is wrong here".                              |

## 2.3 Animation and game feel

- **Anime timing:** key poses held 2–4 frames on big attacks ("animating on twos" for anticipation, full rate for the strike). Smear or stretch frames on fast swings.

- **Hit-stop:** 40–60 ms on light hits, 80–120 ms on heavy hits, 150–250 ms on finishers and parries. Freeze both fighters; keep VFX and camera running.

- **Camera response:** short directional shake on impact, slight FOV punch on dashes, dramatic angle on ultimates (brief, skippable, never longer than 2.5 s).

- **Input feel:** input buffer of about 150 ms, coyote time of about 100 ms on jumps, cancel windows defined per attack (Section 11).

- **Locomotion:** blend trees for walk/run/sprint, lean into turns, foot IK or at least foot planting to stop sliding, distinct flight idle/forward/boost poses.

- **Impact frames:** for ultimates and parries, a 1–3 frame high-contrast flash (inverted or monochrome) in the anime style. Provide a photosensitivity setting to disable it.

## 2.4 Quality tiers

| **Tier**         | **Target hardware**           | **Settings**                                                                              |
|------------------|-------------------------------|-------------------------------------------------------------------------------------------|
| High             | Discrete GPU laptop/desktop   | Full post stack, 2048 shadow map, full particles, 1.0 render scale, 60 fps.               |
| Medium (default) | Integrated GPU, recent laptop | Bloom + SMAA only, 1024 shadows, 70% particles, 0.85 render scale, 60 fps target.         |
| Low              | Older laptops                 | No post except tone mapping, blob shadows, 40% particles, 0.7 render scale, 30 fps floor. |

# 3. Reference Library

These are references for techniques and feel. Study how they solve a problem, then solve it in Shadowbound's own style. Never copy their characters, UI art, logos, music, audio or assets.

## 3.1 Game references

| **Reference**               | **Study this**                                                                                      | **Applies to**       |
|-----------------------------|-----------------------------------------------------------------------------------------------------|----------------------|
| Genshin Impact              | Character toon shading, face shadows, hair highlights, how an anime style holds up in an open world | Sections 2, 6        |
| Zenless Zone Zero           | Combat VFX density, hit-stop, perfect-dodge feedback, stylish HUD and menu motion                   | Sections 2.3, 11, 16 |
| Wuthering Waves             | Boss telegraphs in a fast action game, traversal into combat, counter windows                       | Sections 11, 15      |
| Dragon Ball: Sparking! Zero | Aerial 1v1 lock-on camera, keeping both fighters framed in 3D space, high-speed pursuit             | Sections 9, 10       |
| Sekiro: Shadows Die Twice   | Posture/guard-break, deflect timing, boss phases that teach the player                              | Sections 11, 15      |
| Devil May Cry 5             | Combo structure, cancel windows, launcher → aerial juggle flow, weapon switching mid-combo          | Sections 11, 12      |
| Elden Ring                  | Boss phase design, readable but delayed attacks, arena-as-storytelling                              | Sections 8, 15       |
| Guilty Gear Xrd / Strive    | Making 3D look like hand-drawn 2D: limited animation, controlled normals, inked lines               | Section 2.2          |

## 3.2 Technical references

| **Resource**                                                          | **Use it for**                                                            | **Link**                                         |
|-----------------------------------------------------------------------|---------------------------------------------------------------------------|--------------------------------------------------|
| three.js docs & examples                                              | Renderer, materials, AnimationMixer, loaders, shaders                     | threejs.org/docs                                 |
| React Three Fiber                                                     | React renderer for three.js; render loop, events, performance tips        | r3f.docs.pmnd.rs                                 |
| @react-three/drei                                                     | GLTF loading, cameras, instancing, helpers                                | github.com/pmndrs/drei                           |
| Rapier / @react-three/rapier                                          | Character controller, colliders, sensors for hitboxes and traps           | rapier.rs · github.com/pmndrs/react-three-rapier |
| pmndrs/postprocessing                                                 | Bloom, SMAA, LUT, vignette, chromatic aberration                          | github.com/pmndrs/postprocessing                 |
| three-mesh-bvh                                                        | Fast raycasts for camera collision and line-of-sight                      | github.com/gkjohnson/three-mesh-bvh              |
| glTF-Transform                                                        | Compress models (Meshopt/Draco) and textures (KTX2) in the asset pipeline | gltf-transform.dev                               |
| GDC Vault: "Guilty Gear Xrd's Art Style" (Arc System Works, GDC 2015) | The standard talk on anime-style 3D shading and limited animation         | gdcvault.com                                     |

# 4. Reference Image Index

Each approved image has one ID and one job. Save the files under docs/design/ with these exact names so prompts can reference them.

| **ID** | **File name**            | **Shows**                                  | **Used for**                                        |
|--------|--------------------------|--------------------------------------------|-----------------------------------------------------|
| REF-01 | ren_arata_sheet.png      | Ren Arata character sheet                  | Boss 01; base for the creator's default male preset |
| REF-02 | kurohana_ren_sheet.png   | Kurohana Ren character sheet               | Boss 02                                             |
| REF-03 | kiriko_sheet.png         | Kiriko character sheet, including fox form | Boss 03                                             |
| REF-04 | kazuki_araya_sheet.png   | Kazuki Araya character sheet               | Boss 04                                             |
| REF-05 | shuzan_kagoro_sheet.png  | Shuzan Kagorō sheet, abilities and arena   | Boss 05, The Wandering Hollow, overall key visual   |
| REF-06 | ui_character_creator.png | Character-creation screen layout           | Section 6, layout only                              |
| REF-07 | combat_aerial.png        | Aerial anime combat composition            | Sections 9–11, feel and framing only                |

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>IMAGE FIXES IN THIS VERSION</strong></p>
<p>Every boss now shows its own correct sheet (the old version reused one image in several places and swapped Boss 01/02).</p>
<p>Kiriko's cleaned sheet (REF-03) is now included; the "reference needed" placeholder is gone.</p>
<p>An image of an existing franchise character was removed. Franchise names and affiliations were masked from the Kurohana and Kazuki sheets.</p>
<p>Each image now appears once, in the section it belongs to, instead of being repeated in an appendix.</p></td>
</tr>
</tbody>
</table>

# 5. Core Gameplay Loop

1.  Explore the existing globe-shaped world and discover an arena entrance (visible landmark plus world-map marker).

2.  Prepare: character appearance, melee weapon, ranged weapon and a four-slot ability loadout.

3.  Enter the arena: short intro (boss name card, under 6 s, skippable), then the 1v1 begins.

4.  Fight with ground movement, flight, weapons, magic, dodges and the environment.

5.  Win: finisher moment, then the victory screen shows the newly unlocked signature ability.

6.  Return to the same spot in the world, update the loadout, choose the next challenge. On a loss: instant retry or return to world, never a long reload.

**Recommended order:** Ren Arata → Kurohana Ren → Kiriko → Kazuki Araya → Shuzan Kagorō. Shuzan stays locked until the other four are defeated.

# 6. Player Character Creator

Players create an original protagonist from modular parts inspired by the five boss designs. Appearance is cosmetic only and never affects combat stats.



*REF-06: layout reference only. Categories on the left, live 3D preview in the centre, option grid on the right.*

- **Keep the layout:** category list on the left, large rotatable live preview in the centre, thumbnail grid on the right, background/lighting switcher.

- **Make it ours:** Shadowbound typography, purple/ink palette, animated transitions, the character doing an idle pose and a short attack preview. Do not copy that screen's logos, button prompts or branding.

| **Category** | **Options**                                                                                                      |
|--------------|------------------------------------------------------------------------------------------------------------------|
| Body         | Body type, height range and build within animation-safe limits (one shared skeleton).                            |
| Face         | Face shape, brows, eye shape, skin tone, marks (e.g. a mole like Ren's, markings like Kiriko's).                 |
| Hair         | Boss-inspired hairstyles as separate meshes; base color + highlight color; optional hair physics (spring bones). |
| Eyes         | Iris color, highlight style, optional supernatural glow.                                                         |
| Outfit       | Jackets, high collars, robes, haori, armor pieces, trousers, boots; layered, swappable.                          |
| Accessories  | Earrings, belts, masks, charms, gloves, hair ornaments, back items.                                              |
| Aura         | Energy color, idle particles, trail color for dashes and abilities.                                              |

Use modular skinned meshes on one shared skeleton with named attachment sockets (head, hand_R, hand_L, back, hip) so parts swap without breaking animation. Save the appearance as JSON.

# 7. The Five Bosses

These five original characters are the core roster. Keep their silhouettes, palettes, outfits and signature abilities. Each boss uses the same profile layout so it can be turned straight into a config file.

## Boss 01 — Ren Arata



*REF-01: approved visual reference for Ren Arata.*

| **Attribute**        | **Specification**                                                                                                                                                                          |
|----------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Combat identity      | Tactical shadow fighter: patient, defensive, then sudden ambushes. The first boss, who teaches the core rules.                                                                             |
| Visual identity      | Tousled midnight navy-black hair, violet-grey eyes, small mole under the eye, silver ear cuffs, dark high-collar tactical coat with violet trims, fingerless gloves, combat boots, 178 cm. |
| Palette (from sheet) | Hair \#0F1326 · Accent \#6A4CFF · Cloth \#1C1F2E · Secondary \#2D3047 · Skin \#E7D5C6 · Metal \#B8BCC6                                                                                     |
| Ability family       | Shadow Arts: Shadow Step, Shade Clone, Umbral Strike, Shadow Snare; ultimate "Eclipse Fall".                                                                                               |
| AI behaviour         | Observes player patterns, uses cover and spacing, teleports to punish repeated attacks, mixes melee with aerial ambushes.                                                                  |
| Arena                | Forgotten Shrine                                                                                                                                                                           |
| Player reward        | Shadow Step: short-range shadow teleport, about 8 m, 6 s cooldown, i-frames on exit only.                                                                                                  |

## Boss 02 — Kurohana Ren



*REF-02: approved visual reference for Kurohana Ren.*

| **Attribute**   | **Specification**                                                                                                                                                    |
|-----------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Combat identity | Illusionist and battlefield controller: elegant, deceptive, tactical.                                                                                                |
| Visual identity | Dark navy hair in a loose updo with white flower and wisteria hair ornaments, violet eyes, refined layered high-collar outfit with wisteria-pattern sleeves, 164 cm. |
| Palette         | Navy/ink base, wisteria lilac, soft white blossoms, violet magic. Use the swatches on the sheet.                                                                     |
| Ability family  | Wisteria Veil: Wisteria Bind, Petal Volley, Veil Clone, Sensory Blur; ultimate "Hanging Garden".                                                                     |
| AI behaviour    | Creates misleading targets, closes movement lanes with vines, keeps ranged pressure, punishes players who chase illusions.                                           |
| Arena           | Wisteria Garden                                                                                                                                                      |
| Player reward   | Wisteria Bind: roots the target for 1.2 s (0.6 s on bosses in phase 3), 10 s cooldown.                                                                               |

## Boss 03 — Kiriko



*REF-03: approved visual reference for Kiriko.*

| **Attribute**   | **Specification**                                                                                                                                                                                                                              |
|-----------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Combat identity | Fast supernatural trickster: evasive, deceptive, highly mobile.                                                                                                                                                                                |
| Visual identity | Fox-eared humanoid with silver-lavender hair fading to violet, half-up ponytail with tassels, violet eyes, red markings on face and back, one large tail with a violet tip, dark layered outfit. Has a full white spirit-fox form (see sheet). |
| Palette         | Lavender-white hair and fur, violet tips, crimson markings, near-black outfit. Use the swatches on the sheet.                                                                                                                                  |
| Ability family  | Fox Shadow: Spirit Pounce, Foxfire Orb, Phantom Pack, False Trail; ultimate "Hundred-Tail Illusion" (brief spirit-fox form).                                                                                                                   |
| AI behaviour    | Rapidly changes distance, spawns decoys, uses curved aerial approaches, makes the player identify the real target (the real Kiriko has a faint red rim light).                                                                                 |
| Arena           | Spiritwood                                                                                                                                                                                                                                     |
| Player reward   | Foxfire Dash: curved spirit dash that leaves a foxfire orb, 7 s cooldown.                                                                                                                                                                      |

## Boss 04 — Kazuki Araya



*REF-04: approved visual reference for Kazuki Araya.*

| **Attribute**   | **Specification**                                                                                                                                           |
|-----------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Combat identity | Aggressive shadow-construct fighter: relentless pressure, heavy attacks, battlefield control.                                                               |
| Visual identity | Swept silver-white hair, red-brown eyes, sharp expression, long dark tactical coat with restrained crimson accents, ring, chain charm and talisman, 178 cm. |
| Palette         | Near-black coat, silver hair, crimson accent, violet construct energy. Use the swatches on the sheet.                                                       |
| Ability family  | Umbral Veil: Umbral Arms, Shadow Bind, Veil Step, Crescent Construct; ultimate "Silent Dusk" (domain that dims the arena).                                  |
| AI behaviour    | Closes distance aggressively, chains melee into ranged constructs, uses binding attacks, punishes repeated dodges in the same direction.                    |
| Arena           | Umbral Citadel                                                                                                                                              |
| Player reward   | Umbral Arms: summons shadow arms for a 3-hit construct combo, 12 s cooldown.                                                                                |

## Boss 05 — Shuzan Kagorō, The Drunken Wanderer



*REF-05: approved visual reference for Shuzan Kagorō, The Drunken Wanderer.*

| **Attribute**        | **Specification**                                                                                                                                                                                                                                                                                                                                                                      |
|----------------------|----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Combat identity      | Final boss and master of spatial movement: playful, unreadable, technically brilliant, very hard.                                                                                                                                                                                                                                                                                      |
| Visual identity      | Long messy silver-white hair, violet eyes, facial scars, relaxed amused expression, loose layered traditional robes with purple patterns, charms, spirit-infused curved blade, enchanted sake gourd, 182 cm.                                                                                                                                                                           |
| Palette (from sheet) | Ink black, imperial purple, wisteria, bone white, sake beige, antique gold, crimson accent.                                                                                                                                                                                                                                                                                            |
| Signature moves      | **Mirage Step:** instant short teleport leaving fake afterimages. **Drunken Vortex:** distortion field that swaps marked positions. **Kagorō's Pour:** mist that slows and blurs (cues stay readable). **Infinite Relocation:** multi-directional teleport chain with clear tells and a punishable end. **The Last Toast:** ultimate that reshapes the arena into an escape challenge. |
| AI behaviour         | Reacts to player attack timing, relocates to blind spots, uses decoys, changes height, varies teleport rhythm, sips from the gourd as a readable "buff incoming" tell.                                                                                                                                                                                                                 |
| Arena                | The Wandering Hollow                                                                                                                                                                                                                                                                                                                                                                   |
| Player reward        | Spatial Drunkenness: limited teleport/reposition, about 12 m, 2 charges, 14 s recharge, energy cost.                                                                                                                                                                                                                                                                                   |

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>FINAL-BOSS BALANCE</strong></p>
<p>Shuzan should feel almost unbeatable, never literally impossible. Every teleport has a tell (sound cue plus a shimmer at the destination 0.25–0.4 s before arrival), consistent rules, and a recovery window. Players learn to predict his destination, bait a relocation, reacquire lock-on and punish him after major techniques.</p></td>
</tr>
</tbody>
</table>

# 8. The Five Arenas

| **Arena**            | **Boss**      | **Environment & gameplay**                                                                               | **Lighting mood**                                  |
|----------------------|---------------|----------------------------------------------------------------------------------------------------------|----------------------------------------------------|
| Forgotten Shrine     | Ren Arata     | Broken torii gates, temple rooftops, old cedars, pillars, hidden passages, shadow cover, vertical routes | Cold moonlight, blue-violet shadows, drifting dust |
| Wisteria Garden      | Kurohana Ren  | Wisteria trees, blossom paths, narrow bridges, vine-covered structures, floating platforms, koi pond     | Moonlit lilac, falling petals, soft bloom          |
| Spiritwood           | Kiriko        | Misty forest, spirit lanterns, torii gates, raised roots, clear flight corridors, hidden paths           | Heavy fog, foxfire glows, lantern pools of light   |
| Umbral Citadel       | Kazuki Araya  | Ruined fortress, broken walls, dark corridors, raised platforms, destructible cover, shadow pockets      | Low red-violet key, deep blacks, embers            |
| The Wandering Hollow | Shuzan Kagorō | Floating islands, spatial portals, torii gates, waterfalls, lanterns, shifting routes, giant moon        | Huge purple moon, waterfall mist, rotating sky     |

- Each arena has a large ground zone plus at least 40 m of usable vertical space for flight.

- Cover, line-of-sight breaks, optional routes, hazards and clearly visible soft boundaries (no invisible walls without a visual cue).

- Arena-specific lighting, particles, ambient audio and music stems.

- No camera-trapping corners or reachable spots the boss AI cannot path to.

- Load arenas on demand; unload or drop to low detail when returning to the world.

# 9. Ground and Aerial Movement

The player and every boss support ground movement and full 3D flight. Use one shared movement framework with per-character tuning (speed, acceleration, turn rate, flight energy).



*REF-07: target feel for aerial combat. Speed, height, dramatic perspective, energy projectiles, clear separation between fighters.*

| **Ground mode**        | **Flight mode**              |
|------------------------|------------------------------|
| Walk, run, sprint      | Hover and directional flight |
| Jump and double jump   | Ascend and descend           |
| Ground dodge / roll    | Aerial dash / evasive burst  |
| Ground combos          | Aerial combos                |
| Guard and counter      | Aerial guard and counter     |
| Ground-to-air launcher | Aerial chase and ground slam |

| **Input (rebindable)**              | **Action**                              |
|-------------------------------------|-----------------------------------------|
| WASD                                | Move                                    |
| Mouse                               | Camera                                  |
| Space                               | Jump; ascend while flying               |
| Ctrl                                | Descend while flying                    |
| Shift                               | Sprint on ground; aerial dash in flight |
| F (tap)                             | Enter / exit flight                     |
| Middle mouse / Q                    | Lock-on toggle; scroll to switch target |
| LMB / RMB                           | Light / heavy attack                    |
| E                                   | Ranged attack                           |
| Alt or C                            | Guard                                   |
| Space during attack / dedicated key | Dodge                                   |
| 1–4                                 | Ability slots                           |
| R                                   | Ultimate (when charged)                 |
| Tab                                 | Swap weapon                             |

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>FLIGHT FEEL</strong></p>
<p>Use acceleration, deceleration, turning response and soft vertical damping; no instant velocity changes. Flight is responsive but has enough inertia to make aerial positioning matter. Flight energy regenerates on the ground or under clearly defined conditions.</p></td>
</tr>
</tbody>
</table>

# 10. Third-Person Camera and Lock-On

- **Free camera:** mouse orbit, smooth follow, adjustable zoom, collision via spherecast so it never clips through walls.

- **Lock-on camera:** keeps player and boss framed, tracks vertical separation, smoothly rotates during flight; widens FOV slightly at long range.

- **Reacquisition:** recovers the target after teleports, occlusion or loss of sight; an off-screen indicator points to the boss.

- **Smoothing:** damped interpolation; never snap instantly to the target.

- **Release:** clean blend back to free camera when lock-on is released or the target is defeated.

- **Comfort:** no sudden inversion when the boss passes directly overhead; settings for shake intensity and camera speed.

# 11. Combat System

| **Mechanic**    | **Expected behaviour**                                                                       |
|-----------------|----------------------------------------------------------------------------------------------|
| Light attack    | Fast 3–5 hit chain with combo windows.                                                       |
| Heavy attack    | Slower, high impact, commits the player, longer recovery, breaks guard faster.               |
| Guard           | Reduces damage and fills a guard/posture meter; a full meter causes guard break and stagger. |
| Perfect dodge   | Dodge in the last ~150 ms before a hit: brief slow-motion and a counter window.              |
| Parry / counter | Guard pressed in the last ~120 ms: deflect spark, boss posture damage, counter opportunity.  |
| Launcher        | Sends the opponent airborne and opens an aerial combo.                                       |
| Aerial combo    | Combo continues while both fighters are airborne; gravity scaling prevents infinite juggles. |
| Ground slam     | Dive or knock the opponent into the ground with a shockwave.                                 |
| Ranged attack   | Projectile or beam with range, travel time and counterplay.                                  |
| Ultimate        | Signature move with a readable telegraph and a charge meter.                                 |

Every attack is data-defined: startup, active and recovery frames; hitbox/hurtbox shapes; damage; posture damage; knockback; hit reaction; hit-stop; cancel windows; interrupt rules; VFX and SFX IDs. Drive timing from animation events or a frame-timed system, never from setTimeout.

# 12. Weapon System

| **Slot**    | **Options**                                                 | **Role**                                                   |
|-------------|-------------------------------------------------------------|------------------------------------------------------------|
| Short-range | Katana, dual blades, gauntlets, spear                       | Close-range combos, pressure, parries, launchers           |
| Long-range  | Energy bow, magical firearm, throwing blades, energy cannon | Projectile pressure, zoning, aerial harassment, interrupts |

- Weapon swap mid-combat with a short animated transition; a swap-cancel into the other weapon's opener rewards skilled play.

- Each weapon has its own timing, reach, damage, projectile speed, combo data, trail VFX and sound set.

- Weapons share attachment sockets and compatible animation sets.

- No universally best weapon: each has a matchup or tactical role.

# 13. Environmental Traps and Arena Tactics

- Ground seals that trigger when an opponent enters the area.

- Explosive energy seals with a visible warning and a short fuse.

- Temporary barriers that block movement or projectiles.

- Projectile traps and arena hazards with clear telegraphs.

- Cover that breaks line of sight for hiding and repositioning.

- Destructible objects where practical, within physics and performance budgets.

- Both player and bosses can use positioning and traps tactically.

# 14. Ability System and Boss Rewards

Defeating a boss permanently unlocks its signature ability (stored in save data). The player equips four abilities before entering an arena; the loadout is locked during a fight in the first version.

| **Boss**      | **Ability family** | **Unlock**                                       |
|---------------|--------------------|--------------------------------------------------|
| Ren Arata     | Shadow Arts        | Shadow Step: short-range shadow teleport         |
| Kurohana Ren  | Wisteria Veil      | Wisteria Bind: brief root/slow                   |
| Kiriko        | Fox Shadow         | Foxfire Dash: spirit dash + orb                  |
| Kazuki Araya  | Umbral Veil        | Umbral Arms: shadow construct combo              |
| Shuzan Kagorō | Drunken Space Arts | Spatial Drunkenness: limited teleport/reposition |

Every ability config includes: id, displayName, description, icon, damage and damageType, range and targeting, cooldown, energyCost, animation and VFX IDs, startup/active/recovery timing, unlockCondition and optional upgrade data. Also give the player 2–3 starter abilities so all four slots are usable before the first boss.

# 15. Boss AI and Encounter Phases

Build a reusable finite state machine (or utility-AI layer on top of one). All bosses share the core states but have their own attack selection, movement tuning and signature mechanics.

| **State**          | **Purpose**                                                                          |
|--------------------|--------------------------------------------------------------------------------------|
| Idle / Observe     | Read player position, distance, mode and recent actions.                             |
| Approach           | Close distance by ground, flight or boss-specific mobility.                          |
| Ground Combat      | Pick melee, guard, dodge, ranged or trap actions.                                    |
| Aerial Combat      | Chase, hover, evade, launch, dive, aerial abilities.                                 |
| Defensive          | Block, evade, reposition or interrupt player pressure.                               |
| Special Attack     | Signature move with a readable telegraph.                                            |
| Stagger / Recovery | Punish window after selected attacks, parries or posture break.                      |
| Phase Transition   | New patterns and arena changes at health thresholds (short, invulnerable, dramatic). |
| Defeat             | Defeat sequence, reward, progression update.                                         |

- **Phase 1 (100–66%):** core patterns; teaches the boss's rhythm.

- **Phase 2 (66–33%):** advanced attacks, aerial pressure, signature mechanics.

- **Phase 3 (33–0%):** ultimate, more aggressive decisions, arena interactions.

- No random attack spam: use cooldowns, telegraphs, recovery windows, an attack token/aggression budget, and "don't repeat the same move 3 times" rules. Difficulty comes from readable patterns, never unavoidable damage.

# 16. User Interface and HUD

UI direction: clean, angular, ink-and-violet, with fast motion (100–250 ms eased transitions), layered panels and kanji accents used as decoration only. HUD is minimal during combat and fades when out of combat.

- Player health, energy/flight meter, posture meter, ultimate charge.

- Boss health bar with phase notches, boss name and title (e.g. "Shuzan Kagorō, The Drunken Wanderer").

- Four ability slots with radial cooldowns and energy feedback; weapon indicators.

- Lock-on reticle, off-screen target arrow, status effect icons, damage numbers (toggleable).

- Pre-fight loadout screen; character creator (Section 6); world map arena markers.

- Boss intro name card and victory screen showing the unlocked ability with a short preview clip.

- Settings: graphics tier, key rebinding, camera, audio, subtitles, colorblind-safe telegraph colors, impact-flash toggle.

# 17. Audio

- Layered hit sounds (transient + body + tail) chosen by weapon and hit strength; pitch variation to avoid repetition.

- Every boss telegraph has a distinct sound cue so attacks can be read by ear.

- Per-arena ambience and a music track with intensity stems that rise with the boss phase.

- Use Web Audio (or Howler.js) with pooled sources; positional audio for the boss. Only licensed or original audio.

# 18. Technical Stack and Integration

| **Area**  | **Approach**                                                                                                  |
|-----------|---------------------------------------------------------------------------------------------------------------|
| Rendering | Existing three.js renderer; R3F if already used or clearly beneficial.                                        |
| Helpers   | Drei for loaders, cameras, instancing.                                                                        |
| Physics   | Rapier: kinematic character controller, arena colliders, sensor colliders for hitboxes and traps.             |
| Assets    | GLB/glTF compressed with glTF-Transform (Meshopt geometry, KTX2 textures). VRM only if the pipeline needs it. |
| Animation | AnimationMixer with named clips, crossfades, additive hit reactions, animation events for hit frames.         |
| Post FX   | pmndrs/postprocessing (Section 2.2).                                                                          |
| AI        | Custom FSM with data-driven attack definitions.                                                               |
| Camera    | Custom third-person and lock-on controller; three-mesh-bvh for fast collision raycasts.                       |
| State     | Zustand (or the repo's existing store) for game state, kept outside React render loops.                       |
| Data      | JSON or TypeScript config for bosses, abilities, weapons, arenas, VFX.                                        |
| Saving    | localStorage for the prototype; IndexedDB when save data grows. Versioned save schema.                        |

**Suggested structure (adapt to the repo, do not force moves):**

**Folder layout**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>src/game/</p>
<p>world/ ExistingWorld, ArenaManager, ArenaPortal</p>
<p>player/ PlayerController, MovementController, FlightController</p>
<p>camera/ ThirdPersonCamera, LockOnController</p>
<p>combat/ CombatManager, HitboxSystem, ComboSystem, DodgeSystem, HitStop</p>
<p>weapons/ MeleeWeapon, RangedWeapon, weapons.config.ts</p>
<p>abilities/ AbilityManager, AbilityRegistry, abilities.config.ts</p>
<p>bosses/ BossAI, BossStateMachine, configs/{ren,kurohana,kiriko,kazuki,shuzan}.ts</p>
<p>rendering/ ToonMaterial, OutlineMesh, PostFX, QualityTiers</p>
<p>vfx/ VFXPool, Flipbook, Trail, ShockwaveShader</p>
<p>audio/ AudioManager, sfx.config.ts</p>
<p>progression/ AbilityUnlocks, LoadoutManager, SaveManager</p>
<p>ui/ CombatHUD, BossHealthBar, AbilityLoadout, CharacterCreator</p></td>
</tr>
</tbody>
</table>

# 19. Performance Budgets

| **Budget (Medium tier, in an arena)** | **Target**                                               |
|---------------------------------------|----------------------------------------------------------|
| Frame time                            | ≤ 16.6 ms (60 fps); never below 30 fps on Low            |
| Draw calls                            | ≤ 250                                                    |
| Triangles on screen                   | ≤ 1.5 M                                                  |
| Hero character                        | ≤ 60k tris, ≤ 4 materials, 2k textures (1k on Low)       |
| Boss + player textures                | ≤ 64 MB GPU combined                                     |
| Arena load time                       | ≤ 5 s on broadband, with a styled loading screen         |
| JS heap                               | Stable over a 10-minute fight (no leaks between retries) |

- Never load all five bosses and arenas at once; load on demand and dispose on exit.

- LOD for characters and world props; reduced animation updates off-screen.

- Pool projectiles, particles and decals; instance foliage and repeated props.

- Collision shapes far simpler than render meshes.

- Limit dynamic lights and transparent overdraw.

- Ship a debug overlay (fps, draw calls, triangles, memory) toggled with F3, and profile on the real target laptop.

# 20. Development Roadmap

| **Phase**                  | **Deliverable**                                                | **Acceptance criteria**                                     |
|----------------------------|----------------------------------------------------------------|-------------------------------------------------------------|
| 01 Audit                   | Map repo, scene graph, player, camera, assets, physics         | Written architecture map; zero code changed                 |
| 02 Movement & flight       | Ground movement, jumps, flight, landing                        | Smooth 3D movement, working collisions, world untouched     |
| 03 Camera & lock-on        | Third-person camera, collision, aerial tracking                | Player and target readable, no snapping or clipping         |
| 04 Combat foundation       | Hitboxes, attacks, guard, dodge, combos, weapon swap, hit-stop | A training dummy can be fought and feels punchy             |
| 05 Look-dev pass           | Toon shader, outlines, post stack, quality tiers, one VFX set  | Grey-box arena + one character matches the Section 2 target |
| 06 Boss vertical slice     | Forgotten Shrine + Ren Arata, 3 phases, win/lose/return        | Complete fight start to finish                              |
| 07 Abilities & progression | Unlocks, four-slot loadout, saving                             | Reward persists after reload                                |
| 08 Character creator       | Modular parts, preview, saving                                 | Create, save and play a character without rig breaks        |
| 09 Remaining bosses        | Four more bosses and arenas from shared systems                | Each has unique attacks, arena and reward                   |
| 10 Polish & optimization   | HUD, VFX, audio, LOD, profiling, bug fixes                     | Meets Section 19 budgets; full loop stable                  |

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>FIRST PLAYABLE MILESTONE</strong></p>
<p>Existing world + one connected arena + player with ground/flight movement + lock-on camera + one melee and one ranged weapon + four ability slots + Ren Arata with three phases + toon look-dev + victory reward + return to world. Expand only once this slice is solid.</p></td>
</tr>
</tbody>
</table>

# 21. Claude Code Prompt Pack

Copy each block exactly. Prompt 0 goes in CLAUDE.md once. Prompts 1–10 are run one at a time; each ends by asking Claude to stop and report, so you stay in control.

**PROMPT 0 — Project context (save as CLAUDE.md at the repo root)**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p># SHADOWBOUND — Project Context</p>
<p>You are a senior gameplay engineer and technical artist working on SHADOWBOUND,</p>
<p>a single-player, open-world anime action game built with React + Three.js</p>
<p>(React Three Fiber where the repo already uses it).</p>
<p>Design source of truth: docs/design/Shadowbound_Master_Brief.pdf (or .md).</p>
<p>Reference images live in docs/design/ (REF-01 … REF-07, see brief Section 4).</p>
<p>Authority order: written brief &gt; reference image index &gt; text printed on sheets.</p>
<p>## Hard rules</p>
<p>- The globe-shaped world already exists. NEVER rebuild, replace or restructure it.</p>
<p>Keep its terrain, generation, camera, controls and interactions working.</p>
<p>- Audit before editing. Prefer adding new modules over rewriting working code.</p>
<p>If a rewrite is truly needed, explain why and wait for approval.</p>
<p>- One phase at a time. At the end of each phase: run the game, list changed files,</p>
<p>explain how to test, and STOP for review.</p>
<p>- Everything tunable lives in config files (bosses, abilities, weapons, arenas, VFX).</p>
<p>- Never invent final assets. Use clearly named placeholders (grey-box meshes,</p>
<p>capsule characters) and list what real assets are needed.</p>
<p>- Use only original Shadowbound names, designs and branding. Do not use names,</p>
<p>logos, UI art or assets from other games or anime.</p>
<p>- Performance: meet brief Section 19 budgets; pool, instance, load on demand, dispose.</p>
<p>- Code: TypeScript where the repo supports it, small focused modules, no setTimeout</p>
<p>for gameplay timing (use the frame loop / animation events), no new heavy</p>
<p>dependencies without saying why.</p>
<p>## Game summary</p>
<p>- Third-person camera + lock-on. Full 3D ground AND aerial 1v1 combat.</p>
<p>- Player: 1 melee slot, 1 ranged slot, 4 ability slots (loadout locked during fights).</p>
<p>- 5 bosses / 5 arenas; each boss defeat permanently unlocks its signature ability.</p>
<p>1 Ren Arata (Shadow Arts) — Forgotten Shrine</p>
<p>2 Kurohana Ren (Wisteria Veil) — Wisteria Garden</p>
<p>3 Kiriko (Fox Shadow) — Spiritwood</p>
<p>4 Kazuki Araya (Umbral Veil) — Umbral Citadel</p>
<p>5 Shuzan Kagoro (Drunken Space Arts, final boss) — The Wandering Hollow</p>
<p>- Visual target: stylized anime cel-shading at "AAA polish": ramp toon shading,</p>
<p>inverted-hull outlines, rim light, selective bloom, AgX/ACES tone mapping,</p>
<p>hit-stop, camera shake, layered VFX, 60 fps on the Medium tier.</p></td>
</tr>
</tbody>
</table>

**PROMPT 1 — Repository audit (no code changes)**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Read CLAUDE.md and docs/design/ first.</p>
<p>Audit this repository WITHOUT changing any files. Produce docs/design/AUDIT.md with:</p>
<p>1. Tech stack and versions (React, three, R3F, drei, physics, state, bundler).</p>
<p>2. How the globe world is built, rendered and updated (files + key functions).</p>
<p>3. Current player, input, camera, animation, model-loading and physics systems.</p>
<p>4. Render loop, performance characteristics and anything that looks fragile.</p>
<p>5. Exactly where new systems should plug in (arenas, combat, bosses, UI)</p>
<p>without touching the world, with a proposed folder layout (brief Section 18).</p>
<p>6. A risk list and the list of files you expect to add or change in Phase 2.</p>
<p>Then stop and wait for my review.</p></td>
</tr>
</tbody>
</table>

**PROMPT 2 — Movement & flight**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 02 from the brief (Sections 9 and 20).</p>
<p>- Shared MovementController with per-character tuning config.</p>
<p>- Ground: walk, run, sprint, jump, double jump, dodge roll, coyote time, input buffer.</p>
<p>- Flight: toggle, hover, ascend/descend, aerial dash, acceleration + damping, energy</p>
<p>that regenerates on the ground. Smooth landing transition.</p>
<p>- Rebindable input map (brief Section 9 table) plus gamepad support if trivial.</p>
<p>- Use capsule placeholders + existing animations where available.</p>
<p>Do not modify world generation. Show me how to test, list changed files, stop.</p></td>
</tr>
</tbody>
</table>

**PROMPT 3 — Camera & lock-on**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 03 (brief Section 10).</p>
<p>- Third-person orbit camera with zoom, damping and spherecast collision</p>
<p>(three-mesh-bvh if useful).</p>
<p>- Lock-on: frame player + target in 3D including large height differences,</p>
<p>target switching, off-screen indicator, reacquire after teleport/occlusion,</p>
<p>smooth release to free camera, no inversion when the target passes overhead.</p>
<p>- Camera shake + FOV punch API for later combat use; settings for intensity.</p>
<p>Test with a moving dummy that teleports every few seconds. Stop when done.</p></td>
</tr>
</tbody>
</table>

**PROMPT 4 — Combat foundation & game feel**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 04 (brief Sections 11, 12, 2.3).</p>
<p>- Data-driven attack definitions: startup/active/recovery frames, hitbox shapes,</p>
<p>damage, posture damage, knockback, hit reaction, hit-stop, cancel windows, VFX/SFX ids.</p>
<p>- Light/heavy chains, launcher, aerial combo with gravity scaling, ground slam,</p>
<p>guard + posture meter, perfect dodge (slow-mo + counter window), parry.</p>
<p>- Melee and ranged weapon slots with swap; one katana and one energy bow config.</p>
<p>- HitStop system, camera shake on hit, placeholder spark VFX and sounds.</p>
<p>- A training dummy with health/posture and a debug view of hitboxes (toggle).</p>
<p>Goal: combat feels punchy even in grey-box. Stop and report.</p></td>
</tr>
</tbody>
</table>

**PROMPT 5 — Look-dev: AAA stylized rendering**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 05 (brief Section 2). Use REF-01 (ren_arata_sheet.png) and</p>
<p>REF-05 (shuzan_kagoro_sheet.png) as the visual targets.</p>
<p>- ToonMaterial: ramp shading (2–3 bands), tinted shadow color, rim light,</p>
<p>hair specular band, emissive support; works with skinned meshes.</p>
<p>- Inverted-hull outlines with distance-scaled width.</p>
<p>- Post stack with pmndrs/postprocessing: AgX or ACES tone mapping, selective bloom,</p>
<p>SMAA, vignette, LUT color grade; chromatic aberration only on big hits.</p>
<p>- QualityTiers (High/Medium/Low) per brief Section 2.4 with a settings toggle,</p>
<p>plus an F3 debug overlay (fps, draw calls, triangles, memory).</p>
<p>- One sample VFX set: slash trail, hit spark flipbook, shockwave shader.</p>
<p>Build a grey-box arena look-dev scene with one character. Screenshot it,</p>
<p>compare against the references, list what is off, and stop.</p></td>
</tr>
</tbody>
</table>

**PROMPT 6 — Boss vertical slice: Ren Arata**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 06 (brief Sections 7 Boss 01, 8, 15). Reference: REF-01.</p>
<p>- ArenaManager: enter Forgotten Shrine from the world, load on demand,</p>
<p>return the player to the same world spot afterwards, dispose resources.</p>
<p>- Grey-box Forgotten Shrine with cover, rooftops and vertical routes per Section 8.</p>
<p>- Reusable BossStateMachine + configs/ren.ts: Shadow Step, Shade Clone,</p>
<p>Umbral Strike, Shadow Snare, ultimate Eclipse Fall; 3 phases at 66% / 33%.</p>
<p>- Telegraphs (visual + audio placeholder), recovery windows, aggression budget,</p>
<p>no repeating the same move 3 times in a row.</p>
<p>- Boss intro card, boss health bar with phase notches, win/lose flow, instant retry.</p>
<p>Make the full fight playable end-to-end, then stop with a tuning-notes list.</p></td>
</tr>
</tbody>
</table>

**PROMPT 7 — Abilities, loadout & saving**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 07 (brief Section 14).</p>
<p>- AbilityRegistry with the full config schema; 3 starter abilities.</p>
<p>- Four-slot loadout screen before arena entry; loadout locked in fights.</p>
<p>- Defeating Ren unlocks Shadow Step permanently; versioned save in localStorage</p>
<p>behind a SaveManager interface (IndexedDB-ready).</p>
<p>- Victory screen showing the unlocked ability with a short looping preview.</p>
<p>Verify the unlock survives a page reload. Stop and report.</p></td>
</tr>
</tbody>
</table>

**PROMPT 8 — Character creator**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 08 (brief Section 6). Layout reference: REF-06</p>
<p>(ui_character_creator.png), layout only, with Shadowbound's own visual style.</p>
<p>- Categories left, live rotatable 3D preview centre, thumbnail grid right,</p>
<p>background/lighting switcher, idle + attack preview animation.</p>
<p>- Modular parts on one shared skeleton with sockets; hair base + highlight colors,</p>
<p>eye color, aura color; cosmetic only.</p>
<p>- Save appearance JSON; apply it to the in-game player.</p>
<p>Use placeholder parts where real meshes are missing and list the assets needed.</p></td>
</tr>
</tbody>
</table>

**PROMPT 9 — Remaining bosses (run once per boss)**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Add Boss [NUMBER] — [NAME] using the shared systems (brief Section 7 and 8).</p>
<p>Visual reference: [REF-ID / file name].</p>
<p>- New config file only for behaviour; reuse BossStateMachine.</p>
<p>- Implement its ability family, ultimate, AI behaviour notes, arena and reward</p>
<p>exactly as written in the brief. Arena lighting per the Section 8 mood column.</p>
<p>- For Shuzan Kagoro: every teleport shows a destination shimmer + sound</p>
<p>0.25–0.4 s before arrival, and Infinite Relocation ends in a punishable recovery.</p>
<p>Playtest all 3 phases, report tuning values, stop.</p></td>
</tr>
</tbody>
</table>

**PROMPT 10 — Polish & optimization**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Implement Phase 10 (brief Sections 16, 17, 19).</p>
<p>- Finish the HUD and settings (rebinding, camera, audio, subtitles,</p>
<p>colorblind-safe telegraphs, impact-flash toggle).</p>
<p>- Audio manager with layered hit sounds, boss telegraph cues, phase music stems.</p>
<p>- Profile every arena on the Medium tier against Section 19 budgets; fix the worst</p>
<p>offenders (draw calls, overdraw, leaks between retries).</p>
<p>Produce docs/design/PERF_REPORT.md with before/after numbers. Stop.</p></td>
</tr>
</tbody>
</table>

## 21.1 Asset-creation prompt (Spline, Meshy, Tripo or similar)

Use this per character when generating or modeling 3D base meshes from the sheets. Attach the matching REF image.

**ASSET PROMPT — character base mesh**

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p>Create a game-ready 3D character from the attached turnaround sheet: [CHARACTER NAME].</p>
<p>Style: anime cel-shaded, clean stylized topology, flat-colour textures that will be</p>
<p>shaded by a toon ramp in-engine (no baked lighting, no realistic skin pores).</p>
<p>Pose: A-pose, arms ~45°, neutral face, closed mouth.</p>
<p>Proportions: match the sheet, height [HEIGHT] cm.</p>
<p>Keep separate meshes for: body, head, hair, outfit layers, accessories, weapon.</p>
<p>Target: under 60k triangles total, at most 4 materials, 2048 px textures.</p>
<p>Preserve the exact silhouette, hairstyle, outfit layers and palette from the sheet.</p>
<p>Export: GLB, Y-up, metres, applied transforms, origin at the feet.</p></td>
</tr>
</tbody>
</table>

# 22. Asset, Licensing and Originality Notes

- Concept sheets are visual guidance only; they are not rigged, game-ready models.

- Use only Shadowbound's own names, designs and branding in the game, prompts, UI and marketing.

- Some sheets were generated in an existing anime's style and carried its name. Those labels are masked here. Before any public release, check that no character is close enough to an existing franchise character to cause confusion. **Ren Arata** in particular shares hair, collar and shadow-wolf cues with a well-known character, so consider giving him a more distinct silhouette or shadow motif.

- Check licenses for every external model, texture, animation (e.g. Mixamo terms), sound, font and code library.

- Keep boss, arena and ability data editable so balance changes never require rewriting core systems.

<table>
<colgroup>
<col style="width: 100%" />
</colgroup>
<tbody>
<tr class="odd">
<td><p><strong>SUCCESS CRITERION</strong></p>
<p>A player can enter the existing world, customize their character, choose a melee weapon, ranged weapon and four abilities, travel to an arena, fight a boss in responsive ground-and-air combat that looks and feels polished, defeat it, permanently unlock its signature ability, save, and return to the same world with all existing world features intact.</p></td>
</tr>
</tbody>
</table>
