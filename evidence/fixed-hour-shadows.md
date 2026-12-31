# Reuse the district shadow axes at fixed hours

Build `39ae512c3b7a4008` starts from `cd5b1077fb11237d4f1f9ce55aa1c5c81020b557`. Its parent includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The renderer computes a new directional light offset and district shadow axes when the simulated hour changes. It places the light in the current camera-relative position every frame, with the existing texel snap and map-origin correction. Weather continues to affect light intensity.

Across 120 fixed Dawn updates with a moving camera and fog blending in, the parent performed 240 shadow-axis cross products. The candidate performed zero after warm-up. The test checks that the target follows the camera, the light offset stays stable, a moving clock recomputes the axes, a paused clock reuses them, and returning to Dawn restores the original direction. This is an operation count for CPU work, with physical frame pacing and GPU timing still unmeasured.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,374 | 866,838 | `76015de1126f432673c83fa1875669e235f97ee892c73119b493b47ea864754b` |
| South | 1,701,686 | 1,250,256 | `f4b9d5cbe16d20e2af3e1ba6570abb54b753bdd8726f138852071846c3be0a76` |

Both pages passed the original size, fingerprint and integrity gates. South has 8,035 gzip bytes of headroom. An independent installation from the pinned lockfile reproduced the entire `dist` directory byte for byte.

## Software rendering and play

Each renderer produced 12 PNGs in Chromium 143.0.7499.0. All 24 parent and candidate pairs matched byte for byte, and the shadow submissions, triangle counts and light-space probes also matched. The samples cover Downtown at each fixed hour, a Low-to-High recovery, Tripoli, a mountain town, Baalbek at street and aerial height, and Tyre in rain. Reviewed frames included the Dawn street shadows, Tyre's wet pavement and the aerial Baalbek scene.

The packaged Downtown night-rain fixture entered play, rendered, paused and returned to the menu with both software renderers.

Both software renderers completed two rainy lighting cycles on the connected map. Recentring during wet night shifted the shadow grid by at most `2.76e-11` texels in the fixture, below its existing `1e-6` limit. Texture and geometry counts stabilized after the first cycle. All 351 local tests passed and each of the two physics soak runs completed 72,000 ticks.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU on Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-fixed-hour-candidate
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  BASELINE=1 node tests/shadow-browser.js
  node tests/render-matrix.js --streamed-light-cycle
  node tests/wet-pavement-game.js
done
npm run readiness
```

Export the parent to a separate checkout and repeat the shadow-browser captures with `BASELINE=1` and a different `OUT`. Compare the PNGs and `stats.json` under each output's `before-gl` and `before-gpu` folders. Copy the candidate `tests/visuals.test.js` to the parent and run `node --test --test-name-pattern='fixed hours reuse' tests/visuals.test.js` to reproduce the parent operation count.

The physical Phase 04 performance matrix and Phase 06 shadow and AO review remain open.
