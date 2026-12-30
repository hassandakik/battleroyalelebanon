# Pavement detail at grazing angles

2026-12-30 · Phase 07 texture response and Phase 01 packaging on build `2fb007f2ce260c39`. Started from live main `dcdee8c2d2980069d8b7671b29df129b9cfbcac3` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its history.

Street grain uses anisotropy 4 so the sampler retains transverse detail when projected pixels cover long, shallow sections of pavement. Coastal water shares the texture. The generated R8 source is 256 × 256 (65,536 bytes at base level), with the same mip chain. The change requests additional filtering work from the sampler.

## Software texture comparison

On Chromium 143.0.7499.0, the fixture uses the actual material on an isolated level plane. It compares the configured filter with normal isotropic filtering from the same camera at 1.45 m above the surface. Each value is the mean absolute green-channel difference between horizontal neighbours in a 180 × 8 crop aimed at the specified distance. The exact parent failed the first contrast guard because both passes used anisotropy 1.

| Conditions | Range | WebGL 2 control → candidate | WebGPU control → candidate |
|---|---:|---:|---:|
| Clear | 20 m | 0.0845 → 0.2696 | 0.0852 → 0.2716 |
| Clear | 36 m | 0.0349 → 0.1369 | 0.0412 → 0.1383 |
| Rain | 20 m | 0.1334 → 0.4225 | 0.1299 → 0.4225 |
| Rain | 36 m | 0.0524 → 0.1466 | 0.0573 → 0.1508 |

All four cases repeated byte for byte with camera and weather held fixed. Reviewed the rainy comparison at 36 m. The distant strip retains a little more texture under the filtered sampler. The measurements describe texture contrast in software, with moving-camera and physical-device timing still open.

Candidate `grazing-Rain-36.png` SHA-256 is `a5e132fd82d0bcc875f327faa47033fb5b739c1cc1fefc3681380364f285d375` on WebGL 2 and `d7e0e488a6f4dd720bfb4eec02f2dfe86656f92f894e7b77d929d3159fa6275f` on WebGPU.

Tyre's shoreline remained visible in Low and High at 1.6 m and 42 m on both renderers. The water comparison after a 24-tile floating-origin jump had zero materially changed pixels in the measured crop. The reviewed High WebGPU image at eye height has SHA-256 `58cd1e94cce3d1f93a9064647e4ff58a6b1c6cae73a5de59e4ac1b161744692f`.

The shop-floor regression still matched the dry control inside at Noon and Night. Exposed pavement and boot contact remained visible on both renderers.

## Package measurements

Independent Node 24.24.0 builds produced byte-identical `dist` trees. Both packages passed the original integrity checks and limits of 3.5 MiB raw and 1.2 MiB gzip.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,897,400 | 864,743 | `c19bf1e5330e6ec1081e59a65e33877a2f66792c3f7ea533611bdd1ee046ce38` |
| South | 1,699,558 | 1,248,995 | `bab05ba8550ff0b0640a92ba95ca0238a34dce217a7bad9cb72217509d8c69df` |

South retains 9,296 gzip bytes of headroom. Both standalone pages entered play with native and forced legacy decoding in software WebGL 2. All 347 Node tests passed. The deterministic physics soak completed two identical 72,000-tick passes.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/grazing node tests/render-matrix.js --grazing-pavement
  GPU=$GPU TOWN=1 OUT=/path/to/coast node tests/render-matrix.js --headland
  GPU=$GPU OUT=/path/to/shop node tests/render-matrix.js --shop-floor
done
node tests/packed-browser.js
node tests/readiness.js
```

To reproduce the baseline failure, copy `tests/render-matrix.js` and `tests/studio.js` to a checkout of the parent and run `--grazing-pavement` on WebGL 2. The register counts 16 verified phases out of 30. Phase 07 still needs physical GPU allocations and frame timing at target presets.
