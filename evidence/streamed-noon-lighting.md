# Smooth noon lighting on streamed terrain

2026-12-30 · Phases 06 and 09 software checks. The parent was live main `feb980bb912582c68393d51221f07bedebf7f3aa` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its history.

The time cycle previously reversed the north–south component of the sun's direction sharply at noon. The revised curve eases through this turn. It rejoins the previous curve with the same value and slope outside the noon interval. The lighting, sky and water continue to read the same shared sun direction.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. The renderer checks use software WebGL 2 and software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/captures node tests/render-matrix.js --streamed-light-cycle
  GPU=$GPU AREA=-1 OUT=/path/to/rooftop node tests/render-matrix.js --weather
done
node tests/packed-browser.js
node tests/readiness.js
```

To reproduce the failure, use the candidate's `tests/studio.js`, `tests/render-matrix.js` and `tests/visuals.test.js` in a checkout of the parent. The Node noon test and the WebGL 2 streamed test fail on the old curve.

## Streamed lighting comparison

The Naqoura fixture samples the actual directional light at 11:57, 12:00 and 12:03 in game time. The magnitude of the second difference in its normalized north–south component was 0.0240276493 on the parent and 0.0030581347 on the candidate, about 87% less. The check requires less than 0.006.

Reviewed rainy noon and late-night images from both renderers. Noon shows the shopfront and paving in overcast light. At 23:00 the warm lamp and dark pavement remain distinct, with the two street signs readable. The paused late-night frame compared byte for byte, and recentering the streamed map shifted the shadow probe by just 2.75 × 10⁻¹¹ texels on both backends.

Both renderers completed two full rainy cycles. The first pass started at 18 textures and 75 geometries and ended at 18 and 77. The second pass ended at those same warmed counts, with the same noon shadow coordinates. These are renderer resource counts from a software fixture.

The separate Rooftops weather matrix passed both accelerated days on both renderers, including clear, rain and fog transitions and paused frames. The cycle endpoints held 9 textures and 17 geometries.

| Capture | WebGL 2 SHA-256 | WebGPU SHA-256 |
|---|---|---|
| 12:00 | `57cd08947e64caa92c470cd45af97f61435274b21dcfd1ff2afad3dfa4e436d8` | `e5848d83b712a470c64e4de5b36e6302156eced9ec987e437fb1368334550103` |
| 23:00 | `76fcd5e47273b7aaa73b481b411a47c80406b7ea95647bbc06ab0051656d272b` | `3158dbed000975e2a98dc29466d588e23cea7e076cf85e9501acb6e0bf5388f8` |

## Package measurements

All 347 Node tests passed. Build `380ad6cf716b0b74` rebuilt an identical `dist` tree after a separate installation. Both offline pages passed the existing integrity, 3.5 MiB raw and 1.2 MiB gzip checks.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,896,788 | 864,424 | `2a28791e34da276889bc24becb13dbe52fe7bcf0a49ac7c3fb1fabeac5c9aff9` |
| South | 1,699,298 | 1,248,819 | `c2a8bd216ea3fa95c8b14ca3bf4d26fc4064ce0463e701cc359a7efdc0ca8c3c` |

South retains 9,472 gzip bytes of headroom.

The standalone boot-and-play check passed on WebGL 2 for Training and South with native and forced legacy decoding. The first South startup exceeded the existing timeout during concurrent browser work. The later run passed under the original timeout.

Phase 06 remains open for measured frame times and lighting review on physical devices. The release gate stays at 16 verified phases out of 30.
