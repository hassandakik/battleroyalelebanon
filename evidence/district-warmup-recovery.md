# Recover when the district warm-up redraw fails

Build `9781999be7b43283` starts from `91bc788eff5712331569b2c48421e80225c06ddd`. That parent includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

District startup prepares aircraft and parachute shaders behind the menu. The game then clears the rehearsal state and redraws the normal menu. That last draw now shares the same failure handler as the earlier warm-up draws.

The packaged regression injects a graphics exception on that third draw. The WebGL 2 parent emitted an uncaught page error and kept its usual Start control. The candidate test checks the focused Reload control, preserved Sidon selection, one playable canvas after recovery, and a subsequent pause.

The candidate passed on software WebGL 2 and WebGPU in Chromium 143.0.7499.0. The WebGPU recovery offered a keyboard-accessible WebGL 2 option. Reviewed the recovery and play captures on both paths. The three existing resize recovery cases also passed on each renderer.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,538 | 866,927 | `30668ca8f003b7f8e417253922edc4f14c18195a7649d747c341097347f5582c` |
| South | 1,701,815 | 1,250,338 | `77ee04f7719c1178b17fa30023540c375563b98e6cae0bcc125e7358aad713ec` |

Both standalone pages passed the original package size and integrity gates. An independent install with the pinned lockfile reproduced the entire `dist` directory byte for byte.

All 353 local tests passed. Both physics soak runs completed 72,000 ticks. Chromium 143.0.7499.0 completed 20 lifecycle passes on each software renderer. Startup coverage included a missing WebGPU adapter, device loss during initialization, a failed first WebGPU submission, and unavailable WebGL fallback.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest. Set `TRAINING_PAGE` to the previous packaged Training page and run `WARMUP_ONLY=1 GPU=0 node tests/resize-recovery.js` to reproduce the baseline failure.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-warmup
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/resize-recovery.js
  node tests/lifecycle.js
done
npm run readiness
```

Phase 02 remains open for lifecycle and graphics recovery on physical desktop and mobile devices.
