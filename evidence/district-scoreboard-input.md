# District scoreboard and input

Build `87560ac2d5f542c9` starts from `5133efe85c57ca6cd7552a16127978a5e283fec7` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The expansion redirected Tab to the district scoreboard. The parent package failed when the browser test tried to focus the aircraft jump button from the game canvas. The candidate restores Tab and Shift+Tab navigation. Holding O opens the scoreboard, releasing O closes it, and pausing clears it. Touch players can open Scores in the field pack.

The parent also propagated a browser `SecurityError` when gamepad access was denied. The candidate shares guarded controller polling across District and Rooftops. The unit test covers that exception and standard-controller movement, turn, sprint and one jump per press.

With gamepad denial injected, Chromium 143.0.7499.0 passed the offline aircraft focus path, manual exit and chute, scoreboard hold and release, pause and resume, private-room forced exit and leaving, and training elimination and restart. Both software WebGL 2 and WebGPU passed. Visual review confirmed the focus ring on Return to battle in the paused district room.

Rooftops also passed its loaded-game input checks on software WebGPU, including manual reload, simultaneous touch input, cancellation, freeze recovery and mouse chords.

The initial parallel suite hit a native Node/V8 crash in the worker recovery file. Its four cases passed in isolation, including the connected-match case in 12.9 seconds under its original 30-second deadline. The full retry passed all 465 tests after the browser jobs ended. Both soak runs completed 72,000 physics ticks.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,974,491 | 894,648 | `e1a58fd3adb28dbdc52f72b4e68a0264e46742c19a891cef75f82c3045cc93fa` |
| South | 1,736,752 | 1,273,850 | `802e1e2062d88617cd1a096202fb974d2637af7ad772e09c0dbbcd99304fb6f8` |

The full `dist` directory matched an independent build from a pinned install. Release integrity and the checked-in 3.5 MiB raw and 1.5 MiB gzip budgets passed. South exceeds the original 1.2 MiB ceiling by 15,559 bytes.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
node --test tests/worker-recovery.test.js
npm run soak
export OUT=/tmp/last961-district-scoreboard
mkdir -p "$OUT"
for GPU in 0 1; do
  GPU="$GPU" DENY_GAMEPAD=1 node tests/field-focus.js
done
GPU=1 node tests/arena-input.js
npm run readiness
```

To reproduce the Tab regression, set `TRAINING_PAGE` to the parent package and run `tests/field-focus.js` with GPU=0. Controller permission denial uses a browser API fixture. Phase 05 still requires the physical input and assistive-technology matrix, and Phase 02 still requires hardware lifecycle verification.
