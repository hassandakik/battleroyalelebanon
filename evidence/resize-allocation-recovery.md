# Recover from a drawing-buffer resize failure

Phase 02 supplement for build `88599c99c49111aa`. Parent `aae5e689280864e83d6ad0ee90d421f69c30f021` includes the Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The parent WebGL 2 run threw an uncaught drawing-buffer resize error and timed out waiting for the recovery menu. The candidate catches the resize operation and routes its failure through the same recovery as a graphics submission error. If a resize interrupts an adaptive update, that frame exits without scheduling another one. The recovery menu focuses Reload so a keyboard user can reload or tab once to **Try WebGL 2** when coming from WebGPU.

The local test injects a single error into the drawing canvas width setter during a change from 480 × 340 to 340 × 480. It checks both a live training session and the Settings panel. This is a software fault injection and does not represent a physical device loss.

| Software renderer | Fault while playing | Fault from Settings | Recovery |
| --- | --- | --- | --- |
| WebGL 2 | Passed | Passed | Enter on Reload |
| WebGPU | Passed | Passed | Tab to Try WebGL 2, then Enter |

In all four cases the HUD and Settings closed, any active field audio loop stopped, and the recovery menu received focus. After keyboard recovery the saved quality was restored and one WebGL 2 canvas rendered playable training. Pause worked after resuming. The reviewed portraits show the focused recovery controls and the recovered rooftop scene.

Both renderers passed 20 emulated resize, suspend and resume cycles, including checks for duplicate animation callbacks, three concurrent touches and partial device report export. The separate density checks passed at 1×, 1.25×, 2× and 3×. At the Low preset cap, the transition from 2× to 3× kept the same drawing buffer.

The lifecycle tests also passed WebGPU startup with a missing adapter, a device lost during initialization, an injected first submission error and an unavailable WebGL fallback. Live software context and device loss in a local rooftop room recovered to a new match with the microphone off.

## Packages

Independent lockfile installs produced identical `dist` bytes. The Training and South packages pass the original 3.5 MiB raw and 1.2 MiB gzip limits. South has 8,341 gzip bytes of headroom.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,911 | 866,250 | `92217fb78a1a41d0bbd601af16e2ca4ce0cdf5fc79fdad148ee4eeba708710e6` |
| South | 1,701,115 | 1,249,950 | `7f0b58568e063ad4ffe134b7dfaec7f8c088201d2eea5f00877484c4c08a3663` |

The package integrity checks passed. Node 24.24.0 passed all 349 tests and both deterministic 72,000-tick physics runs. The release gate still blocks at 16 verified phases.

## Reproduce

Use Node 24, Chromium 143.0.7499.0 and SwiftShader. Set CHROME to the executable and VK_ICD_FILENAMES to the graphics manifest for WebGPU. Create a directory and set OUT to it for screenshots. To reproduce the failure, set TRAINING_PAGE to the parent's packaged Training HTML and run `GPU=0 node tests/resize-recovery.js`.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  node tests/resize-recovery.js
  node tests/display-density.js
  node tests/lifecycle.js
  node tests/device-loss.js
done
npm run readiness
```

Phase 02 still needs the documented lifecycle matrix on physical desktop and mobile hardware, including tab suspension and repeated orientation changes. Record separately whether graphics fail, whether the recovery control is reachable and whether play resumes with a single canvas.
