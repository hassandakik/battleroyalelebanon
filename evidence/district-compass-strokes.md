# Batch district compass strokes

Build `6117052414756357` starts from `b6a5d3393aec4c865303470986366e728feb17c0`. That parent includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The district radar still draws the rim first and now groups the separated compass ticks by stroke style. Chromium counted 17 compass Path2D strokes per redraw in the parent and four in the candidate. That removes 13 Canvas 2D stroke calls per redraw. The software fixture measures calls and image output.

Three 256 by 256 fixture views show different headings and lens angles with the ring, squad ping, teammate, and transport route active. For each image, 303 pixels differ, all between 110.5 and 126.6 pixels from the center, with a maximum difference of 4 out of 255 per channel. The side-by-side review showed the same tick spacing, labels, and route and ring legibility.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,615 | 866,939 | `844fef95880382cc58cae2f94694c52f90f288448f38b3489909baecbd69a335` |
| South | 1,701,766 | 1,250,285 | `aa297e70f73060ddf68ded57529e20115082a2b4c485368f09f554da9b8cdefe` |

Both pages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and integrity checks. An independent install from the pinned lockfile reproduced the entire `dist` directory byte for byte.

All 353 local tests passed, and both physics soak runs completed 72,000 ticks. The packaged Sidon checks passed on software WebGL 2 and WebGPU in Chromium 143.0.7499.0. They exercised the normal and 2× radar sectors in landscape and portrait, stationary map reuse, touch orbit, aircraft exit, manual chute and pause. Reviewed the map against the terrain during transport and while aiming and parachuting.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-compass
mkdir -p "$OUT"
node tests/radar.js
for GPU in 0 1; do
  export GPU
  mkdir -p "$OUT/$GPU"
  OUT="$OUT/$GPU" node tests/district-guidance.js
  OUT="$OUT/$GPU" node tests/flight-browser.js
done
npm run readiness
```

Run `tests/radar.js` again with `DISTRICT_RADAR` set to the parent's `src/district-radar.js` and a separate `OUT`. The test writes its three PNGs before failing the updated stroke count. Compare the candidate and parent PNGs by decoding each as RGBA and counting pixels with any unequal channel. Measure the largest absolute channel delta and the radius of each different pixel from the canvas center.

Phase 04 remains open for frame-time and endurance measurements on physical mobile and desktop devices.
