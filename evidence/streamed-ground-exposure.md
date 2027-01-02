# Contact shading on streamed countryside

2027-01-02 · Phase 06 software qualification and Phase 01 package recheck. The parent was live main `4d0aca95717a3374eba48313227c9d65cedd0fc6` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its history. Candidate build `c62c42ab95c67ca5`.

The connected map's countryside now uses grounded building and tree footprints for ambient occlusion. Each 256 m terrain tile bakes the mask in local coordinates. A pooled material reuses its texture and clears the previous tile's footprint data before drawing the next tile. The existing ambient-occlusion setting controls the new shading.

## Reproduction

Use Node 24.24.0 and Chromium 143 with SwiftShader. Repeat the offline build in an independent checkout with the same lockfile and compare both `dist` trees with `diff -qr`.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-footprints node tests/render-matrix.js --streamed-ground-ao
  GPU=$gpu OUT=/tmp/brl-cycle node tests/render-matrix.js --streamed-light-cycle
  GPU=$gpu node tests/packed-browser.js
done
GPU=0 WEATHER=Rain SEED=961 node tests/national-browser.js
npm run readiness
```

Copy the candidate's `tests/studio.js` and `tests/render-matrix.js` into a checkout of the parent to reproduce the regression. The parent's WebGL 2 Dawn fixture emitted zero changed pixels and zero mask bytes. To compare district masks, put the parent's `src/land.js` in a temporary worktree with its dependencies installed, then run `node tests/district-ao-cost.js /absolute/path/to/parent/src/land.js` from the candidate.

## Browser evidence and resource cost

The scene uses a farmhouse east of Sidon. The AO comparison holds the camera and weather fixed, with directional shadows and avatar contact disabled. The metric counts pixels in the central 240 × 120 region whose sum of absolute RGB differences exceeds 12.

| Time | WebGL 2 changed pixels | WebGPU changed pixels | Draw calls | Triangles |
|---|---:|---:|---:|---:|
| Dawn | 7,521 | 7,530 | 45 | 135,563 |
| Night | 7,399 | 7,409 | 41 | 132,007 |

Draw and triangle counts matched AO off and on on both backends. The parent WebGL 2 Dawn fixture also drew 45 calls and 135,563 triangles. The 128 × 128 R8 mask uses 16,384 source bytes per pooled tile and 21,845 bytes for the complete logical mip chain. The first farmhouse view used 21 renderer textures compared with 16 on the parent. Driver allocation and sustained frame time require target hardware.

Reviewed the AO-off, AO-on and returned captures for both times on both backends. The diffuse darkening follows the base of the farmhouse and fades onto the surrounding ground. The windows and nearby road remain distinct at Night. Both backends reproduced the mask byte for byte after unloading the farmhouse, moving the world origin and returning. Across the central comparison region, zero pixels exceeded the RGB drift threshold. District AO remained byte-identical across 7,340,032 texels in 27 districts and one fractional edge fixture.

| AO-on capture | WebGL 2 SHA-256 | WebGPU SHA-256 |
|---|---|---|
| Dawn | `577e175bcb49cdaabd7374e9a1939a7b79322c2949e2b2c1e9b0cb0f98bddda7` | `d8f330829ffcc6b5545f9e71a6a23b51ae07bc70086a1e9de08fbafe3e8632e1` |
| Night | `bf04da468a3ed1ee28a68fc86b882f9fd0e0e1e64b71eb8bd7684c9c0f6987ef` | `24b5201e5fdd8285f2b0af6394e67d5e0129113d997b7bbf028387a0dcb76b80` |

The existing Naqoura rain fixture passed two full lighting cycles on both renderers. Reviewed its Dawn, Noon, Sunset and Night frames. The wet Night shadow probe moved by 2.75 × 10⁻¹¹ texels after recentering. Both warmed endpoints held 23 textures and 78 geometries on each renderer.

## Packages

Two clean pinned installs produced identical `dist` trees. Package verification checked the installed versions, embedded notices, map and physics payloads, and exact South repacking. Both standalone pages pass the checked-in 3.5 MiB raw and 1.5 MiB gzip budgets. South is 17,937 bytes above the historical 1.2 MiB gzip target.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,982,944 | 897,243 | `7db0b199928d49738a90b761378f2f49aef3d8b65cec79f3d5f8afad8642b32b` |
| South | 1,741,243 | 1,276,228 | `e640d1674966bc6d6cd25f9fd6bf58381baed75100e78088ec47b8852b0fcfed` |

The offline browser checks passed on software WebGL 2 and WebGPU for Training and South with native and forced legacy decoders. The initial WebGL 2 legacy South attempt hit the 30-second startup limit during concurrent browser checks. The rerun passed with the same limit.

The packaged national WebGL 2 route loaded Tripoli on demand, completed a rainy Baalbek descent and touchdown at 100 HP, and recovered to Training after a corrupt map response. Reviewed the Tripoli exploration and rainy touchdown frames.

All 468 Node tests passed. The physics soak completed two identical 72,000-tick passes. Readiness counts 16 verified phases, 13 implemented with open gates and one prototype. The release gate remains closed.

Phase 06 remains open for the physical frame budget and full lighting review on the device matrix. The next software check is countryside contact near tile and town boundaries during wet travel at grazing angles.
