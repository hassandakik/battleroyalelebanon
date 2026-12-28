# Connected-map shadow stability

Candidate build `49e7ec49a95bf30f`, 2026-12-28. Base GitHub main `75d268a0c743ceb049aceb4773e162bdde97d0d0`, with Windows ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. The parent is a deployment-only commit with the same tree as `65fa0dd`.

## Phase 06 · Shadow stability

Connected South and national exploration translate the scene, camera and collision positions to keep local coordinates near the origin. The directional light now snaps in the original map frame, maintaining the same shadow texel phase while the origin moves. The shadow dimensions, filters, scene geometry, authority, material textures and AO settings are unchanged.

- `node --test tests/shadow-bounds.test.js tests/visuals.test.js` passed all 20 tests on Node 24.24.0. The new test failed before the fix: the same Dawn probe moved by −0.5173 and +0.9099 texel after a coordinate shift. It now checks both clip conventions, all four time presets, two distinct shifts and a return.
- Run `GPU=0 node tests/render-matrix.js --shadow-recenter` and repeat with `GPU=1`. Set `CHROME` to Chromium and, for local software WebGPU, `VK_ICD_FILENAMES` to Chrome's bundled SwiftShader JSON. Set `OUT` to an existing output directory. The test uses the actual South viewer at Naqoura and its recenter operation, from origin (5004, 54504) to (26764, 5352), with the same camera framing and world-space probe. It saves before/after and shadow-off frames, asserts a working shadow pass, and rejects browser renderer validation errors.
- On Chrome Headless Shell 155.0.8059.79, the largest probe drift across both software backends was 3.01e-10 texel. In the central 28,800-pixel crop, where a changed pixel requires a summed RGB difference greater than 12, the aligned images differed at 52–88 pixels on WebGL 2 and 52–87 on WebGPU. Turning off the shadows changed 269–1,175 and 267–1,179 pixels respectively, depending on time of day. The before/after street captures retain the curb, sign, and storefront shadows. Small edge precision differences remain after the large translation. The dark balcony underside and stylized building materials remain visible in the captured scene.
- The Naqoura noon recentered PNG hashes are `72ba10b0e9180529f31488d9ce8cb08fc74c5ffe4e56bb5c668403e63a6124db` (WebGL 2) and `ff216fdb5cd03886a5c7e7eb4a3eb97e2c2eb28ec2bd47224be329439b1a1671` (WebGPU).

## Phase 01 · Packaging

- Two independent clean offline builds match seven artifacts and all assets byte for byte. Export the same source to two clean directories, run `npm ci --offline --no-audit --no-fund` and `npm run preview:offline`, then compare `dist` recursively with `diff -qr`.
- Both standalone pages pass original production budgets. `node tests/production-package.js` passed on both builds. Training uses 1,899,469 raw and 870,712 gzip bytes. South uses 1,708,076 raw and 1,258,054 gzip bytes, 237 below the project cap. Static independent lobby uses 11,387 gzip bytes and the planner 3,280.
- Pinned dependency and exact payload reconstruction checks passed. `node tests/release.js` passed and the national and South map data retained their SHA-256 values. Training SHA-256 `308ff3264f7a58b801e02f8714567d420f2005dcc4ff1a85bd7cad9853efec0b`; South SHA-256 `c67de6ba2390eda9b97296a6ba13784c8c84ad559335f5ba22e6c3aa498e257a`.

## Regression suite, packaged behavior and light switches

- `node --test --test-concurrency=1 tests/*.test.js` passed all 330 tests on the clean candidate source. `npm run readiness` confirmed 16/30 with recorded verification and `npm run readiness -- --release` stopped at the release gate.
- `GPU=0 node tests/packed-browser.js` entered gameplay on Training and South using the native and fallback decoder paths and verified the embedded physics digest.
- `node tests/quality-switch.js` passed on both renderer paths. This started the standalone Downtown district on Low, switched to High and Medium and restored the original Low raster after each, then entered play.
- `node tests/render-matrix.js --contact` passed on both renderer paths. Dawn, Noon, Sunset and Night rooftop screenshots detected the expected AO darkening and returned byte-for-byte to the AO-on image after toggling. The separate boot contact checks covered standing, a step, a jump and a hidden avatar. The software renderer reported nine textures across each test pose.

- `WEATHER=Rain SEED=82 BATTLE_AREA=208 GPU=0 node tests/national-browser.js` passed on the packaged build. It checked 27 selectable national starts, on-demand map fetch, Tripoli exploration, 40-slot offline battle entry, free fall, rainy chute approach and landing at 100 HP, and recovery to training after a deliberately truncated national-map response.

## Remaining qualification

These are software graphics correctness results. Phase 06 still needs physical timing and sustained visual review across supported desktop and mobile devices, including grazing-angle acne, leaks and contact under motion. Finish physical device loss, lifecycle, input, GPU allocations, memory and thermal checks for the early phases. No gate changed and no new phase was signed off.
