# Refresh the drawing buffer when display density changes

The exact parent is `91d31e5cf882cb5bbcf4be2c13738c815433cde4`. It contains the Windows map integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

When the browser moves between displays of different densities, the CSS viewport may keep the same dimensions. The parent kept a 400 × 320 drawing buffer even after local Chromium emulation changed the density from 1× to 1.25×. No window resize event fired. The candidate observes the current resolution media query and follows it when the display density changes. Density and ordinary resize events share the existing animation-frame queue, and graphics quality continues to cap the backing buffer.

## Browser results

Chromium 143.0.7499.0 using SwiftShader passed on WebGL 2 and WebGPU. All four density changes kept the 400 × 320 CSS viewport and dispatched zero window resize events. The test observed exactly the three expected canvas width writes after startup. It also checked that gameplay continued, pause held, and one canvas remained. Reviewed both active captures for the rooftop scene, player model and touch controls.

| Emulated density | Buffer dimensions | Game state |
| ---: | --- | --- |
| 1.25× | 500 × 400 | Menu |
| 2× | 560 × 448 | Playing |
| 3× | 560 × 448, no new allocation | Playing |
| 1× | 400 × 320 | Paused |

Both software backends completed the existing 20-cycle lifecycle suite, including three concurrent touch inputs and a partial device report. WebGPU passed on an unchanged retry after an initial duplicate animation timestamp report from the renderer callback. The retry also verified fallback after first submission failure, a missing adapter, and device destruction during initialization, plus unsupported startup. Reviewed the recovered Sidon frame. These cases use injected events and emulated graphics.

All 347 Node tests and two 72,000-tick physics soaks passed. The register still records 16 of 30 verified phases, and release mode remains blocked.

## Offline package

Build `b3d3ad6773034274` passed the original 3.5 MiB raw and 1.2 MiB gzip limits, embedded notices and payload reconstruction checks. Training occupies 1,898,259 raw and 865,183 gzip bytes. South occupies 1,700,063 raw and 1,249,324 gzip bytes, with 8,967 bytes of gzip headroom. The full output matched byte for byte from a second source export using a separate lockfile-matched dependency tree copied from a prior clean install.

## Reproduce locally

```sh
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
for renderer in 0 1; do
  GPU=$renderer node tests/display-density.js
  GPU=$renderer node tests/lifecycle.js
done
# To reproduce the original failure, point TRAINING_PAGE to the packaged parent.
npm run readiness
npm run readiness -- --release
```

Phase 02 still needs the physical startup, resize, suspend, restore and device-loss matrix. Include moving the desktop game between mixed-density monitors, then pause and resume. Phase 04 still needs the physical resize stall and sustained performance measurements.
