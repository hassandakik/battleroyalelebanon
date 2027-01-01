# Reuse fixed-hour solar direction and lighting colors

Build `f460b0186c334077` starts from `3c65e04cc65014ece488c1d22a9b28d2deb090e9`. That parent includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The weather clock now recalculates the solar direction and daylight factors when the hour changes. The directional and hemisphere lights use that same boundary to refresh their colors. Rain and fog continue to drive light intensity every update.

After warm-up, the parent performed 120 solar-vector normalizations and 360 light-color blends over 120 fixed-hour updates. The candidate performed zero of each during the same checks. One fixture blends in rain and verifies the direction and daylight factors. The other moves the camera while fog dims direct lighting. Both check a clock advance, a paused clock, and the return to the original dawn settings. These are CPU operation counts.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,524 | 866,899 | `7eeeb4bfd8df9d3c65465898f741bb64076363a1b2ba01e315b561c9bbf7efe4` |
| South | 1,701,766 | 1,250,285 | `8513d226caba2d685ca558b43538a167132c2892df53e542728202f108ccce55` |

Both offline pages passed the existing 3.5 MiB raw and 1.2 MiB gzip limits and integrity checks. South has 8,006 gzip bytes of headroom. An independent install with the pinned lockfile reproduced the entire `dist` directory byte for byte.

## Local browser checks

Chromium 143.0.7499.0 on software WebGL 2 and WebGPU produced 24 images that matched the parent byte for byte. The browser reports also matched, including shadow submissions and light-space probes. Reviewed Downtown at dawn, sunset and night, Tyre in rain, and the aerial view of Baalbek. The packaged game started, rendered, paused and returned from Downtown night rain on both backends.

Both backends completed two rainy lighting cycles on connected South Lebanon. The rainy night rebase moved the shadow grid by about `2.75e-11` texels, within the existing `1e-6` limit. The second cycle retained the warmed counts of 18 textures and 77 geometries. All 353 local tests passed, and both physics soak runs completed 72,000 ticks.

## Reproduce

Use Node 24.24.0, set `CHROME` to Chromium, and on Linux set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-fixed-solar
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  BASELINE=1 node tests/shadow-browser.js
  node tests/render-matrix.js --streamed-light-cycle
  node tests/wet-pavement-game.js
done
npm run readiness
```

Run the parent in a separate checkout with `BASELINE=1` and a different `OUT`, then compare the `before-gl` and `before-gpu` directories. Copy the candidate `tests/visuals.test.js` to the parent and run `node --test --test-name-pattern='fixed solar hour|fixed hours reuse' tests/visuals.test.js` to reproduce the operation-count failures.

Phases 04 and 06 remain open for the physical performance matrix and physical shadow and AO review.
