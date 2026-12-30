# Aim with the pen tip while firing

Reference commit `78d4c69e96dc1dd14816602854e1609ea1e70d89` contains Windows map integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. In its packaged Training build `fe565b4a2c59b824`, an 80 CSS pixel pen drag on Fire in Sidon reduced the ammunition from 72 to 67 and left the radar heading at zero. The fix gives a primary pen press on Fire the same camera drag as touch. Releasing the tip stops Fire and clears the drag even if the barrel button is still held. A secondary press alone cannot begin a drag on the canvas.

## Software browser results

Chromium 143.0.7499.0 with SwiftShader passed the emulated pen regression on WebGL 2 and WebGPU. An 80 CSS pixel Fire drag changed the radar heading by −0.22 rad and spent ammunition. Hover and tip release with the barrel button held left the radar and ammunition unchanged, and a separate 40 CSS pixel tip drag on the scene changed heading by +0.11 rad without spending ammunition. The test waits for Fire to be visible after launch before sending input. Reviewed both 560 × 380 captures with the radar, reticle, ammunition and touch controls visible in Sidon.

The packaged two-thumb regression also passed on both software renderers. It exercises independent look and Fire, cancellation, keyboard shortcut isolation and rotation while the move and Fire controls are held. The first mouse regression timed out waiting for aim to clear while other checks were running. The WebGL 2 retry passed both button orders and independent release in pointer lock and with the drag fallback. All 347 Node tests and both 72,000-tick physics soak passes succeeded. The readiness register still reports 16 verified phases and the release check blocks at 16 of 30.

## Offline package

Build `41ca7ac390533538` passed the original 3.5 MiB raw and 1.2 MiB gzip limits, embedded notices and exact payload reconstruction. Training measured 1,898,939 raw and 865,515 gzip bytes. South measured 1,700,385 raw and 1,249,540 gzip bytes, leaving 8,751 gzip bytes of headroom. A separate source export with a lockfile-matched dependency tree copied from a prior clean install reproduced the entire `dist` directory byte for byte. The local npm cache lacked the pinned Vite tarball for a new offline install.

| Offline page | SHA-256 |
| --- | --- |
| Training | `36cba2564fddf75f75f9fd38b1b508f1bca691461f05dfe5debe53be98ce32da` |
| South | `a127332b3638d1f92a73a443b42581d0e18672d166f5084cb70890092b769d04` |

## Reproduce locally

```sh
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
# Set OUT to an existing directory to save the pen screenshots.
for renderer in 0 1; do
  GPU=$renderer node tests/pen-input.js
  GPU=$renderer node tests/field-input.js
done
GPU=0 node tests/mouse-chord.js
# Set TRAINING_PAGE to the exact reference Training HTML to reproduce the failure.
npm run readiness
npm run readiness -- --release
```

Phase 05 remains open for the physical-device input matrix. On pen-capable devices, include tip release with the barrel button held, hover, rotation and switching between pen, touch and keyboard.
