# Transfer mouse and pen control during a chord

Phase 05 supplement for build `8c2a3b6f254ea45c`. The exact parent `af9a46724cf799a8f2920215d6326b3e3b5d76d8` includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

With the exact parent's Training package, a pen tip pressed over Fire in Sidon after releasing the movement stick failed to shoot while the barrel button stayed held. The stick returned to center but still captured that pointer. The fix releases capture along with the primary action, so a fresh press can reach the control under the pointer. Capture still follows the active press when the player releases the secondary button first.

## Offline package checks

A separate source export and pinned `npm ci` reproduced the entire `dist` tree byte for byte. The standalone pages passed the original 3.5 MiB raw and 1.2 MiB gzip limits, payload reconstruction and embedded notice checks. The independent web planner was 3,320 gzip bytes against its 4 KiB limit.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,899,765 | 865,842 | `3a3bc2e044ef8d39692cf5052db09d44fc5f881f525a3a66343519f569995fb9` |
| South | 1,700,667 | 1,249,686 | `01e125757fe6acadb6210ebb76c4b9c224bb0c0b5a3badb3749eb7475670c9ef` |

South has 8,605 gzip bytes of headroom.

## Local checks

Offline Chromium 143.0.7499.0 with SwiftShader passed all four mode and pointer combinations on each renderer. The test observes actual ammunition and stick displacement through the HUD. The values are rounds before the transfer to Fire, after the press, and after release. The final value held steady when pressing the stick again.

| Mode and input | WebGL 2 | WebGPU |
| --- | --- | --- |
| Sidon pen | 72 → 68 → 61 | 72 → 70 → 70 |
| Sidon mouse | 61 → 57 → 48 | 70 → 68 → 68 |
| Rooftops pen | 24 → 20 → 11 | 24 → 21 → 21 |
| Rooftops mouse | 11 → 8 → 4 | 21 → 18 → 18 |

Reviewed 560 × 380 captures of Sidon and Rooftops from both renderer paths. The displacement of the stick, Fire button, ammunition, health and radar remained visible. Both runs recorded zero page errors. The renderers and inputs were software-based.

Both paths also passed the existing movement-stick chords, field pen aiming and release, rooftop pen hover and release, and Sidon two-thumb cancellation and rotation checks.

The additional rooftop input script intermittently sampled the HUD during elimination or a reload. This also occurred on the parent, where the rotation assertion compared Reloading with 24 rounds. The script now explicitly selects Easy bots. It passed on software WebGL 2 with the same reload, two-finger, cancellation, rotation, freeze recovery and mouse assertions.

All 349 Node tests and both 72,000-tick physics soak passes succeeded. The register reports 16 verified phases and the release check blocks at 16 of 30.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium
# Set VK_ICD_FILENAMES for a software WebGPU run. Set OUT to an existing
# directory for captures. Set TRAINING_PAGE to the packaged parent to reproduce the failure.
for GPU in 0 1; do
  export GPU
  node tests/retarget-chords.js
  node tests/stick-chords.js
  node tests/pen-input.js
  node tests/arena-pen.js
  node tests/field-input.js
done
GPU=0 node tests/arena-input.js
npm run readiness
npm run readiness -- --release
```

Phase 05 remains open for the physical input matrix. Include both directions of transfer with active pen and mouse in Touch mode, keep the other button down across the transfer, and confirm touch and keyboard can take control after release.
