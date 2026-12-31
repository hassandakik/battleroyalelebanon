# Keep Rooftops auto-aim on quick taps

Build `64ec37c5dddc37bc` starts from `b431b678787601ad447b1efc513c65aac63feb2f`. Its parent contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The Rooftops input queue preserved the fire action from a quick J tap, but the aim check looked only at currently held keys. Releasing J before the next command therefore aimed the queued shot at the previous cursor position. The fire and yaw calculations now read the same key state. After the queued command, mouse aim resumes.

The local regression fixture initializes the actual arena camera and aim routine with a visible opponent to the right and a stale cursor to the left. Before the fix, pressing and releasing J before generating a command produced a yaw of `-1.5646998822877325` radians. The candidate produces the expected `π/2`. It also verifies one-shot delivery, held auto-aim, mouse aim after consumption, clearing, and modifier keys.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,399 | 866,850 | `41b4e188d6ee58f5d2f4a9ce0e4f493f91fa66c2acd45fc1fbc70ef60d530898` |
| South | 1,701,687 | 1,250,255 | `566c60410b856724e13495874580c3fce1aab12df44e51a8f69f366eab783ae4` |

Both pages passed the original limits and integrity checks. South has 8,036 gzip bytes of headroom. An independent installation using the pinned lockfile reproduced all files in `dist` byte for byte.

All 352 local tests passed, and both physics soak runs completed 72,000 ticks. The packaged arena-input checks passed in Chromium 143.0.7499.0 on software WebGL 2 and WebGPU. Those checks cover keyboard fire, manual reload, two-finger input, cancellation, orientation changes, freeze recovery and mouse chords. The reviewed captures show the live arena, shot tracer, ammunition and touch controls on both renderers. The exact yaw comparison comes from the deterministic local fixture.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-rooftops-aim
mkdir -p "$OUT"
GPU=0 node tests/arena-input.js
GPU=1 node tests/arena-input.js
npm run readiness
```

Copy the candidate `tests/practice.test.js` into a checkout of the parent. Run `node --test --test-name-pattern='quick Rooftops' tests/practice.test.js` to reproduce the yaw mismatch.

Phase 05 remains open for physical keyboard, mouse, touch and safe-area acceptance.
