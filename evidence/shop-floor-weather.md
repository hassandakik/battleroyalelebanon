# Sheltered shop floor in rainy districts

2026-12-30 · Phase 06 contact lighting, Phase 07 wet material response and Phase 01 packaging on build `ae626eed6bc1c5b4`. Started from live main `fb3bd86a99f3e69b48305f84dc08512819ed80d5`, which includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The terrain inside the district shop doubles as its floor. The material now uses its district map coordinates to keep that footprint dry and blend weathering in just outside the walls. The exposure applies to puddle colour, surface roughness and sky sheen. Translated towns carry the same coordinates on their terrain meshes. The floor and street still use the existing boot-contact shading.

## Rain and contact comparison

Chromium 143.0.7499.0 on software WebGL 2 and WebGPU. The fixture looks down at the ground inside the actual Downtown shop and on the pavement outside. It compares rain with a dry-material control under the same lighting and weather. Counts are combined RGB differences greater than 12 in the 28,800-pixel central crop.

| Scene | Parent WebGL 2 | Candidate WebGL 2 | Candidate WebGPU |
|---|---:|---:|---:|
| Noon interior | 13,284 | 0 | 0 |
| Noon pavement | | 7,175 | 7,129 |
| Night interior | | 0 | 0 |
| Night pavement | | 3,017 | 3,002 |

The parent failed at the first interior check. The candidate interior frames matched their dry-material controls byte for byte. Contact on/off produced the expected visible difference on each surface in both time presets. The Bsharri incline regression passed on both renderers.

Packaged Downtown practice started in night rain, rendered, paused and returned to the menu on both software renderers. The packaged WebGPU capture shows the rainy approach to the shop and the active HUD.

Streamed Naqoura passed two rainy day–night cycles on software WebGL 2 with stable second-cycle counts of 18 textures and 77 geometries. The night recenter moved the shadow probe by 2.75 × 10⁻¹¹ texels. The reviewed exterior still shows wet paving under the lamps. The deterministic physics soak completed two identical 72,000-tick passes.

Reviewed the noon shop floor and night pavement with boots. The shop floor no longer shows the broad puddle mottling from the parent capture. The paved exterior remains wet with visible boot contact. Capture hashes are below.

| Capture | SHA-256 |
|---|---|
| Parent WebGL 2 noon interior | `74b24ed3220fe845e3cfeab1d52b3433a6a06bb155b639e4faa35ef89a40bec3` |
| Candidate WebGL 2 noon interior | `27bdcbd8ffbc3e28139b94f28cf0226b1178ed275ee9063419cb33751a72b3b1` |
| Candidate WebGPU night pavement with boots | `c38ce3e664961b640f1369cb38e6e67456b7573a31d1ab31cd3be08b0b71bd05` |

## Package measurements

Node 24.24.0 produced a byte-identical `dist` tree from a separate installation. Both offline pages passed the existing integrity checks and limits of 3.5 MiB raw and 1.2 MiB gzip.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,897,379 | 864,727 | `b7f327d3be1584c1258f4fa2df07e0f7ff8182e88d30dfbbeef42f8d5c55c6e6` |
| South | 1,699,515 | 1,248,986 | `0f488c539693cd93d8475f48e83de90f7dada51be7f644ef0d4ba96cff687ffd` |

South retains 9,305 gzip bytes of headroom. Both offline pages booted into play with native and forced legacy decoding on software WebGL 2. All 347 Node tests passed.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/shop node tests/render-matrix.js --shop-floor
  GPU=$GPU AREA=14 OUT=/path/to/incline node tests/render-matrix.js --incline
  GPU=$GPU OUT=/path/to/game node tests/wet-pavement-game.js
done
GPU=0 OUT=/path/to/streamed node tests/render-matrix.js --streamed-light-cycle
node tests/packed-browser.js
node tests/readiness.js
```

For the failing comparison, use the candidate's `tests/render-matrix.js` and `tests/studio.js` in a checkout of the parent and run `--shop-floor` on WebGL 2. Physical lighting, GPU allocation and frame-time gates remain open. The readiness register counts 16 verified phases out of 30.
