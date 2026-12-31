# Allocate detailed sea geometry directly

Build `6d3cc8f4679fbad3`, based on `d596b7c4b5b19d1725766ecd7d26fb71698fb87a` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. This supplements Phase 04 geometry performance and Phase 08 coastal visuals.

The detailed sea shader derives normals and sampling coordinates from position. The mesh now writes the positions and indices directly and computes each axis sample once. Training and South each retain all 37,249 vertices and 73,728 triangles. The position and index arrays for both grid sizes matched an exact reconstruction of the parent arrays. The detailed geometry is still created on first Medium or High use and reused across tier changes.

| Geometry buffer | Parent bytes | Candidate bytes |
| --- | ---: | ---: |
| Detailed sea | 1,634,336 | 889,356 |
| Low South sea | 12,320 | 12,320 |

The detailed mesh saves 744,980 typed-array bytes (45.6%). Driver allocation and total heap were outside this measurement.

On Node 24.24.0, two trials each alternated 21 parent and candidate first-High calls after six warm-up pairs. The median Training call was 40.894–42.894 ms for the parent and 0.772–1.016 ms for the candidate. In South it was 12.314–35.178 ms for the parent and 0.298–0.432 ms for the candidate. The timed section starts after scene setup and includes geometry creation and tier assignment. Software browser jobs shared the machine during these trials. These are local CPU timings without rendering or upload.

## Visual review

All 64 paired 480 × 300 captures matched byte for byte between parent and candidate using Chromium 143.0.7499.0 with SwiftShader in WebGL 2 and WebGPU. The harbour sweep covered six viewpoints at High and Low, eight animated wave frames and four fog/rain combinations per backend. The South sweep reviewed Tyre at 1.6 m and 42 m at both quality tiers and checked wave alignment across a 24-tile origin shift. Both software renderers reported zero changed pixels above the fixture's color-difference threshold across that shift. Inspection of representative harbour and Tyre views confirmed visible waves, a continuous shoreline and consistent reflections.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,032 | 865,946 | `73630fa238838790d965adf265924679739742ec5739b19c2795c7349405f8bf` |
| South | 1,700,699 | 1,249,719 | `3fe68349f3882ebd40e1a503c2357ba144848fbf6ab9ac9641803d0399b0ac25` |

South retains 8,572 gzip bytes of headroom under the original limits. Both packages passed the original payload, size and embedded notices checks. An independent source export with pinned dependencies rebuilt the full `dist` tree byte for byte. All eight packaged browser starts passed with the native and fallback decoders on both software renderers. The packaged Training visual check also passed High sunset, Medium rain, and Low fog and clear scenes on both backends.

All 349 Node tests and both 72,000-tick physics soaks passed. The register reports 16 verified phases, and the release gate blocks at 16 of 30.

## Reproduce

Export the parent above and install its locked dependencies. From the candidate use Node 24 and the same pinned dependencies. Run the browser commands separately in each checkout with separate OUT paths and matching Chromium and SwiftShader versions.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
BASE_COAST=/path/to/parent/src/coast.js node tests/sea-allocation.js
export CHROME=/path/to/chromium
# Set VK_ICD_FILENAMES to the SwiftShader Vulkan manifest for WebGPU.
for GPU in 0 1; do
  export GPU
  OUT=/tmp/harbour node tests/render-matrix.js --shore
  TOWN=1 OUT=/tmp/coast node tests/render-matrix.js --headland
  node tests/packed-browser.js
  URL="file://$PWD/dist/Lebanon-Training.html" npm run visual
done
npm run readiness
npm run readiness -- --release
```

Phase 04 remains open for physical cold-promotion time, memory and sustained frame budgets. Include a Low-to-High coast transition before the thermal endurance run and revisit it after travelling.
