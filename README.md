# JS13kGame — VOID RUNNER

A complete HTML5 shooter that fits in a **7,566-byte zip** (57% of the 13 KB budget).

- **No external assets** — everything is one `index.html`
- **Procedural graphics** — 8 visual themes, one per level: each repaints the nebula (radial gradients + per-pixel noise), star tint, enemy palette, and UI accent
- **Synthesized audio** — all SFX (laser, explosions, hits, powerups, boss alarm, boss laser charge) plus a procedural 132 BPM music sequencer, all Web Audio API
- **8 levels, 8 enemy types**: drifters, divers, weavers, proximity mines, aimed turrets, orbiting orbs, 5-way-spread tanks, and splitters that burst into divers on death
- **Two boss fights**: SENTINEL (mid-boss, hexagon, aimed spreads + rings + mine drops) and VOID CROWN (final boss, 4 phases: 5-way spreads → twin spiral arms + drone spawns → telegraphed laser sweep + rings → desperation with mines)
- **Difficulty curve** — a per-level scalar scales enemy bullet speed and fire rate (capped at ×1.65)
- Powerups (spread / shield / life), score + persistent hi-score, particles, screen shake
- Keyboard (arrows/WASD, `M` mute) and touch (drag to fly, autofire)

## Play

Open `dist/index.html` in any browser, or serve the repo root:

```
npx serve .
```

## Build

`dist/` is committed and ready to submit. To rebuild from source:

```
npm install
node build.js
```

This minifies `src/game.js` with terser, inlines it into `src/shell.html`, writes `dist/index.html`, and zips it to `dist/game.zip`, printing per-artifact sizes, % of the 13 KB limit used, and remaining headroom (exits non-zero if over the limit).
