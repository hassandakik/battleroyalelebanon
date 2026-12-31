# Reuse stationary sentry poses

Build `6f0e1afa271360c0` starts from `6591fea381cad88eb865a0eb63afaf9a02f7d5d7`. The parent contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Sentry batches reuse their pose data when the player and the visible targets stay in place. When the player moves, the drones still track the player. A charging warning changes signal size and color without rotating the hull. The packed slots refresh when drones disappear, return or change order.

## Browser results

Chromium 143.0.7499.0 with SwiftShader reproduced these counts on WebGL 2 and WebGPU. The version columns count renderer attributes marked by the game in one draw. Three.js may handle dynamic color transfers separately.

| Fixture step | Parent turns | Candidate turns | Parent version increments | Candidate increments (hull / signal / color) |
| --- | ---: | ---: | ---: | --- |
| Steady | 3 | 0 | 3 | 0 / 0 / 0 |
| Begin charging | 3 | 0 | 3 | 0 / 1 / 1 |
| Countdown | 3 | 0 | 3 | 0 / 1 / 0 |
| Player moves during countdown | 3 | 3 | 3 | 1 / 1 / 0 |

All ten paired 480 × 300 captures matched byte for byte. The reviewed images show orange idle cues, expanded red warning arcs, the flank profile, and the restored orange signals. The color assertion found zero red warning pixels on the first clear frame on both renderers. During development the static color path delayed that transition in a software capture. The final build uses Three's dynamic instance color path. Both backends drew three sentries in two draw calls and 2,280 triangles. These measurements do not establish physical frame timing or GPU traffic.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,987 | 866,666 | `113ca3956d779167b3f99c99eaf35d69204a019cdb34af77282b2e7013193f9c` |
| South | 1,701,571 | 1,250,229 | `528b0b8c21fb9fb77d9b2c47ad940b4371128fe808bbdb7cfd081db478662a18` |

Both standalone files passed the original size and integrity gates. South has 8,062 gzip bytes of headroom. Separate pinned installs reproduced the complete `dist` tree byte for byte. All 349 local tests and both 72,000-tick physics soaks passed. Training and South started offline with native and fallback decoding on both software renderers.

The packaged gameplay test passed loot, optics, firing, reload, crouch, rain and pause audio, and vehicle controls in touch WebGL 2 and keyboard WebGPU. The initial touch run timed out because the test expected the keyboard loot prompt. The fixture now asserts the exact prompt for each tested input mode.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium and `VK_ICD_FILENAMES` to its SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-sentries
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/render-matrix.js --drones
  node tests/play.js
  node tests/packed-browser.js
done
npm run readiness
```

For the parent comparison, copy `tests/studio.js` and `tests/render-matrix.js` to a separate parent checkout. Use the same browser with `SENTRY_BASELINE=1`, a separate `OUT` directory and the same two `--drones` runs. Compare corresponding PNGs with `cmp`.

Phase 04 remains open for sustained frame times, memory and thermals on the device matrix. Include aiming in place and moving while several sentries are charging.
