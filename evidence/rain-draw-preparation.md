# Reduce CPU rain draw preparation

Phase 04 and Phase 09 supplement for build `5b1f4b40bf19b648`. Parent `1e0d1efcabeb10415c9ada0d5c69286437e22dd1` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Each rain streak shares a row lookup between its endpoints. If the lowest point is above the tallest cover in the raster, the clipping result is already known. The draw writes the surviving vertices directly to the existing typed buffer. Streaks crossing cell boundaries still clip to the higher of both cells, and tier counts, draw ranges and upload sizes follow the original behavior.

Against the exact parent, 37,296 cover probes matched at cell boundaries, roof overlaps, and different window origins. The existing cover raster check also matched all 172 windows. All 768 rain frames matched bit for bit, including the typed vertex buffer, draw range, visibility and update ranges across tier changes, camera movement, a cover removal and rebasing. Node 24.24.0 alternated 13 pairs after four warm-up pairs, 1,600 High updates per sample with a moving camera inside the existing cover window. Concurrent local checks shared the machine. The timings exclude rendering and upload.

| Scene | Parent median µs/update | Candidate median µs/update |
| --- | ---: | ---: |
| Training | 125.98 | 78.35 |
| Bsharri | 234.46 | 146.33 |

## Software browser review

All 50 paired 480 × 300 captures matched byte for byte on Chromium 143.0.7499.0 with SwiftShader. The rain check exercised all three tiers, frozen frames, roof insertion and removal, and clearing and returning to rain. Uploads remained 5,760, 15,360 and 28,800 bytes for Low, Medium and High when uncovered, and zero when covered or paused. The Downtown shop check found zero changed wet pixels inside at Noon and Night, and visible wet pavement outside on both renderers. Representative captured streaks and indoor and outdoor surfaces were reviewed. Initial simultaneous Vite runs failed to import the fixture. The sequential candidate rerun passed both backends.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,294 | 866,044 | `5f35f4ad51341b01119ece34c3721ea8bcb028524495735290b0376ff5b9c558` |
| South | 1,700,878 | 1,249,818 | `c8f20a96ad8dba8eb649dfa51bcaf1b41d2564a8e05b89b57f82fe215ccc9ddd` |

South has 8,473 gzip bytes of headroom under the original cap. Both packages passed the original size, integrity and embedded-notice checks. A separate source export with a pinned install produced the identical `dist` tree. All eight offline browser starts passed across the Training and South packages, both renderers, and native and fallback decoders.

All 349 final Node tests and both 72,000-tick physics soaks passed. An earlier test attempted to start the session-limit fixture while its package was being rebuilt. The test passed on the final build. Readiness reports 16 verified phases and the release check blocks at 16 of 30.

## Reproduce

Export the parent above and install its locked dependencies. Use the same pinned dependencies, Chromium and SwiftShader versions in each checkout. Use separate capture roots and compare the `rain-gl`, `rain-gpu` and `shops` trees from each run. Run the loopback checks sequentially to avoid contention between Vite servers.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
node tests/rain-draw-cost.js /path/to/parent/src/climate.js
node tests/rain-cover-cost.js /path/to/parent/src/climate.js
export CHROME=/path/to/chromium
# Set VK_ICD_FILENAMES to the local SwiftShader Vulkan manifest for WebGPU.
for GPU in 0 1; do
  export GPU
  OUT=/tmp/rain-check node tests/rain-browser.js
  OUT=/tmp/rain-check/shops node tests/render-matrix.js --shop-floor
  node tests/packed-browser.js
done
npm run readiness
npm run readiness -- --release
```

Phase 04 remains open for sustained physical timing, GPU memory and thermal behavior on the device matrix. Include walks under and past building cover, as well as exposed rooftop rain.
