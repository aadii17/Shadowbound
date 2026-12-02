# SHADOWBOUND — Project Context

You are a senior gameplay engineer and technical artist working on SHADOWBOUND,
a single-player, open-world anime action game built with React + Three.js
(React Three Fiber where the repo already uses it).

Design source of truth: docs/design/Shadowbound_Master_Brief.pdf (or .md).
Reference images live in docs/design/ (REF-01 … REF-07, see brief Section 4).
Authority order: written brief > reference image index > text printed on sheets.

## Hard rules
- The globe-shaped world already exists. NEVER rebuild, replace or restructure it.
  Keep its terrain, generation, camera, controls and interactions working.
- Audit before editing. Prefer adding new modules over rewriting working code.
  If a rewrite is truly needed, explain why and wait for approval.
- One phase at a time. At the end of each phase: run the game, list changed files,
  explain how to test, and STOP for review.
- Everything tunable lives in config files (bosses, abilities, weapons, arenas, VFX).
- Never invent final assets. Use clearly named placeholders (grey-box meshes,
  capsule characters) and list what real assets are needed.
- Use only original Shadowbound names, designs and branding. Do not use names,
  logos, UI art or assets from other games or anime.
- Performance: meet brief Section 19 budgets; pool, instance, load on demand, dispose.
- Code: TypeScript where the repo supports it, small focused modules, no setTimeout
  for gameplay timing (use the frame loop / animation events), no new heavy
  dependencies without saying why.

## Game summary
- Third-person camera + lock-on. Full 3D ground AND aerial 1v1 combat.
- Player: 1 melee slot, 1 ranged slot, 4 ability slots (loadout locked during fights).
- 5 bosses / 5 arenas; each boss defeat permanently unlocks its signature ability.
  1 Ren Arata (Shadow Arts) — Forgotten Shrine
  2 Kurohana Ren (Wisteria Veil) — Wisteria Garden
  3 Kiriko (Fox Shadow) — Spiritwood
  4 Kazuki Araya (Umbral Veil) — Umbral Citadel
  5 Shuzan Kagoro (Drunken Space Arts, final boss) — The Wandering Hollow
- Visual target: stylized anime cel-shading at "AAA polish": ramp toon shading,
  inverted-hull outlines, rim light, selective bloom, AgX/ACES tone mapping,
  hit-stop, camera shake, layered VFX, 60 fps on the Medium tier.
