# Release delayed pointer lock when play changes

Build `f70b2db650ff5ea9` starts from `c67f17b0f76cd904065a36b2fc4eb27d8ad7e9d8`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The game now checks the field state when the browser grants pointer lock. It releases delayed grants while paused, in the inventory, running Device test or using touch controls. The inventory keeps its own focus and the device test continues. Switching to touch during a grant follows the regular unlock and Resume flow.

## Browser reproduction

The fixture delays the native Chromium request until a fresh keyboard gesture. The parent then acquires and retains the lock while the Pause menu is open. The candidate fixture checks native acquisition and release, menu focus, inventory focus, Device test continuity and touch Resume. All four late-grant cases passed on Chromium 143.0.7499.0 with software WebGL 2 and WebGPU. Each recorded a native lock and release in that order. Reviewed captures showed the focused Resume button, open inventory and touch controls after Resume. The timing and the change to a touch primary pointer are controlled by the fixture. The existing Auto input and keyboard inventory fixtures passed on both software backends, including ordinary pointer locking and restoring it after the inventory closes.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,106 | 866,695 | `a974252c0ca3cb357d2daad6f0b579777a72a16a49e5eb2f67ff8ecef23a181a` |
| South | 1,701,563 | 1,250,166 | `542db10e45a6b2101c5a1126c6a3856fe8b48dcdfb740b5242369b03554cc34a` |

Both packages meet the original size and integrity gates. South has 8,125 gzip bytes of headroom. Separate pinned installs produced byte-identical `dist` trees. All 349 local tests and both 72,000-tick physics soaks passed. Both packages started with both decoders on both software backends. The first WebGPU South check timed out after the HUD appeared. A separate rerun passed all four WebGPU starts.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-late-lock
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/late-pointer-lock.js
  node tests/auto-input.js
  node tests/bag.js Keyboard
  node tests/packed-browser.js
done
npm run readiness
```

To reproduce the original bug, build the parent in a separate checkout and run the candidate fixture with `TRAINING_PAGE` pointing to its standalone Training HTML. Expect the assertion that a late pointer lock captured the cursor.

Phase 05 remains open. Verify native pointer lock and cursor release on the physical input matrix, especially Safari and while changing pointer devices.
