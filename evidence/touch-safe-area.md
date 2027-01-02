# Safe-area placement of touch controls

Build `1bf52ffb58f88057` starts from live main `258907a67dfb02f9d94689eaef9274c1f6759598` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The packaged parent opened Sidon with a legacy Jump position at its lower-right limit. With Chromium's mobile viewport and injected insets, the Jump bounds ended at x 1,651.81 and y 692. The layout and visible viewport measured 844 × 390, while the hidden-control startup offset drove the reported inner size to 1,652 × 764. Saved controls now wait for a measurable box and use the layout viewport and CSS safe-area insets. Drag and keyboard placement share those bounds. Inset changes cancel a live preview and reapply the saved layout. A requested scale that exceeds the usable space fits temporarily and is restored when room returns.

## Local verification

Packaged software WebGL 2 and WebGPU both started with the legacy Jump control ending at x 806 and y 369, inside the injected 38-pixel right and 21-pixel bottom insets. The same viewport then changed to 44 pixels on the right and 15 on the bottom while keeping the sums of opposite insets fixed. A keyboard nudge stopped at the new edge. Changing the insets interrupted an active drag and preserved the stored record. A fresh drag reached the left inset, and rotation to 320 × 568 placed Jump at x 14 with its bottom at y 544. The action row fit the portrait safe width and recovered its saved 1.5× scale in landscape.

Reviewed the landscape and portrait captures from both software renderers. Jump remained inside the injected bounds. The intentionally crowded portrait arrangement overlapped Jump with Loot and Reload, which remains an open custom-layout issue.

The existing zero-inset drag, keyboard placement and simulated controller isolation routes passed on both renderers.

All 466 Node tests passed in serial, including connected-match recovery in 13.33 seconds within its existing 30-second limit. Both physics soaks completed 72,000 ticks. The local release check reports 16 of 30 verified phases and blocks release.

## Package evidence

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,981,826 | 896,843 | `d31fee2a71483697aaef444a1c78ea0d294e93a743c3a00094cf747ba8c3292e` |
| South | 1,740,663 | 1,275,861 | `c72088112e4de8828c0b0c62ce6a9997c104311943c4367b690f39dead63ab38` |

The complete `dist` tree matched byte for byte in the independent pinned install. Both standalone pages passed integrity and the unchanged 3.5 MiB raw and 1.5 MiB gzip budgets. South is 17,570 bytes above the historical 1.2 MiB gzip target. The web planner measured 3,320 bytes gzip against 4 KiB.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to Chromium and, for software WebGPU on Linux, `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest. The new browser test injects CSS insets using Chromium's DevTools protocol.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-safe-area
GPU=0 node tests/touch-safe-area.js
GPU=1 node tests/touch-safe-area.js
unset REVIEW_DIR
for gpu in 0 1; do
  GPU=$gpu node tests/touch-arrange.js
  GPU=$gpu node tests/touch-layout-keyboard.js
  GPU=$gpu node tests/touch-editor-input.js
done
npm run readiness
```

Phase 05 remains open for physical input, safe-area and assistive-technology validation.
