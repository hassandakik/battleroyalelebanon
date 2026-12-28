# Skip invisible plaster noise

2026-12-28. Candidate build `897a0deeebbcb91a` based on live main `a81289cb0dee0abfd27cf96ae570be2a3189a3fb` with Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

## Phase 07 · Shader work and visual review

The production scenery shader computes screen-space pixel width before branching. Its sole Perlin noise call is inside a condition requiring both a plaster tag and nonzero distance detail. Unpainted elements and fully faded detail skip that calculation. Wet color and roughness still respond independently, including at distance. This introduces no extra texture, batch or geometry storage. Conditional execution and register use can vary by driver, so the emitted shader change does not establish a physical performance gain.

With Chrome Headless Shell 155.0.8059.79, set `CHROME` and an existing `OUT` directory, and use the bundled SwiftShader ICD via `VK_ICD_FILENAMES` for software WebGPU. Run `node tests/render-matrix.js --plaster-weather` and `node tests/render-matrix.js --shadow-recenter` with both `GPU=0` and `GPU=1`. Repeat on the parent with another output directory and compare corresponding PNG files byte for byte. The candidate's weather fixture writes the compiled fragment shader and requires one noise call inside the condition after the derivative.

- Both GLSL and WGSL contained the guarded noise call. The fixture retained 400 darkened wet pixels in the exposed crop, zero changed sheltered and unpainted pixels, and green ranges of nine at 10 m and zero at 135 m on both backends. Its dry frame returned byte for byte and moisture eased in both directions.
- All 40 before/after captures were byte-identical: eight material frames and twelve Naqoura frames in each renderer. The Naqoura projection remained stable through recentering at dawn, noon, sunset and night, with peak drift 3.01e-10 texel. The wet and distance panels and the Naqoura views preserve the parent's visible paint, signs and shadows.

## Phase 01 · Packaging

- Two independent clean offline builds match seven artifacts and all assets byte for byte. Export the source twice, use `npm ci --prefer-offline --no-audit --no-fund` with Node 24.24.0, run `npm run preview:offline` and compare both `dist` directories with `diff -qr`.
- Both standalone pages pass original production budgets. South 1,708,040 raw and 1,258,039 gzip bytes, 252 below the unchanged cap. Training 1,900,568 raw and 871,264 gzip bytes. The planner is 3,280 gzip bytes.
- Pinned dependency and exact payload reconstruction checks passed. `node tests/production-package.js` passed on both clean outputs. South SHA-256 `4d9c513b3b15a3be0906003bc9bc61f965ae499d1774f8eaae3d44df6e740e74`; Training `90fbda8fc83aaec0b43e93f10f697a76dd8db57275cc4653f6f398a78d6da155`.

## Regression and packaged browser checks

The exact application source passed all 330 tests with `node --test --test-concurrency=1 tests/*.test.js`. The readiness register confirmed 16/30 and blocked the unfinished build at the release gate.

- `GPU=0 node tests/packed-browser.js` passed Training and South startup with the native and fallback decoder paths. Each reported the expected pinned physics digest.
- `node tests/quality-switch.js` passed on both software backends. The initial standalone Low image was restored after High and Medium, followed by successful district play.

- `WEATHER=Rain SEED=82 BATTLE_AREA=208 GPU=0 node tests/national-browser.js` passed national selection, Tripoli exploration, 40-slot offline match entry, rainy landing at 100 HP and recovery from a deliberately truncated map response.

## Remaining qualification

Physical device frame times, GPU allocations, compressed versus fallback texture checks and normal-play visual review remain open. This preserves the existing recorded scope of Phase 01 and adds software evidence to the open Phase 07. No additional phase was signed off.
