# District stair contact lighting

2026-12-30 · Phase 06 software lighting review and Phase 01 packaging, build `1f0b451053a65c45`. The parent was live main `09d9777d1b90b9387eb9080d5e0e65e533c99bb6` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its history.

District building materials now share the level's boot-contact uniforms with terrain. The scenery material evaluates the contact effect on upward-facing surfaces so steps and landings can ground the player's feet. Its conditional path skips the contact calculation when the avatar is hidden or AO is disabled. The change adds a shader calculation to the existing scenery pass.

## Browser and visual checks

Software Chromium 143.0.7499.0 rendered the fifth tread of Downtown's shop stairs from two heights at Dawn on Low with directional shadows disabled. The actual stair mesh and operator rig are used in a fixed-pose test scene. The parent failed at the first camera height with zero changed pixels. The candidate measured the following differences between contact on and off, using a combined RGB difference greater than 12 in a 28,800-pixel central crop.

| Renderer | Camera at 1.47 m | Camera at 2.17 m |
|---|---:|---:|
| WebGL 2 | 2,377 | 2,135 |
| WebGPU | 2,377 | 2,130 |

The jump frames matched byte for byte with contact on and off. Restoring the grounded pose reproduced the initial contact frame. Resource counts matched with contact on and off. The Bsharri fixture passed on its 12° incline for standing, moving, jumping, hiding and rain restoration on both backends.

The plaster weather and moving shadow border regressions passed on both backends. The generated WebGPU shader gates the two sole calculations on the enabled uniform and an upward normal. Physical timing remains unmeasured.

Actual packaged Downtown play passed in night rain on both backends. The checks entered practice, rendered gameplay, paused and returned to the menu. Both captures were reviewed.

The reviewed captures show a soft shadow beneath the boots and clean risers. The Bsharri captures still show contact between the standing boots and the sloped terrain.

| Capture | SHA-256 |
|---|---|
| Stairs, WebGL 2, low camera | `dae9bfe5cd271283e67fbd09434b4c8d6d0799b2d97761cd70ae665afdc6261c` |
| Stairs, WebGPU, high camera | `1067b09b2dcc26b3c1b1382d1a63ff230ae0eed6485bd225e713be4727a33358` |
| Bsharri, WebGL 2 | `83bb75ffffb0b3451f29829872f53457b2eb31ea38a06d2be5c19d7ee893780b` |
| Bsharri, WebGPU | `02c8f19c730cb67bc39454056d202c254127a482b834e026e09ae9ed01ef4ca6` |

## Package measurements

Node 24.24.0 produced an identical `dist` tree after an independent install. Both packages passed the existing integrity checks and caps of 3.5 MiB raw and 1.2 MiB gzip.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,897,222 | 864,677 | `75a55d3fb0a9315a8cce2a3e353f4416e59adf8d8b93e3f9707b2c5b72d0c0a4` |
| South | 1,699,451 | 1,248,934 | `d46bf77d334d2cb4df419b027d46f7f79cce5c848de9df3b804a4c2b5c5daf8d` |

South retains 9,357 gzip bytes of headroom. Training and South both entered play using the native and forced legacy decoder paths on software WebGL 2. All 347 Node tests passed. The deterministic physics soak completed two identical 72,000-tick passes.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/stairs node tests/render-matrix.js --stair-contact
  GPU=$GPU AREA=14 OUT=/path/to/incline node tests/render-matrix.js --incline
  GPU=$GPU OUT=/path/to/plaster node tests/render-matrix.js --plaster-weather
  GPU=$GPU OUT=/path/to/edge node tests/render-matrix.js --shadow-edge
  GPU=$GPU OUT=/path/to/game node tests/wet-pavement-game.js
done
node tests/packed-browser.js
node tests/readiness.js
```

To reproduce the failure, copy the candidate's `tests/render-matrix.js` into a checkout of the parent and run `--stair-contact` on WebGL 2. The software measurements leave phase 06 physical lighting and frame-time checks open. The register counts 16 verified phases out of 30.
