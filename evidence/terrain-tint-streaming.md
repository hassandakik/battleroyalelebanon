# Connected terrain tint painting

2026-12-29. Based on live `main` at `6cf7b09e5174f7f2d76625ebcde92289a3c2945d` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Candidate build `26d683a6dfa8bf77`.

Every connected terrain tile resamples the same 33 × 33 ground-color grid and keeps the same grain, interpolation, roads and dash phase. The tile viewer now reuses one 4,356-byte RGBA scratch buffer and transfers it to the tint canvas once per tile. The final 512 × 512 map and its upload to the renderer follow the existing path. Independent physics and terrain-normal paths use their existing data.

## Reproduction

```sh
npm ci
export CHROME=/path/to/chromium
export OUT=/path/to/existing/capture-directory
node tests/terrain-paint.js
SOUTH=1 node tests/terrain-lod-browser.js
SOUTH=1 GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/terrain-lod-browser.js
npm run preview:offline
node tests/production-package.js
node tests/packed-browser.js
node --test --test-concurrency=1 tests/*.test.js
node tests/readiness.js
```

With only the candidate `tests/terrain-paint.js` copied into a checkout of the exact parent, the new call-count assertion failed. The parent issued 17,424 tint fills for 16 tiles. The candidate issued zero tint fills and 16 scratch-canvas transfers. Each build painted all 16 full-size tile textures. The 768 px four-tile screenshot east of Sidon matched byte for byte in three alternating pairs. The tile-join metric was 2.855957 in both builds against the existing less-than-3 limit. The screenshot SHA-256 was `fcfa8bd4e408113389be410dc7d3f16686e2e8fa0401a281d85e5e1de7d572e0`.

Run the new test in the parent with `BASELINE=1` for comparison, setting a separate OUT on each checkout and comparing `terrain-paint.png` with `cmp`. The fixture times the 90 connected-view updates locally, including geometry and setup for the route. Three parent/candidate samples in Chromium 143.0.7499.0 were 318.7/294.5 ms, 479.6/326.8 ms and 367.9/249.8 ms (medians 367.9/294.5 ms). These are small-sample software-host observations with other checks running, without the renderer draw or GPU texture-upload timings.

Run the South LOD browser case in both checkouts for each backend and compare the matching `BRL-gl` or `BRL-gpu` directories with `diff -qr`. All 30 parent/candidate PNG pairs matched byte for byte, 15 per backend. Reviewed street and sunset, airborne and post-eviction frames, and the four-tile road junction. The scene checks passed geometry restoration, texture counts, and return to the same view after eviction. The candidate offline Training and South pages both reached playable HUDs using the native and fallback decoders in software WebGL 2.

`node tests/terrain-normal-cost.js` reproduced the earlier digest for all 443,625 normals, and `node tests/region-cost.js` retained the reference digest for all 33,702 body colliders. The Node canvas fixture now provides the pixel buffer required by streamed scenes. The browser checks use the actual canvas implementation.

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,903,145 | 871,959 |
| South | 1,708,260 | 1,258,186 |
| Web lobby | 30,551 | 11,789 |

Node 24.24.0 passed the release and package checks. South has 105 bytes of headroom under its existing gzip cap. Training SHA-256 is `429f1e01518ec779cab0f8df56e28c2f61c64b7eff0748027ae1ac24a5b03f05`. South SHA-256 is `12040e9f4b23c24c2656d855f0af3cd2301ada991901cb937c88b5cb732371d5`.

Phase 04 remains open for sustained physical frame-time, GPU allocation, memory and thermal measurements. Next profile the unchanged final texture uploads while crossing connected tiles on the target devices.

All 342 serial Node tests passed on the final tree. The readiness check still reports 16 documented verifications and the release gate rejects the candidate.
