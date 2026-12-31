# Route Escape release to the active play surface

Build `59203f596bdfc62d` starts from `3b385a1828fbffec2d7e87649336d569e172a779`. The parent contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

When the browser delivers a plain Escape release with no preceding press, the field now dismisses its inventory first and restores focus to Bag. A release-only Escape in Rooftops uses the same pause path as a regular press. The handler continues to ignore modifier chords and the release from a press the game already handled.

## Browser reproduction

On the parent, the simulated release-only Escape dismissed the Field Pack and paused Training. The new assertions require Training to stay active and focus to return to Bag. They also cover the Rooftops Resume button after release-only Escape, and a normal press after resuming.

The expanded Escape fixture and the existing Keyboard inventory fixture passed in Chromium 143.0.7499.0 with software WebGL 2 and software WebGPU. Screenshot review showed the active Training HUD with focus on Bag and the paused Rooftops round with focus on Resume Round on both renderers. These checks use synthetic input and software rendering.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,231 | 866,746 | `dda85b630bea1abbc3d98fb86d62db407bffdb9b4ff0b332599976f5a63af3b3` |
| South | 1,701,663 | 1,250,229 | `5eb6f663f862d79c5f8c55c4c9580423ed5e82fc841e2f00736c9bb22d007ec7` |

Both pages passed the original size and integrity checks. South has 8,062 gzip bytes of headroom.

The offline browser fixture booted both pages with native decompression and with the bundled fallback on each software renderer. It exercised Map startup progress and compared decoded content hashes.

An independent clean installation using the pinned dependencies reproduced the entire `dist` directory byte for byte. The local Node test suite passed all 349 tests and both endurance runs completed 72,000 physics ticks each.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. For software WebGPU, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-escape-release
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/escape-input.js
  node tests/bag.js Keyboard
  node tests/packed-browser.js
done
npm run readiness
```

Build the parent in a separate checkout and rerun the expanded Escape fixture with `TRAINING_PAGE` pointing to that Training HTML. Expect the HUD visibility assertion to fail after the release-only Escape in the inventory.

Phase 05 remains open for the physical input matrix. Recheck Escape while releasing native pointer lock, inventory dismissal, focus return and Rooftops Resume.
