# Recover from a failed first WebGPU draw

2026-12-30. Candidate `3fc87ebc79f80a52` starts from live main `0b2b7e5146ecbd3290d7da7049246363b255d75a` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

When the graphics backend initializes as WebGPU but rendering fails before the first frame submission succeeds, the game makes one automatic retry using WebGL 2. The retry keeps the selected district in the URL. If WebGL 2 is also unavailable, the existing Reload menu is available after the second boot. A WebGPU device loss during play still retries through WebGL 2. WebGL 2 context loss still gives an explicit reload.

The packaged parent hit the injected WebGPU submission error and stayed on “Graphics stopped. Reload or try WebGL 2.” The candidate automatically returned to Sidon in two document boots, attached one canvas, entered gameplay and paused. The blocked WebGL variant also loaded exactly two documents and ended on Reload with the fallback button hidden. Software Chromium 143.0.7499.0 exercised these branches. Reviewed the recovered 480 × 340 Sidon frame with the player, reticle, Fire and Jump controls and 24-round ammo counter visible. Capture `first-draw-recovery.png` has SHA-256 `ce5a0cc8883a9e9dc2edb54edecff27e6df1887f39db625489512fe8b3f13759`.

The fallback suite also passed null-adapter, initialization-loss and unsupported startup tests. The WebGL 2 lifecycle fixture completed 20 software resize and page suspension/restore cycles, simultaneous three-touch input, and partial test export. The browser loss fixture restarted a live rooftop round with microphone capture off after WebGPU automatic fallback and after a WebGL context-loss reload.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
export VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
GPU=1 FALLBACK_ONLY=1 node tests/lifecycle.js
node tests/lifecycle.js
GPU=1 node tests/device-loss.js
node tests/device-loss.js
node tests/packed-browser.js
```

To replay the failing control, run the candidate lifecycle script from the working directory of a separately built, exact parent checkout. Compare clean candidate rebuilds using `diff -qr` on the two `dist` directories.

## Package measurements

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,892,051 | 863,592 |
| South | 1,694,846 | 1,248,039 |
| Web lobby | 30,551 | 11,790 |

The original package size and integrity checks passed. South retained 10,252 gzip bytes of headroom. A clean install produced the same `dist` tree byte for byte. Training SHA-256 is `39004bd46bef25b20a9f1a715f2f4058820343746345caf42fb0a299261bf7ae`. South SHA-256 is `935bbf18b5c6fab30d355e61021f0ba3a767e2d24a54a8250d49421f25a771a7`.

Both standalone pages reached gameplay with native and fallback decoding. Each reported the pinned browser physics digest.

Phase 02 remains open. Repeat resize, tab suspension, restore, failed initialization and lost context on GPU-backed desktop Chromium, iPhone Safari and lower-end Android Chrome. The software checks do not satisfy this hardware gate. Phase 01 retains package verification.

All 343 serial Node tests passed on retry. The first run hit the existing native V8 worker recovery failure. The isolated worker file passed all three checks. The native stack maps to V8's `SourceTextModule::AsyncModuleExecutionFulfilled`. This narrows the next investigation to worker cancellation around asynchronous module startup and does not establish the cause. The readiness check still reports 16 verified phases and blocks the release gate.
