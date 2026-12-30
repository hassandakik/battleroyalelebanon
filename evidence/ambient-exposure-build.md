# Prepare ambient exposure maps faster

The exact reference is `b04840d2d350452f07666d3f99daa7a10bce4862`. It includes the Windows map integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The rooftop and district ambient-occlusion texture builders reuse the one-axis shade along the rows through an occluder's footprint. At the corners they calculate the original two-axis falloff. The builders preserve clipping, slopes, and blending order when several occluders overlap. Map dimensions, mip settings and texture formats stay the same. The working arrays occupy 8 KiB at the standard rooftop size and 4.5 KiB per district bake.

## CPU comparison

| Fixture | Reference median | Candidate median |
| --- | ---: | ---: |
| Rooftop, 512 × 512 | 10.130 ms | 2.715 ms |
| District mean per bake, 27 districts | 2.671 ms | 1.614 ms |

Node 24.24.0 on the local host. Both tests warm up and alternate the old and new code over 11 paired samples. The rooftop sample averages 20 bakes. The district sample averages five sweeps of the 27 districts. These timings measure CPU texture construction, not game frame rate or GPU memory.

All 8,035,842 compared texels matched. The rooftop test uses the actual course collision boxes and off-map and overlapping test boxes at four resolutions. The district test covers all 27 actual districts plus a fractional boundary fixture with slope, elevated covers and overlap. Texture type, filters and mip settings matched in both tests.

## Browser comparison

Chromium 143.0.7499.0 using SwiftShader produced 35 WebGL 2 and 36 WebGPU image pairs. Every candidate image matched its exact parent byte for byte. Reviewed the night guides, wet rooftop slabs, BC4 rooftop view and boot contact on a Bsharri slope. The rooftop tests disabled and restored ambient occlusion and shadows at Dawn, Noon, Sunset and Night. Both renderers preserved the original nine-texture and sixteen-geometry counts in those views. The packaged WebGL 2 test also passed four starts covering both standalone pages and their native and fallback decoders.

All 347 Node tests and two 72,000-tick physics soaks passed. The readiness register still records 16 of 30 verified phases, and release mode remains blocked.

## Offline package

Build `8d6d67808658e658` passed the original 3.5 MiB raw and 1.2 MiB gzip limits, embedded notices and payload reconstruction checks. Training is 1,898,772 raw and 865,430 gzip bytes. South is 1,700,299 raw and 1,249,481 gzip bytes, leaving 8,810 gzip bytes free. A second build from a fresh source export and a lockfile-matched dependency tree copied from a prior clean install matched the entire output byte for byte.

## Reproduce locally

```sh
git worktree add --detach ../district-ao-parent b04840d2d350452f07666d3f99daa7a10bce4862
(cd ../district-ao-parent && npm ci)
node tests/district-ao-cost.js ../district-ao-parent/src/land.js
node tests/rooftop-ao-cost.js ../district-ao-parent/src/surfaces.js
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
node tests/packed-browser.js
for renderer in 0 1; do
  for fixture in lights incline; do
    (cd ../district-ao-parent && GPU=$renderer OUT=/tmp/ao-parent node tests/render-matrix.js --$fixture)
    GPU=$renderer OUT=/tmp/ao-candidate node tests/render-matrix.js --$fixture
  done
done
diff -qr /tmp/ao-parent /tmp/ao-candidate
npm run readiness
npm run readiness -- --release
```

Phases 04 and 06 still need physical performance and visual evidence. Measure startup through the first complete frame, then review ambient shading and shadows while moving on the physical browser matrix.
