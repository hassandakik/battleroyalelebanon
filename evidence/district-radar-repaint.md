# Reuse unchanged district radar frames

Build `09289160bdacd367` starts from `02c20277e7f610185a7b53a2968c2a6ad2b46981` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The district and connected-map radar now skips canvas repaint when the position, map origin, camera, ring, route and marks match the previous draw. It compares displayed values because live match objects and the connected map's origin can change in place. Door prompts and tactical planner updates still run every frame. The exploration-only tolerance for sub-centimetre movement remains.

The browser fixture drove the actual navigation module with a controlled connected map. The parent repainted 121 times across 121 identical active radar frames. The candidate repainted once with the same pixels, updated the door prompt, and called the planner on all 121 frames. All 14 subsequent changes triggered exactly one redraw, including in-place ring and route edits, changing or removing a mark, rebasing, moving, turning and adjusting the lens. A final 5 mm exploration movement kept the preceding frame. Draw counts measure canvas work in the fixture.

All 353 Node tests passed, and both soak runs completed 72,000 physics ticks. Chromium 143 with software WebGL 2 and WebGPU passed the national map flows, including Tripoli exploration, Baalbek aircraft exit into free fall, and corrupt-map recovery. The offline Sidon radar held steady when stationary and updated after using the 2× optic, rotating the viewport and returning to the normal lens on both backends. The first WebGL run under concurrent load timed out during the optic tap. A retry passed. Visual review covered the controlled radar, Sidon with the optic, and the national radar during free fall. Physical-device frame timing and endurance remain open.

The tactical planner passed in areas 0 and 100 with offline bots and area 200 in a private room on loopback. The first run timed out while looking for the national waypoint because the test observed only circular markers. It now observes the fill for both the dot and the off-screen arrow. The game continues to use both shapes.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,903,310 | 867,217 | `e3e2dd0fca1a5ffb12d329237e09e401a2b7f8a60e0a9bafcb03a66ef31fa6eb` |
| South | 1,702,229 | 1,250,562 | `3d917d035a1423be6ae26df6cb3ff8d3b4406f21f6081c370f43e0d747993368` |

Both offline pages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and integrity checks. An independent install with the pinned lockfile reproduced the entire `dist` directory byte for byte.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-district-radar
mkdir -p "$OUT"
node tests/district-radar-cache.js
node tests/drop-planner-browser.js
for GPU in 0 1; do
  export GPU
  mkdir -p "$OUT/$GPU"
  OUT="$OUT/$GPU" node tests/district-guidance.js
  OUT="$OUT/$GPU" node tests/national-browser.js
done
npm run readiness
```

Copy the candidate `tests/district-radar-cache.js` into a checkout of the parent and run it to reproduce the 121 repaint count.

Phase 04 remains open for frame-time and endurance tests on physical hardware.
