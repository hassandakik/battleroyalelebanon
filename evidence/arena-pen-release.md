# Stop rooftop Fire when the pen tip lifts

Reference `169087fb8cec163f98817bbcef3055a00a410ad7` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. On packaged Training build `d6f3e2a450b9bf2c`, the rooftop arena continued firing after an emulated pen tip lifted while the barrel button stayed held. On the canvas the magazine dropped from 14 to four rounds after release.

Both arena fire surfaces now recognize the primary pen transition when the browser reports it through a pointer move. Tip release clears the held fire state while preserving the already queued tap. A fresh primary press with the barrel button held can fire again. The secondary release preserves an active tip press. Canvas pen hover leaves Fire inactive.

## Offline packages

Build `6106f320c7240528` passed the original 3.5 MiB raw and 1.2 MiB gzip caps, notices and payload reconstruction. A separate source export with a lockfile-matched dependency tree from a prior install reproduced `dist` byte for byte.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,899,141 | 865,560 | `367077f35324025153aa66f4a008e65d17f90187000d0f1ac40edf5eddcf539c` |
| South | 1,700,383 | 1,249,511 | `08adf3cf8c6ef2e853d400332d703fdec3907b078b364ebcc4cedf4d6f2692cd` |

South has 8,780 gzip bytes of headroom.

## Software browser checks

SwiftShader Chromium 143.0.7499.0 passed the emulated pen regression in the packaged rooftop arena on WebGL 2 and WebGPU. The regression checks the magazine after primary release, after barrel-only movement and after hover. It also checks that recontact resumes fire and that lifting just the barrel button keeps the active tip firing. Reviewed the 560 × 380 rooftop canvas and Fire button captures with ammunition and control status visible.

The existing WebGL 2 arena check passed mouse chord handling, two-finger input, manual reload, cancellation, rotation and freeze recovery. The packaged WebGPU joystick regression passed mouse and pen chords in Sidon and Rooftops.

All 348 Node tests and both 72,000-tick physics soak passes succeeded. The acceptance register reports 16 verified phases and the release check still blocks.

## Reproduce

```sh
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
# Set OUT to an existing directory to save captures.
GPU=0 node tests/arena-pen.js
GPU=1 node tests/arena-pen.js
GPU=0 node tests/arena-input.js
GPU=1 node tests/stick-chords.js
# Set TRAINING_PAGE to the exact parent Training HTML for the failing case.
npm run readiness
npm run readiness -- --release
```

Phase 05 remains open for physical-device input. Include the rooftop canvas and Fire button when testing active pen tip and barrel release, hover, focus and mixed input.
