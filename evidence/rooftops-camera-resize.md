# Keep the Rooftops camera during resize and restore

Build `fbcd213516317304` starts from `0f2a559fb228c548b98b1f72a8b62b03995ac824`. The parent contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The shared renderer updates its projection and drawing buffer on resize. If an arena scene is visible and idle, it now redraws that scene with the existing camera and frozen actor poses. A playing arena still draws on its existing loop. Leaving the arena hides its scene and restores the Training view.

## Browser results

On Chromium 143.0.7499.0 with SwiftShader, the fixture opened the packaged Rooftops lobby, resized from 440 × 320 to 320 × 440 and back, then repeated the round trip on a paused bot match, including a `pageshow` event in portrait. The test checked that the paused clock and Resume focus survived, then resumed to fire a shot and returned to a stable Training camera.

The table counts differing pixels in the capture pairs at the original 440 × 320 viewport. The candidate PNG pairs also matched byte for byte.

| Scene | WebGL 2 parent | WebGL 2 candidate | WebGPU parent | WebGPU candidate |
| --- | ---: | ---: | ---: | ---: |
| Rooftops lobby | 140,589 | 0 | 140,608 | 0 |
| Paused round | 140,542 | 0 | 140,535 | 0 |

Visual review showed the parent parachutes and tracers over the Training view. The candidate kept the overhead arena in both orientations and returned to the street-level Training view when leaving the round. The fixture used emulated touch and software rendering.

Injected drawing-buffer failures reached recovery in active Training, Settings and a paused Rooftops round on both starting renderers. Recovery stopped the HUD and audio, focused Reload and produced one playable WebGL 2 canvas. The recovery fixture previously seeded the default quality again on reload. It now seeds only at first load, so the test verifies that High survives the Settings recovery.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,273 | 866,413 | `998520cf167b75d49434d626433bffaf1f09b111a04ec30cd9205d7f1c87dbe1` |
| South | 1,701,189 | 1,250,009 | `9eb18f699a0825931072f97761ea227f865f4b2a27a170cc898c1d6bbdc5758f` |

The original package integrity and size checks passed. South has 8,282 gzip bytes of headroom. Separate pinned installations and source trees produced identical `dist` trees. All 349 local tests and both 72,000-tick physics soaks passed. Both standalone pages started offline with native and fallback decoding on both software renderers.

## Reproduce

Use Node 24.24.0. Set `CHROME` to the Chromium binary and `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/arena-resize-candidate
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/arena-resize.js
  node tests/resize-recovery.js
  node tests/packed-browser.js
done
npm run readiness
```

Build the parent independently and run the candidate arena fixture with `TRAINING_PAGE` pointing to the parent Training HTML and a separate `OUT` directory. Expect the camera retention assertion to fail. Use ImageMagick `compare -metric AE` on the `lobby-before` and `lobby-after` PNGs and on the `pause-before` and `pause-after` PNGs to reproduce the pixel counts.

Phase 02 still requires the physical-device lifecycle checks in PRODUCTION.md. Rotate while paused and restore the game from the background, then resume an actual round on iPhone Safari, Android Chrome and GPU-backed desktop Chromium.
