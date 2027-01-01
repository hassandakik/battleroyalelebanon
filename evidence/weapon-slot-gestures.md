# Field Pack weapon slot gestures

Build `ffd643a42c585786` starts from `dc563ab64c5afca2f921ff0466a02da81b307cd0` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In the parent package a right-button drag moved the carbine chip, and a second touch took over an active drag, leaving the first chip offset. The original moving chip also covered the Drop label. The fix gives the first primary press ownership through release or cancellation. Releasing the primary mouse button during a chord ends the gesture. Pointer cancellation, loss of capture, inventory closure and rotation clear the gesture and any target highlight. Native keyboard activation still selects the focused weapon.

Weapon slots stay in place during a drag. The source dims and a valid destination is highlighted. Drop remains readable when targeted. Dropping a main weapon returns its loaded rounds to the Field Pack and leaves the weapon at the player's feet.

## Local verification

The packaged WebGL 2 and WebGPU runs on software Chromium passed mouse selection, secondary-button rejection, mouse-chord release, lost capture, closure, keyboard activation, second-touch isolation, touch cancellation, rotation, drop and pickup. The 960 × 600 desktop and 844 × 390 touch captures from both renderers were reviewed during and after a drop for source readability, target emphasis and slot alignment.

The combined Node suite passed 464 cases. The completed connected-match worker case timed out at 30 seconds in the combined run. All four worker recovery cases passed in isolation with the original limits. The connected-match case took 29.24 seconds.

Both physics soaks completed 72,000 ticks. Readiness remains at 16 of 30 with documented verification. The release gate remains closed.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,976,797 | 895,408 | `3a89240a2c30a267ec148a02427bdb0d3b0d413038a495ac6e4728c850360be7` |
| South | 1,737,683 | 1,274,493 | `9f5ee0eb9e966dac97e4163bad9739b3ccb9b9a8c62099fb67aa887b98a60ce7` |

A clean checkout with its own pinned install and the source changes reproduced the full `dist` tree byte for byte. Package integrity and the `3.5 MiB` raw and `1.5 MiB` gzip budgets passed on both pages. South exceeds the original `1.2 MiB` ceiling by 16,202 bytes. The separate web deployment planner was 3,320 bytes gzip, below its 4 KiB limit.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to the Chromium executable. For Linux software WebGPU, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
node --test --test-concurrency=1 tests/worker-recovery.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-weapon-slots
mkdir -p "$REVIEW_DIR"
GPU=0 node tests/bag-weapons.js
GPU=1 node tests/bag-weapons.js
npm run readiness
```

Phase 05 remains open. Add keyboard-only drop and reorder, then include weapon gestures in physical mouse, pen, touch and accessibility checks on the target matrix.
