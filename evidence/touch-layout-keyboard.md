# Keyboard placement of touch controls

Build `0f05ac26a5599694` starts from live main `b6a16e2f4a17eb3dcae884535c09c4be4329b64c` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

On the packaged parent, keyboard users could open the editor. Selecting and moving a control required a pointer. The Position panel now offers the same six targets as dragging and four named direction buttons. Each activation moves the highlighted control eight CSS pixels, clamped to the viewport. The panel reports the visible offset. The existing resize and reset controls work with the selection. Keyboard placement and touch share the same normalized storage record.

## Local verification

The packaged Sidon route passed on software Chromium WebGL 2 and WebGPU. After entering the game, the test used keyboard events to open the Field Pack and editor, select Fire, move it eight pixels left and up, and resize it. The Jump position and ammunition remained fixed. After rotation it moved the stick to the left edge, checked the saved record and reapplied that record at file-page startup. Reset restored the default layout and cleared storage. This route writes the record through gameplay and seeds that record on reload to isolate startup application from headless Chromium's file-origin storage behavior.

Reviewed the keyboard focus, selection outline and position readout at 844 × 390 landscape and 320 × 568 portrait on software WebGL 2 and WebGPU. The first candidate inherited absolute HUD positioning for the readout, which put its text over the toolbar. The final readout occupies its own row, 332 CSS pixels wide in landscape and 286 in portrait. All ten expanded targets fit inside the viewport gutters and meet the 44 × 44 CSS-pixel minimum checked by the browser test.

The existing touch-drag and mixed-input suites passed on both software renderers. They exercised drag ownership, cancellation, rotation, pointer-capture loss, resuming, keyboard focus return and simulated controller isolation. With Position collapsed, the 320-pixel portrait toolbar fit all five buttons at the same target minimum.

The full serial Node suite passed all 465 tests. The connected-match worker completed in 20.05 seconds within its existing 30-second limit. Both physics soaks completed 72,000 ticks. The release check reports 16 of 30 phases and blocks release.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,980,855 | 896,569 | `3276b01667b4ab5c174beb33e1b5f2248f1b1e3e7023c20784af01ab21bbb4da` |
| South | 1,739,932 | 1,275,552 | `b138017e5d035557acaa63687980126056505ef031b11adffe43b03adffd044f` |

The complete `dist` tree matched byte for byte in the independent install. Both standalone pages passed package integrity and the 3.5 MiB raw and 1.5 MiB gzip budgets. South remains 17,261 bytes above the historical 1.2 MiB gzip ceiling. The planner remains 3,320 bytes gzip against 4 KiB.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to the executable and `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU on Linux. To reproduce the missing Position control, package the parent and run the candidate's keyboard script from the parent's working directory.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-keyboard-placement
GPU=0 node tests/touch-layout-keyboard.js
GPU=1 node tests/touch-layout-keyboard.js
export REVIEW_DIR=/tmp/last961-keyboard-regression
GPU=0 node tests/touch-arrange.js
GPU=1 node tests/touch-arrange.js
GPU=0 node tests/touch-editor-input.js
GPU=1 node tests/touch-editor-input.js
npm run readiness
```

Phase 05 remains open for the physical input, safe-area and assistive-technology matrix.
