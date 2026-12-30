# Reuse static shadow culling while the projection holds still

Reference `a788d3e64604e5b38e4e1eda471bbabc2be0889f` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. The district shadow pass already reused each static chunk's world-space bounds. It still tested those boxes against the same shadow frustum on successive stationary frames. The reference needed 13 intersections for 13 fixed frames in the regression. The candidate made one.

Each chunk now retains its last culling result for the current light projection. The projection can stay constant through small camera movements because its origin snaps to shadow texels. Consecutive sibling chunks share their parent's refreshed world transform during each pass. A changed transform, geometry or shadow projection refreshes the culling result. The test also hides a chunk during a light change and checks its eligibility as soon as it returns. Dynamic casters still follow the renderer's existing path.

## Software browser comparison

Chromium 143.0.7499.0 with SwiftShader counted the same culling work on both backends over 120 lighting updates per sample. The pan moves 1.5 cm per update.

| Scene | Stationary reference | Stationary candidate | Pan reference | Pan candidate |
| --- | ---: | ---: | ---: | ---: |
| Downtown | 11,520 | 0 | 11,520 | 2,976 |
| Tripoli on the national map | 25,800 | 0 | 25,800 | 6,665 |

All 24 paired WebGL 2 and WebGPU captures matched byte for byte. Each backend submitted the same 85 shadow draws and 83,608 shadow triangles across its 12 views. Reviewed Downtown dawn, rainy Tyre and Tripoli after streaming back. Training and South started offline on both software backends with native and fallback package decoding. Software browser timing varied while builds and tests ran concurrently. The table measures CPU work by call count. Physical GPU timing and sustained frame rates remain separate gates.

## Offline packages

Build `cab596ebbaddd77b` passed the original 3.5 MiB raw and 1.2 MiB gzip caps, embedded notices and exact payload reconstruction. Two separate pinned `npm ci` installations reproduced the full `dist` tree byte for byte. The second install used the local npm cache in offline mode.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,899,516 | 865,739 | `76d45990ebc0c80049041a11e79881a70604c317426ce2332e6426f3a485d869` |
| South | 1,700,615 | 1,249,663 | `484330f9eae178df85c880263b9afc16bdc3c65b87366670e90ed7416a0b824a` |

South has 8,628 gzip bytes of headroom.

## Reproduce

Use the exact parent checkout at `../input-parent`, with the candidate versions of `tests/studio.js` and `tests/shadow-browser.js` copied there to enable the same instrumentation. Install pinned dependencies in both checkouts. Set `CHROME` to local Chromium, `VK_ICD_FILENAMES` to its SwiftShader ICD, and `OUT` to the same absolute output directory in both checkouts. Generate both baselines from the parent, then run both candidate comparisons.

```sh
# Run the baseline commands from the parent checkout.
REUSE=1 BASELINE=1 GPU=0 node tests/shadow-browser.js
REUSE=1 BASELINE=1 GPU=1 node tests/shadow-browser.js
# Run the comparisons from the candidate checkout.
REUSE=1 GPU=0 node tests/shadow-browser.js
REUSE=1 GPU=1 node tests/shadow-browser.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
npm run preview:offline
node tests/production-package.js
node tests/release.js
GPU=0 node tests/packed-browser.js
GPU=1 node tests/packed-browser.js
```

All 349 Node tests and both 72,000-tick physics soak passes succeeded. The acceptance register reports 16 verified phases and the release check still blocks.

Phases 04 and 06 remain open. Measure stationary and moving shadow cost and sustained frame timing on the physical device matrix, and review light changes and streaming transitions there.
