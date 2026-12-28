# Facade plaster and lossless package headroom

2026-12-28. Build `749d08831fc6d830` based on live `3eb18919223542ddd194183589199c30c3ca27cc`. Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` is an ancestor. MacBook evidence remains on its own builds.

## Phase 07 · Procedural plaster

Concrete facades and the enterable shop's stone walls use an original grain sampled in the merged mesh's local frame. Negative values in the existing scenery mask identify plaster; positive values still drive lamps and other luminous props. Screen-space derivatives fade the grain at distance instead of letting it alias. No texture asset, extra geometry, draw pass or map-data change is required. The shader adds fragment work, and physical frame and energy cost remain unmeasured. The result is a material improvement on procedural buildings. The buildings and interior geometry remain stylized.

Use Chromium with `CHROME` and a writable `OUT`. Run `GPU=0 node tests/render-matrix.js --shadow-recenter` and repeat with `GPU=1` on the parent and candidate. For this Linux software WebGPU reproduction, set `VK_ICD_FILENAMES` to the SwiftShader ICD bundled with Chrome Headless Shell 155.0.8059.79. Each run captures Naqoura before and after an actual streamed origin shift, then with shadows off, at four time presets. Candidate drift stayed below 0.000001 texel on both backends; the measured maximum remained 3.01e-10 texel.

A crop at x=280–425, y=40–64 contained measurable plaster detail in all eight parent/candidate comparisons. From 3,650 pixels, 1,242–1,510 exceeded a summed RGB change of four. Sampled sky, two glass panes and the shop sign matched pixel for pixel (crop rectangles [0,0,115,35], [287,88,295,114], [155,162,170,186] and [303,137,436,151], in left/top/right/bottom order). The reviewed images show mottled detail on the beige facade with its recognizable sign, window color and street shadows preserved. Noon candidate PNG SHA-256 is `e22ed0a43c1485dce40947c65da5eab46edc1cb48b0aa2b0480259a74d2c8556` on WebGL 2 and `fb352dedebc024011711cb4997ed4610942ed44351934ee1130cbf7adc7c91b4` on WebGPU.

## Phase 01 · Packaging

- Two independent clean offline builds match seven artifacts and all assets byte for byte. Run `npm ci --prefer-offline --no-audit --no-fund`, then `npm run preview:offline` in two fresh exports and compare the output with `diff -qr`. Both installs used Node 24.24.0 and the existing lockfile.
- Both standalone pages pass original production budgets. The exact parent built locally at 1,258,258 South gzip bytes. The facade trial with the old packer reached 1,258,351 and failed. The final South package is 1,707,919 raw and 1,257,923 gzip bytes, 368 below the 1,258,291 cap. Training is 1,900,228 raw and 871,002 gzip bytes. The offline lobby is 11,790 gzip and the planner is 3,280.
- Pinned dependency and exact payload reconstruction checks passed. `node tests/production-package.js` ran on both clean outputs, including all inherited release assertions. The dictionary ordering letter-sorts words only within the existing 1-, 2- and 3-byte token tiers. The token format, decoder and size limits are unchanged. The restored minified source and regional map are byte-exact. The new South package SHA-256 is `55ed77e9ce0e3378bdf25ffabc99b09ce46f4dc52b366372231ed71be01fd938`.

## Browser checks

The clean candidate passed all 330 sequential Node tests with `node --test --test-concurrency=1 tests/*.test.js`. Readiness reported 16/30 and the release gate refused the incomplete build.

- `GPU=0 node tests/packed-browser.js` passed all four Training/South native and fallback cases and matched the pinned physics digest. `node tests/quality-switch.js` passed with each backend and restored the original Low image after both High and Medium, then entered gameplay.
- Run `node tests/lobby-prefetch.js` against `npm run build` output. The first attempt correctly rejected the offline preview because it lacks the static prefetch entry. The static retest passed reuse, Data Saver, progress during an in-flight download and recovery from a stalled download. Static lobby gzip measured 11,859 bytes. `node tests/lobby-http.js` also passed against the local room server, with an 11,789-byte gzip lobby and actual room status.

- `WEATHER=Rain SEED=82 BATTLE_AREA=208 GPU=0 node tests/national-browser.js` verified the 27 national starts, entered a 40-slot offline Tripoli match, landed in rain at 100 HP and recovered to training from a deliberately truncated national-map response. This is a gameplay smoke test; it does not measure material behavior in wet conditions.

## Remaining qualification

The comparisons qualify the cited captures on software rendering only. Phase 07 still needs actual GPU allocation, physical visual and frame-budget comparisons, including wet response and distance behavior on supported devices. Phase 01 retains verification and no additional phase is signed off.
