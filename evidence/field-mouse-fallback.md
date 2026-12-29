# Field drag when pointer lock is unavailable

2026-12-29. The baseline is live main `54cd46573822d1ddc24034cfdbe49aa7ca183f1c`, which includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Phase 05 remains open.

Chromium 143.0.7499.0 ran the standalone Sidon scene in software WebGL 2. The test removes the pointer-lock API before startup, drives the canvas with browser-generated mouse input and reads yaw through the rendered north-up minimap. On the parent build `01bdf0aa3766f642`, a primary drag turned 0.09625 radians. Releasing and pressing primary again with secondary held failed to resume the drag. The angle stayed at 0.09625 radians instead of reaching 0.15675.

The fix uses individual mouse-button transitions for the unlocked camera. Primary release stops a drag, a fresh press can resume it during a secondary hold and secondary alone cannot drag the camera. Touch and pen keep their separate pointer owner. This follows the existing reset path for pause, rotation and reconnect.

The compact portrait captures also showed the Jump label running past its border. The packaged layout check measures the center of the rendered text and the button aspect ratio across sizes, orientations and simulated safe areas. It found 576 off-center cases out of 3,888 before the padding change. Removing the menu button padding centered the text but left 1,548 cases with uneven height and width. Applying the Jump dimensions at HUD button specificity restored a round target.

## Reproduction

Run with Node 24.24.0 and an existing Chromium executable and capture directory. The package was built using the pinned dependency tree from the prior local checkout. A fresh offline install could not retrieve the Vite archive from the local npm cache.

```sh
npm run preview:offline
node tests/release.js
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/captures
node tests/mouse-chord.js
node tests/field-input.js
node tests/arena-input.js
GPU=1 node tests/field-input.js
ALL_SIZES=1 node tests/field-layout.js
```

The final layout matrix passed all 3,888 cases. The serial local suite passed all 341 tests. Software WebGL 2 checks passed for both mouse button orders with pointer lock and with the fallback, two-thumb Sidon input, rotation and rooftop fire and reload. I reviewed the 720×420 Sidon mouse capture and the 360×640 compact touch capture after rotation. The Jump label sits inside its circular target, and the minimap, action prompt, ammo and pause controls remain visible. The software layout and input runs leave physical pointer denial, focus, touch and safe-area acceptance open.

The first concurrent local attempt hit a native V8 failure in the worker recovery suite as well as three input test-fixture failures during development. The input fixtures and final serial run passed without relaxed assertions. An intermediate browser attempt also hit a rooftop timing failure and read the field startup copy before graphics initialized. The field check now waits for renderer identification, and the rooftop test starts the button sequence with a fresh magazine and reads the count before pressing.

The final software WebGPU field test failed its renderer assertion in both attempts. A separate diagnostic reproduced the same startup loss on `196bace474e73467` and the exact parent package `01bdf0aa3766f642`. Chromium reported “Device was destroyed” and both boots recovered in WebGL 2. The result leaves WebGPU field input on the final package unverified. Phase 02 still needs inspection of the startup loss and the physical lifecycle matrix.

## Package measurements

Build `196bace474e73467` passed the release inspector and package gates.

| Standalone | Raw bytes | gzip bytes |
| --- | ---: | ---: |
| Training | 1,902,220 | 871,458 |
| South | 1,707,948 | 1,257,931 |

South is 360 gzip bytes below the existing 1.2 MiB cap. Training SHA-256 is `24f57052cc56b19e9467cea453b0b28d6adabf42724bea12da412553fbdc3eb3`. South SHA-256 is `ea18e07242b4ea99b28a1fef7b911e1020af473f2d9be7d5bb81f41e76c015dd`.
