# Suspend frame submissions when the viewport collapses

Build `2b2c12161e384f0a` starts from `6e4947f148a690c5aeb4395c09cb5f2e0064d9c2`. Its parent includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The resize handler already suspended play on a zero-width or zero-height viewport. The pause path could still submit a stale frame to the existing drawing buffer. The shared submission point now skips that work until both dimensions are positive.

The parent build produced 42 WebGL 2 draw calls and four WebGPU queue submissions between the simulated zero-width resize and the assertion after pause. The browser fixture overrides one reported viewport dimension at a time and checks the drawing buffer, the graphics API call count, and the manual resume after restoration. It uses browser-driven resize and software rendering.

On the candidate, Chromium 143.0.7499.0 recorded zero WebGL draw calls and zero WebGPU submissions during each collapsed dimension. The existing buffer was retained, the scene redrew at a positive size, and play resumed on input. The reviewed restored frames showed the Training scene and touch HUD on both renderers. A separate test injected a drawing-buffer allocation failure in Training, Settings and the paused Arena on both renderers. All six paths returned to a playable page with a single WebGL 2 canvas.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,407 | 866,850 | `d6714f3336cdf807478edd8f802d7870bb3be63698f23eadd8eefbc7618e0738` |
| South | 1,701,742 | 1,250,287 | `ee10e8d6e935bb32286030c90d473fcfa05a50bc694fe412ecb1bca6d634786b` |

Both packages passed the original size, fingerprint and integrity checks. South has 8,004 gzip bytes of headroom. A separate installation from the pinned lockfile reproduced the entire `dist` directory byte for byte.

All 351 local tests passed. Both physics soak runs completed 72,000 ticks.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-zero-viewport
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/display-density.js
  node tests/resize-recovery.js
done
npm run readiness
```

Run the same display fixture with `TRAINING_PAGE` set to the parent's standalone Training HTML to reproduce the zero-width submission.

The Phase 02 physical-device matrix remains open.
