# Rain response and distance fade for plaster

2026-12-28. Candidate build `f82abf3103a08ce2` based on live main `012430f2bc65f07225fb765c98637f30ba4395dd`, retaining Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647` and the prior MacBook reports at their original builds.

## Phase 07 · Material behavior

One rain uniform is shared by the district and its streamed scenery via the existing shared dusk uniform. The exterior masks of closed settlement shells receive up to 22% linear albedo reduction and roughness changes from .85 to .59. Enterable-building walls, window glass, lit props, roads and terrain retain their own existing finish and weather behavior. The effect uses the existing vertex mask and procedural plaster grain. It adds shader arithmetic but no textures, meshes or rendering passes. It treats each marked shell uniformly, including walls that could be sheltered by nearby geometry. It does not simulate water runoff.

Run `GPU=0 node tests/render-matrix.js --plaster-weather` and repeat with `GPU=1`. Set `CHROME` and a writable `OUT`. Linux software WebGPU used Chrome Headless Shell 155.0.8059.79 and its bundled SwiftShader ICD in `VK_ICD_FILENAMES`.

- Reviewed the rendered panels at the same fog and light level with the material wet path enabled and disabled. All 400 sampled exterior pixels darkened in each renderer. Both the sheltered plaster and unpainted control crops had zero changed pixels. The software renderer reported eight textures for both rain comparisons. Wet fixture PNG SHA-256 was `f879525823a7583c4cf4893f6f33b4fd1c7b1b115207f679ea17bf34a577a7dd` for WebGL 2 and `c0b3497169529148cd88b0ebf9de70879d9dca14173cf29ce67466c5e01d7b7b` for WebGPU.
- The sheltered plaster crop's green-channel range was nine levels at 10 m and zero at 135 m. The unpainted comparison panel had zero range at both distances. The clear image returned byte for byte. One simulated second of rain yielded 0.478 wetness, then one second of clear weather reduced it to 0.250.
- The first far fixture was occluded by a real district building. The final fixture places its controlled panels above the skyline so the test can measure the intended surfaces.
- `node tests/render-matrix.js --shadow-recenter` also passed on both software backends in the actual Naqoura scene. The largest measured shadow projection drift across four time presets remained 3.01e-10 texel. All eight dry recentered captures matched the parent byte for byte.

## Phase 01 · Packaging

- Two independent clean offline builds match seven artifacts and all assets byte for byte. Export the same staged source to two directories, install with `npm ci --prefer-offline --no-audit --no-fund` and run `npm run preview:offline` before comparing both `dist` directories with `diff -qr`. Built with Node 24.24.0.
- Both standalone pages pass original production budgets. South 1,707,968 raw and 1,257,969 gzip bytes, 322 below the 1,258,291 cap. Training 1,900,451 raw and 871,162 gzip bytes. Planner 3,280 gzip bytes.
- Pinned dependency and exact payload reconstruction checks passed. `node tests/production-package.js` passed on both clean outputs. South SHA-256 `0f2d9d7e801d6039de3a2b067df17709074c6fb3e633504eb3b49b753f7917e9`; Training `c85528bebb23e76a55e91466a9c82bba7fe9e4d72605a08dbcaf6028591652f1`.

## Regression suite and packaged browser checks

The clean source candidate passed 330 tests with `node --test --test-concurrency=1 tests/*.test.js`. Readiness reported 16 of 30 phases and the release gate rejected the unfinished candidate.

- `GPU=0 node tests/packed-browser.js` passed all four native/fallback startup cases across Training and South and preserved the physics payload digest.
- `node tests/quality-switch.js` passed on both software backends. The initial Low image returned after High and Medium, and the standalone district entered play.
- `WEATHER=Rain SEED=82 BATTLE_AREA=208 GPU=0 node tests/national-browser.js` passed Tripoli exploration, 40-slot offline battle entry, rainy descent and touchdown at 100 HP, and corrupted-map recovery.

- `AREA=0 node tests/render-matrix.js --weather` passed with each renderer. Two full Downtown weather cycles observed clear, rain and fog and checked pause and resume. Both ended with the same 12 renderer texture objects and 52 geometries as after the first cycle.

## Remaining qualification

Phase 07 needs physical device rendering, allocations and sustained timing, a compressed/fallback comparison, and wet-weather and distance review in normal play. Software rendering and texture object counts do not measure GPU allocation, thermal behavior or hardware frame time. No additional phase was signed off.
