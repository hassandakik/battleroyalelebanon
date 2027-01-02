# Keep road paint aligned at connected town borders

2027-01-02 · Phases 06 and 01. Build `527505fcf3e544cc` starts from live main `9e3c428bdd7a0f94c96924bbb38fee340cb31e3f` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its history.

The district ground on the connected maps previously drew its asphalt, shoulders and stripes from the separate district graph. At the border this could shift the road centre and restart the dash pattern. Connected towns and countryside now paint from the same regional road index, using the same coordinates, source order, widths and dash offsets. The paint goes into the existing terrain colour textures. The change applies to gameplay ground textures in South and national town tiles.

## Reproduce

Use Node 24.24.0 and Chromium 143 with SwiftShader. Repeat the offline build in a second clean checkout with the same lockfile and compare `dist` with `diff -qr`.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-south-road node tests/render-matrix.js --road-join
  GPU=$gpu OUT=/tmp/brl-national-road node tests/render-matrix.js --road-join --national
  GPU=$gpu OUT=/tmp/brl-wet-terrain node tests/render-matrix.js --wet-seam
  GPU=$gpu node tests/packed-browser.js
done
GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js
npm run readiness
```

To reproduce the old paint failure, copy the candidate's `tests/studio.js` and `tests/render-matrix.js` into a checkout of the parent and run the road-join browser checks there.

## Browser measurements

The fixture drives through Sidon's north boundary on both maps with the game's vehicle physics. It starts at 18 m/s, reaches 23.6 m/s near the join and exits at 29 m/s with 100 vehicle HP. The road paint probe samples the underlying texture at quarter-metre intervals 14 metres either side of the join and compares each stripe or gap with the regional index. It excludes the seam and samples close to antialiased dash ends, and allows up to three mismatches per side.

| Map | Renderer | Parent countryside / town mismatches | Candidate countryside / town mismatches | Compared samples |
|---|---|---:|---:|---:|
| South | Software WebGL 2 | 2 / 12 | 2 / 1 | 64 |
| National | Software WebGL 2 | 2 / 14 | 2 / 0 | 71 |
| South | Software WebGPU | 0 / 12 | 0 / 0 | 64 |
| National | Software WebGPU | 1 / 14 | 1 / 0 | 71 |

Repeated drives returned to the same wet frame byte for byte. At the join the South fixture uses 61 draw calls, 125,681 triangles and 23 renderer textures. The national fixture uses 65 draw calls, 128,961 triangles and 25 renderer textures. The counts match the parent. These are software fixture measurements.

Reviewed the driving captures at entry, the join and exit on both software backends. The shoulder and centre paint follow the same alignment as the camera crosses the town edge in rain. The previous wet-soil seam regression also passed on both backends. Its median colour jumps held at 2 in clear weather and 3 in rain.

| Wet join PNG | WebGL 2 SHA-256 | WebGPU SHA-256 |
|---|---|---|
| South | `824c5a613e82a99dffb04188fc1d34e98c2918a553327f2ff90b454169b74888` | `16cf6bd3e0dbef270dc32ff5b47028c1af0145810cf81a5e9f6c92a3ec682b63` |
| National | `8555ab72aa60ac31126b6c6b9f041c1a33501d52eb79fb8e164f00798c76d255` | `e6e264fa9e7892d4011510f03a20b7d2da78c02ae96cb634d10e3bd6a28819ff` |

The test suite samples 16,397 road-centre points across 12 South town footprints and 37,068 across 27 national town footprints. No sample intersects a large ground-level building footprint in the test.

## Packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,984,227 | 897,665 | `52cab0f9a8b059aa0d47e2895476980f3df4348b96b8b03f2ba40919bfe4777d` |
| South | 1,741,691 | 1,276,504 | `da43745573638650f60b3baebc3994dbde3f243c3cddf94de1e4c6bd1aaa412c` |

Two independent pinned installs produced identical `dist` trees. Both pages pass the checked-in 3.5 MiB raw and 1.5 MiB gzip limits. South gained 45 gzip bytes.

Training and South booted and entered play offline on both software renderers with native and forced legacy decoders.

The packaged national WebGL 2 route loaded Tripoli, landed in rainy Sidon at 100 HP and returned to Training after a deliberately corrupted map response. All 470 Node tests passed. The physics soak completed two identical 72,000-tick passes. Readiness records 16 verified phases, 13 implemented with gates open and one prototype. The release gate remains closed.

Phase 06 remains open for physical lighting review and frame timing. The next software check is lane-marking stability at Low resolution during longer dusk drives.
