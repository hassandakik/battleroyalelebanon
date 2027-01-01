# Touch layout drag recovery

Build `0fdf1bb6530eee1d` started from `4ec87ee92576c701e7231bff81f912139808e576` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The packaged parent reproduced a lost Fire drag when a second finger touched Jump. The first pointer now owns its drag until release, and an interrupted preview restores the last saved placement. Resize, pointer cancellation and capture loss discard the preview. Pause and session cleanup also close the editor. Completed drags still save the displayed position after edge clamping.

The portrait regression exposed horizontal toolbar clipping at 320 CSS pixels. The toolbar now wraps inside viewport and safe-area insets. Its four buttons have minimum 44 × 44 CSS-pixel targets.

## Local verification

Reviewed packaged Sidon captures at 320 × 568 and 844 × 390 on software Chromium WebGL 2 and WebGPU. The narrow toolbar occupied 304 × 79 CSS pixels with an 8-pixel gutter on each side. All four action buttons fit with 44-pixel heights.

Both renderers passed the emulated-touch route. The test exercised two fingers, touch cancellation, rotation, released pointer capture, a synthetic window blur through the game's pause handler, resume, scaling, edge clamping, firing after the edit, and reset. The test checked the live storage record and seeded that record at the next file-page load to verify that the stored layout reapplied.

Both physics soaks completed 72,000 ticks. The local release gate remains closed with 16 of 30 verified phases.

The combined Node suite passed 464 cases. The connected-match worker case timed out at its 30-second limit. All four worker recovery cases passed in isolation, including connected-match completion in 9.13 seconds under the same limit.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,977,953 | 895,685 | `3b16b6efc4441dbddde93bd97472377f02caebb63fcc22811f6f19a885d64d0a` |
| South | 1,738,436 | 1,274,787 | `27cb6bafec32b37c8044d08c9e82bd5d31580552679338796cbecbdf90fc2aa8` |

An independent pinned install and build produced the same `dist` tree byte for byte. Both pages passed package integrity and the 3.5 MiB raw and 1.5 MiB gzip budgets. South exceeds the historical 1.2 MiB ceiling by 16,496 bytes. The web planner measured 3,320 bytes gzip against its 4 KiB limit.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to the executable and `VK_ICD_FILENAMES` to the SwiftShader manifest for software WebGPU on Linux. Run the new browser script against a packaged checkout of `4ec87ee` to reproduce the second-finger failure.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
node --test --test-concurrency=1 tests/worker-recovery.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-touch-layout
GPU=0 node tests/touch-arrange.js
GPU=1 node tests/touch-arrange.js
npm run readiness
```

Phase 05 remains open for the physical input, safe-area and assistive-technology matrix.
