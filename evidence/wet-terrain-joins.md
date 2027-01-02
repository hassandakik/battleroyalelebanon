# Share lighting and soil colour across terrain joins

2027-01-02 · Phases 06 and 01. Build `13e3f0fceddd9f49` starts from live main `43182e507c166f306d5fefd27dfdffd048778fc3`, which includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

District meshes previously derived normals from triangles inside each tile. Shared vertices could have different normals at internal boundaries and where the district meets the countryside. Every district tile now derives its normals from a shared 4 m height lattice with one sample beyond the boundary. On the connected maps the lattice uses the countryside's terrain sampler, so both sides see the same local gradient. The palette also blends over the last 32 m before the district border. Town roads and detail are drawn over this blend.

## Reproduce

Use Node 24.24.0 and Chromium 143 with SwiftShader. Repeat the offline build in a second clean checkout with the same lockfile and compare the resulting `dist` trees using `diff -qr`.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-wet-joins node tests/render-matrix.js --wet-seam
  GPU=$gpu OUT=/tmp/brl-ground-ao node tests/render-matrix.js --streamed-ground-ao
  GPU=$gpu node tests/packed-browser.js
done
GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js
npm run readiness
```

To reproduce the two failures, copy the candidate's `tests/terrain-seams.test.js`, `tests/render-matrix.js` and `tests/studio.js` into a checkout of the parent. Run `node --test --test-name-pattern='district ground normals' tests/terrain-seams.test.js` and the WebGL 2 wet-seam browser fixture.

## Software measurements

Sidon's parent build had a maximum shared-normal vector difference of 0.042681 inside town and 0.070783 at the countryside join. The new build measured zero at 373 internal and 197 outer shared vertices in Sidon, and the same result after travel and an origin shift to Naqoura. Collision vertices and terrain indices use their original sampling. The existing countryside and coastal continuity cases passed.

A fixed grazing camera looks along the east side of Sidon. The colour metric is the median sum of absolute RGB differences across two adjacent central pixel columns, measured over 106 ground rows. The regression limit for this new fixture is 14 in each weather state. The inner edge fixture also compares clear and wet frames and both views must return to the same wet image after crossing the seam twice.

| Software renderer | Parent clear | New clear | Parent rain | New rain |
|---|---:|---:|---:|---:|
| WebGL 2 | 48 | 2 | 43 | 3 |
| WebGPU | 46 | 2 | 41 | 3 |

Reviewed paired clear and rain screenshots on both software renderers. The vertical colour line at the centre is replaced by a gradual blend, and the reflected sunlight continues across the boundary. Both renderers returned byte for byte to the fixed wet frames after the sweep and passed with shadows switched off and back on. Candidate outer wet capture hashes are `70ba699b8e74eacc962d8f9a6b29ae303d6a866a838b05fc75b8d5811e953b69` on WebGL 2 and `d3e258bd481b737d5c08d94e3664f59213648e947f42491abf75b52d64ebd79a` on WebGPU.

Both cameras submit the same counts as before. The inner edge uses 75 draw calls, 134,701 triangles and 23 renderer textures. The countryside join uses 56 draw calls, 127,953 triangles and 25 renderer textures. The shader uses the same colour texture with the blend painted into it. The added CPU height lattice is 131 × 131 Float32 samples (68,644 bytes per loaded district). Render normals are produced for the visible geometry as tiles load. These resource counts are from software rendering.

The streamed farmhouse regression also passed on both software renderers. The Dawn and Night AO masks matched after reloading the tile, with zero central pixels over the drift threshold.

## Packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,983,964 | 897,576 | `acb43f36baa75224314e3df0ca1238031ef2981309506109d7eb1a322cfee1ba` |
| South | 1,741,595 | 1,276,459 | `4d0e2cec894d447079eaf2dd73a5e8617932c828f4c57f6011fc4603cafd1952` |

Two independent pinned installs produced identical `dist` trees. Both pages meet the checked-in 3.5 MiB raw and 1.5 MiB gzip budgets. South gained 231 gzip bytes and is 18,168 bytes above the earlier 1.2 MiB target.

Training and South booted and entered play offline on both software renderers with native and forced legacy decoders. The first software WebGPU South launch timed out at the existing 30-second limit during the Node suite. The isolated rerun passed with the same limit.

The packaged national WebGL 2 test passed Tripoli exploration, rainy descent at Sidon with a 100 HP landing, and recovery to Training after a corrupt map response. Reviewed the Sidon touchdown capture. All 469 Node tests passed. The physics soak completed two identical 72,000-tick passes. The readiness register reports 16 verified phases, 13 implemented with gates open and one prototype, and the release gate remains closed.

Phase 06 needs physical frame timing and lighting review on the target device matrix. The next independent software check is to follow wet road markings through town borders at driving speed.
