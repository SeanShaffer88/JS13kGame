# JS13kGame — VOID RUNNER

A complete HTML5 shooter that fits in a **5,938-byte zip** (45% of the 13 KB budget).

**On this page:** [Start here](#start-here) · [Guide](#help-and-reference)

## Start here

- **No external assets** — everything is one `index.html`
- **Procedural graphics** — nebula background from radial gradients + per-pixel noise, scanline overlay, parallax starfield, canvas-path ships
- **Synthesized audio** — all SFX (laser, explosions, hits, powerups, boss alarm) and a procedural music sequencer generated with the Web Audio API
- **5 levels**, 4 enemy types, a 3-phase boss, powerups, score + persistent hi-score
- Keyboard (arrows/WASD, `M` mute) and touch (drag to fly, autofire)

## Play

Open `dist/index.html` in any browser, or serve the repo root:

```
npx serve .
```

## Help and reference

<details>
<summary>Build, tests and automation</summary>

## Build

`dist/` is committed and ready to submit. To rebuild from source:

```
npm install
node build.js
```

This minifies `src/game.js` with terser, inlines it into `src/shell.html`, writes `dist/index.html`, and zips it to `dist/game.zip`, printing the final size.

</details>
