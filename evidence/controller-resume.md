# Controller resume and replacement

Build `4d758de95d9e239b` starts from `1fe6f29cad3229bc5265a404441d1bdb6f2125ba` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In the baseline Sidon browser test, the magazine held 8 rounds when paused and 1 after resume with the trigger still held. District and Rooftops now wait for released buttons and centered sticks after pause or controller replacement. Each mode uses its existing stick dead zone. Keyboard and touch remain available while the controller is waiting to return to neutral.

## Local verification

The packaged Sidon practice and Rooftops free-for-all passed on Chromium 143.0.7499.0 with software WebGL 2 and WebGPU. Ammunition stayed steady through resume and replacement while the simulated right trigger was held. Releasing the trigger allowed fresh presses to fire again. The J key also fired while the replacement controller still held its trigger. Reviewed 680 × 430 captures of both modes on both backends for the ammunition readout, crosshair and controls.

The field input unit test also covered blocked axes and jump while held, tolerance for stick drift, a same-slot disconnect event, and an active replacement controller. Existing Sabotage tests exercised continuous controller Use for the objective. All 465 local tests passed. The WebGL 2 focus check also passed offline deployment, private-room controls and training restart with Gamepad API access denied. The register reports 16 phases verified, 13 implemented with open acceptance and one prototype. The release check still blocks release.

## Offline package budgets

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,975,394 | 894,916 | `57b9e5447dd330490fde3c066a514cb70402db9bbe29d8455a918939c537e86f` |
| South | 1,737,009 | 1,274,051 | `9d9defd4163310b655033f6a7ee6d4db47f7d095011ca9b33c73f186564b342c` |

The full `dist` directory matched an independent pinned install and rebuild. Release integrity, the checked-in limits of 3.5 MiB raw and 1.5 MiB gzip, and the 4 KiB tactical planner ceiling passed. South exceeds the original 1.2 MiB ceiling by 15,760 bytes. Both physics soaks completed 72,000 ticks.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, point `VK_ICD_FILENAMES` to the SwiftShader manifest for software WebGPU. The browser test injects a standard controller snapshot through the Gamepad API and observes actual ammunition and menus in the standalone package. For the baseline, set `TRAINING_PAGE` to the package built from `1fe6f29`.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-controller
mkdir -p "$OUT"
GPU=0 node tests/controller-resume.js
GPU=1 node tests/controller-resume.js
GPU=0 DENY_GAMEPAD=1 node tests/field-focus.js
npm run readiness
```

Phase 05 still needs physical-device input evidence. Verify neutral recovery with a physical controller after pause, Bluetooth reconnection, device switching, and returning from a background tab. Include helicopter throttle, descent, and mixed keyboard and touch input.
