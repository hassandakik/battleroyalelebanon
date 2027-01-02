# Separate custom touch targets

Build `38c1d0ba21e43973` starts from live main `d574c4783eeb013966cc40a3f3c4e00e69a898e7` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The packaged parent reproduced a saved Jump control covering the action row in a 320 × 568 mobile viewport with injected insets. Jump and the action row shared about 93.6 × 51.0 CSS pixels. The candidate reserves default controls and visible context buttons, then places custom controls in the safe area. It gives the action row first choice when reapplying several custom placements. Dragging, keyboard movement and scaling use the same collision check and leave other controls fixed during the edit. If the viewport has insufficient free space to restore the custom layout, the standard layout applies temporarily. The original placements stay in storage.

## Local verification

The packaged overlap route passed on software Chromium WebGL 2 and WebGPU. In the reviewed 320 × 568 portrait captures, Jump ended at y 473.48 and the action row began at y 474.48. Jump's center was a reachable hit target. Dragging Fire onto Jump and resizing Fire each found a clear placement while Jump stayed still. Landscape and portrait geometry checks confirmed the controls still fit and the saved layout stayed intact across rotation.

The older keyboard route attempted an eight-pixel move into the optic's hit box. It now asserts that this move stops one CSS pixel from the optic and that a subsequent move into open space travels the full eight pixels. The safe-area regression still checks the exact unobstructed edges. After rotating into the congested portrait viewport, it checks that Jump and the action row share no hit area and both remain inside the injected insets.

The overlap, safe-area, drag, keyboard, simulated controller and compact contextual routes passed on both software renderers. The contextual route checked door open and close, vehicle entry and exit, and touch-target reachability at 360 × 250. All 467 Node tests passed in serial. Connected-match recovery completed in 16.72 seconds within its existing 30-second limit. Both physics soaks completed 72,000 ticks. The local release check blocks release at 16 verified phases.

## Package evidence

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,982,744 | 897,178 | `64adac28b06bcc6858e03107c93fe29f46be9a6e77f2cc0135013717f1d911bd` |
| South | 1,741,087 | 1,276,124 | `04a47e211670931d06a9a9a71001f7016f79b4f6e4eb60ff5d1e31dc6793682a` |

The complete `dist` tree matched byte for byte in the independent pinned install. Both offline pages passed integrity and the unchanged 3.5 MiB raw and 1.5 MiB gzip budgets. South is 17,833 gzip bytes above the historical 1.2 MiB target. The web planner used 3,320 gzip bytes against its 4 KiB budget.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to the executable and `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU on Linux. The new browser route injects CSS insets through Chromium's DevTools protocol. Run it against the packaged parent to reproduce the overlap.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-touch-overlap
for gpu in 0 1; do
  GPU=$gpu node tests/touch-overlap.js
  GPU=$gpu node tests/touch-safe-area.js
  GPU=$gpu node tests/touch-arrange.js
  GPU=$gpu node tests/touch-layout-keyboard.js
  GPU=$gpu node tests/touch-editor-input.js
  GPU=$gpu node tests/compact-context.js
done
npm run readiness
```

Phase 05 remains open for physical input, safe-area and assistive-technology validation.
