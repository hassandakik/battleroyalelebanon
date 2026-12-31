# Restore field pen controls on fresh contact

Reference `65c9e177e786d6f7a9d84b76292bcb1f565f8934` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. In its packaged Sidon course, lifting the pen tip while holding the barrel button correctly stopped firing. A fresh tip press on Fire during that same barrel hold failed to shoot. Browsers can deliver this new press through `pointermove` while the pointer is already active.

Fire and the field canvas now treat that pen transition as a fresh primary press. Fire can resume firing and aim drag. Recontact on the field canvas steers the camera. Lifting the tip clears both holds, and lifting the barrel button while the tip stays down preserves the drag. The first pointer still owns each active gesture.

## Offline packages

Build `2bf70ae653499625` passed the original 3.5 MiB raw and 1.2 MiB gzip caps, embedded notices and exact payload reconstruction. A separate source export with its own pinned `npm ci` reproduced the full `dist` tree byte for byte. The retained offline cache lacked Vite, so the second install used the existing free registry.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,899,545 | 865,762 | `0d8e4f6f4ff6cc8b2a85f75fbd2b6fb934a4a633b83b258e345fa40a1ed00527` |
| South | 1,700,575 | 1,249,610 | `badd409b985e81ceddc1d2d283ce12e8da655e5bc3c2a206489429df90d03e5d` |

South has 8,681 gzip bytes of headroom.

## Browser checks

The packaged Sidon test reproduced the missed Fire press on the parent. With the fix, local Chromium 143.0.7499.0 using SwiftShader passed the same CDP pen sequence on WebGL 2 and WebGPU. Fresh contact on Fire changed the aim by 0.110 radians and consumed ammunition. Releasing the barrel with the tip still down allowed another 0.055 radians of aim travel. A fresh tip contact on the scene changed the aim by 0.110 radians with steady ammunition. Both browser runs reported zero page errors.

Reviewed the 560 × 380 Sidon captures from both render paths. The radar, ammunition and health readout, loot prompt and touch controls were visible. These checks used software graphics and emulated input.

The two-thumb regression passed on both render paths, including independent look, cancellation and rotation. The concurrent WebGL 2 mouse check timed out while waiting for ammunition to decrease. A separate rerun passed both button orders and independent releases in pointer lock and the drag fallback. All 349 Node tests and both 72,000-tick physics soak passes succeeded. The readiness check reports 16 verified phases, and the release gate remains blocked at 16 of 30.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
# Set OUT to an existing directory to save screenshots.
GPU=0 node tests/pen-input.js
GPU=1 node tests/pen-input.js
GPU=0 node tests/field-input.js
GPU=1 node tests/field-input.js
GPU=0 node tests/mouse-chord.js
# Set TRAINING_PAGE to the exact parent Training HTML for the failing case.
npm run readiness
npm run readiness -- --release
```

Phase 05 stays open. Include active pen tip and barrel recontact, mixed input ownership and hover on the physical-device matrix.
