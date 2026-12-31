# Reuse fixed minimap artwork

Phase 04 supplement for build `e994825a3880b322`. Parent `7ce0202fdff11d363508c688af30bc72880bbf5e` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The Rooftops HUD bakes its bounds, grid and cover on its first paint. Live ring, objective, teammates, rivals, ping and player heading are still drawn each time the map changes. The cached layer is 280 × 328 pixels, or 367,360 bytes of nominal RGBA backing storage. Driver and compositor allocations were outside the measurement. District maps reuse the rim and compass paths while painting them in their original order over the moving map. Batching the strokes in the first attempt changed antialiased edges, so the final implementation keeps the original strokes.

## Comparison with parent

Chromium 143.0.7499.0 compared 24 states for each painter. Across 3,777,024 pixels every RGBA value matched. Cases cover four Rooftops modes (Royale, Relay, TDM and FFA), different headings, eliminated players, pings, a 100-player state, both district scales, the aircraft route, and current and next ring directions. The reviewed diagnostics show the rooftop safe ring and ping, and the district compass, edge marks and warnings.

| Warm HUD workload | Parent | Candidate |
| --- | ---: | ---: |
| Rooftop static fill, stroke and segment commands per paint | 30 | 0 |
| Rooftop cached layer draws per paint | 0 | 1 |
| District fixed compass segment commands per paint | 32 | 0 |
| Full Rooftop 2D fixture median per paint | 110.4 µs | 77.1 µs |
| Full district 2D fixture median per paint | 1,918.7 µs | 1,768.7 µs |

The timing alternates parent and candidate across sixteen samples of 48 frames, with a pixel readback once per sample. It includes scenario construction and 2D raster work. This is browser fixture timing and gives no physical FPS, frame-tail, thermal or memory certification.

## Packages and regression tests

Two pinned installs reproduced the same `dist` bytes. Both standalone builds passed the original caps. South retains 8,373 gzip bytes of headroom.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,864 | 866,228 | `b40335a277dc80abdbcd2ac4f987908a61b3e13a7428b298f869632d08e0991e` |
| South | 1,701,071 | 1,249,918 | `ba387ae693305827f2fe3190c2ba60b620d777f060dc5b44a7da500bb7f05e92` |

Node 24.24.0 passed 349 tests and two deterministic 72,000-tick soak passes. Packaged Rooftops passed Fire, chute activation, movement-stick and keyboard/touch checks on both software renderers. Packaged Sidon passed stationary map reuse and compass tracking through optic and viewport changes on both renderers. The first software WebGL 2 Sidon run timed out on the optic tap while WebGPU tests were running. The retry passed the same assertions. I reviewed the gameplay captures on both renderers and the connected South HUD.

The offline South match entered exploration with a visible Sidon map. Its full ODbL export matched the parent byte for byte, including 59,387 roads, all 625 × 610 height samples and attribution. Export SHA-256 is `e8fdec6524df66f9f1435db2dd2cfb9b17a1f5e321098ec854d7b4b30cb1d3b1`.

## Reproduce locally

Use Node 24 and Chromium 143.0.7499.0. Point CHROME to the local executable and VK_ICD_FILENAMES to the SwiftShader manifest for WebGPU. Create a separate OUT directory for captures.

```sh
parent=7ce0202fdff11d363508c688af30bc72880bbf5e
mkdir -p /tmp/last961-radar-parent
for f in radar.js district-radar.js round.js; do
  git show "$parent:src/$f" > "/tmp/last961-radar-parent/$f"
done
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
BASE_RADAR=/tmp/last961-radar-parent node tests/radar-paint.js
node tests/radar.js
node tests/district-radar.js
for GPU in 0 1; do
  export GPU
  node tests/keyboard-fire.js --rooftop
  node tests/district-guidance.js
done
node tests/south-browser.js /path/to/parent/Lebanon-South.html
node --test --test-concurrency=3 tests/*.test.js
npm run soak
npm run readiness
```

The release check still blocks at 16 verified phases.

Phase 04 still needs sustained frame-time, memory and thermal reports on the physical device matrix. Include a populated Rooftops round and moving district match with the HUD visible.
