# Field Pack keyboard weapon management

Build `6c99539d7fec8b03` started from `fb2254b10fd0d1327b6fb0f8982a9129313817dc` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The packaged parent failed the keyboard regression at the missing Drop button after entering training and collecting the SMG. The Field Pack now gives both Drop and Reorder native buttons. Drop acts on the equipped main weapon and returns focus to the pistol when the last main weapon is dropped. Reorder exchanges the two main slots while preserving the equipped weapon and its magazine. The tab loop skips hidden inventory controls. Dragging remains available for mouse and touch, including dragging a stored main weapon while the pistol is equipped.

## Local verification

The standalone passed the keyboard-only route on software Chromium WebGL 2 and WebGPU. The route loots the SMG, reorders both main weapons with Enter and Space, verifies repeat suppression and every visible Tab stop, drops both weapons, checks the 120 loose rounds and pistol focus, then picks both weapons back up. The 568 × 320 captures on both renderers were reviewed for action labels, focus rings and alignment.

The mouse regression passed on WebGPU. Emulated touch passed on both renderers, including second-finger isolation, cancellation, rotation and a drag onto Drop with the pistol equipped. The 844 × 390 captures were reviewed with the drop target highlighted and after the drop.

All 465 Node tests passed, including connected-match worker completion in 24.16 seconds against its 30-second limit. Both physics soaks ran 72,000 ticks. The release gate remains closed with 16 of 30 verified phases.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,977,341 | 895,571 | `128af62379c401c32a753c5a5f8b1830d4155cc7381d3e95e8301b0d69032d23` |
| South | 1,738,017 | 1,274,669 | `49f6e0030d7137f239f5b388b3ab176fd5e967757b1eea1632c3980bde037f5a` |

An independent pinned install and build produced the same `dist` tree byte for byte. Both standalone pages passed package integrity and the checked-in 3.5 MiB raw and 1.5 MiB gzip budgets. South exceeds its historical 1.2 MiB ceiling by 16,378 bytes. The web planner is 3,320 bytes gzip against its 4 KiB ceiling.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to the local executable and, on Linux with software WebGPU, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest. Copy `tests/bag-keyboard.js` into a build of `fb2254b` to reproduce the missing control.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-field-pack
GPU=0 node tests/bag-keyboard.js
GPU=1 node tests/bag-keyboard.js
GPU=0 node tests/bag-weapons.js Touch
GPU=1 node tests/bag-weapons.js
npm run readiness
```

Phase 05 remains open for physical keyboard, mouse, pen, touch, safe-area and assistive-technology checks on the target matrix.
