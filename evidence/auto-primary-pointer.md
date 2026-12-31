# Follow primary pointer changes in Auto controls

Build `a6214395e70152b5` starts from `a4299be3ce9b7de96f02c457ddb49d1f7d8d2dcc`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In Auto, a primary-pointer change updates the field stick, Jump and the Rooftops movement pad without restarting the round. The game clears held movement, aim, fire and brake input. A switch to touch releases any active field pointer lock and uses the existing Pause and Resume flow. The inventory respects the effective mode before trying to restore pointer lock.

The parent browser failed the first switch to touch because the field stick stayed hidden. The fixture drives the same media-query change handler in the packaged game and sends browser touch events while changing the simulated primary pointer. It passed in Chromium 143.0.7499.0 with SwiftShader WebGL 2 and WebGPU.

Both games showed and hid the movement pad, stopped the held inputs and accepted a fresh touch after switching back. The explicit Keyboard setting ignored the simulated change. In Training, the fixture checked play with pointer lock denied, then used real Chromium pointer lock to confirm that switching to touch paused the game, focused Resume and restored touch play without reacquiring the lock. Reviewed captures showed the field and Rooftops controls after switching. The pointer-type event and touch device were simulated. The existing keyboard inventory and pointer-lock tests also passed on both renderers.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,579 | 866,503 | `7f368e43606b323e1b86bf72b9575be5e25719e57f0e41c41b32c6d40ed2124f` |
| South | 1,701,331 | 1,250,060 | `884716ba86dfc7b1778cd26da477dca927cb72560598a75d19fdb6f03be1bd44` |

Both standalone packages passed the original payload, notice and size checks. South has 8,231 gzip bytes of headroom. Two pinned installs and source trees reproduced the full `dist` tree byte for byte. All 349 local tests and both 72,000-tick physics soaks passed. Both packages started offline with native and fallback decoding on both software renderers. The first packed-browser run timed out while other tests were active. The isolated rerun passed all eight starts.

## Reproduce

Use Node 24.24.0. Set `CHROME` to Chromium and `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for the software WebGPU run.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-auto-pointer
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/auto-input.js
  node tests/bag.js Keyboard
  node tests/packed-browser.js
done
npm run readiness
```

Build the parent in a separate checkout and rerun the candidate fixture with `TRAINING_PAGE` set to its standalone Training page. The parent fails the field stick visibility assertion after the simulated switch to touch.

Phase 05 remains open for the physical input matrix. Include switching primary pointers while moving and firing, the pointer-lock pause, touch Resume, and the explicit Touch and Keyboard overrides.
