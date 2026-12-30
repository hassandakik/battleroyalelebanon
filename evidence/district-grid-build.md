# Build district terrain grids with fewer allocations

The reference is `01123c6134db6927aef052f79a76edb90d2d073a`. It includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The district and Downtown–Hamra connector builders sample terrain on single lattices before filling the typed arrays used for rendering and collision. The district lattice is 129 × 129 and the connector lattice is 417 × 129. Both paths reuse index templates with the original winding, then copy the indices into independently owned tiles. The connector keeps double precision for initial tile centres.

## Verification scope

The exact-parent comparison covered all 27 districts, 432 district tiles, and 52 tiles from each of the two corridor origins. All 24,846,816 bytes of positions, indices and UVs matched. Connector centres and the independence of each tile's index buffer also passed.

Measured height calls across the 27 districts fell from 470,448 to 449,307. From either connector origin, the grid dimensions reduce the height calls from 56,628 to 53,793. A district grid temporarily uses 66,564 bytes for sampled heights. The connector uses 218,508 bytes for the sampled heights and x coordinates. Each path previously grew temporary generic vertex, index and UV arrays per tile. The output buffer sizes are identical.

On local Node 24, the median district grid build fell from 3.709 ms to 1.374 ms across 27 input grounds. The median connector route setup, including geographic planning, fell from 53.145 ms to 45.059 ms over both origins. The benchmark uses 11 alternating samples after warmup and averages five complete sweeps of the districts or 20 sweeps of the connector per sample. These timings describe CPU-side work on this host.

## Browser and route checks

Chromium 143.0.7499.0 on SwiftShader WebGL 2 and WebGPU produced 48 byte-identical paired captures of the shop, east and west approaches, and connector. Both renderers passed the Low–High–Low transitions. Reviewed the day and night terrain, road markings, and storefront. Browser checks counted at most 20 resident tiles against the original cap of 24. The largest expanded geometry buffer measured was 2,980,016 bytes against the original 3,500,000-byte fixture cap.

Both packaged browser travel runs passed the atlas, source-data download, street movement, door interaction, shop entry and return to training. WebGPU passed an unchanged retry after the concurrent run timed out waiting for Downtown to load.

All 347 Node tests passed, including both corridor origins, consecutive streamed round trips, collider retirement, pedestrian travel and driving across seams. The physics soak passed two 72,000-tick runs. Readiness stayed at 16 of 30 and release mode remained blocked.

## Offline package

Build `e028d33f3e65d044` passed the original limits of 3.5 MiB raw and 1.2 MiB gzip, as well as payload reconstruction and notice checks.

| Page | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,898,138 | 865,136 |
| South | 1,699,923 | 1,249,248 |

South has 9,043 gzip bytes of headroom. The full second build matched byte for byte using a separate source export and a lockfile-matched dependency tree copied from a prior clean install.

## Reproduce locally

```sh
git worktree add --detach ../district-grid-parent 01123c6134db6927aef052f79a76edb90d2d073a
(cd ../district-grid-parent && npm ci)
node tests/district-grid-cost.js ../district-grid-parent/src/land.js
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Point CHROME at Chromium and VK_ICD_FILENAMES at the SwiftShader ICD.
for renderer in 0 1; do
  (cd ../district-grid-parent && GPU=$renderer OUT=/tmp/district-grid-parent node tests/render-matrix.js --streets)
  GPU=$renderer OUT=/tmp/district-grid-candidate node tests/render-matrix.js --streets
  GPU=$renderer node tests/travel.js
done
diff -qr /tmp/district-grid-parent /tmp/district-grid-candidate
npm run readiness
npm run readiness -- --release
```

Phase 04 remains open for the physical device matrix. Measure cold district entry through the first rendered frame, followed by the sustained route, to separate terrain grid preparation from shader compilation, GPU upload, frame pacing, memory and thermal behavior.
