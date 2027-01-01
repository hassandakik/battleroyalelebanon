# Apply quick touchscreen Brake taps

Build `eb94dd8e5ab99b62` starts from `b05b141256d5372046d97ef23f43ca2ef8f4b1c3`. That parent includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

A quick tap can release Brake before the next 60 Hz simulation step. The input now preserves that pending press until the appropriate step. A held touch continues to brake, while cancellation, rotation, pausing and leaving the vehicle clear the touch state. Keyboard and pointer taps are tracked independently so cancelling touch cannot discard an eligible keyboard press.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,551 | 866,929 | `6b3af3d1a9197cb3c33015f63f5c9375c52fdb95a02e535f0117499b7e8f7df8` |
| South | 1,701,750 | 1,250,297 | `21c75fc68cc1d2830055b09ac89ad833711f09e595b3885965386afb7901d37d` |

Both offline packages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and integrity checks. South has 7,994 gzip bytes of headroom. An independent install with the pinned lockfile reproduced the entire `dist` directory byte for byte.

## Local browser regression

The packaged Downtown test queues a real Chromium touch start and release while the game animation frame is held. It then steps the game once and reads the rounded speed shown on the driving HUD. In the WebGL 2 baseline, the display stayed at 6 km/h. The corrected build dropped from 6 to 5 km/h on the next step with forward throttle held. The following step did not brake again. A touch cancellation also let the car continue accelerating.

The result reproduced on software WebGL 2 and WebGPU in Chromium 143.0.7499.0. Held Enter and Space still stopped the car under throttle and left the Seat button independent. Reviewed both driving captures for readable controls, the speed display and visible brake focus. The packaged field and pen tests also passed on both backends, covering simultaneous aim and movement, pointer cancellation, orientation changes and pen chords. Touch and pen inputs were emulated.

All 353 local tests passed. Both deterministic physics soak runs completed 72,000 ticks each.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest. Set `TRAINING_PAGE` to the parent's packaged Training page to reproduce the failing Brake regression.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-brake
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/vehicle-brake.js
  node tests/field-input.js
  node tests/pen-input.js
done
npm run readiness
```

Phase 05 remains open for input and safe-area review on physical devices.
