# Moving district shadow border

2026-12-30 · Phase 06 software lighting and Phase 01 package checks on build `df82643c97a4348f`. Started from live main `55fae961997d0f1332a06ef2689a328778527f03`, which includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The district light retains the 60 m orthographic projection and its 1,024 × 1,024 depth map. It blends the existing filtered shadow with full light over the final six metres on each side of the projection. There is no extra shadow map or additional depth sampling. The static Rooftops filter stays as before.

## Dawn comparison

A browser fixture moves the tracked shadow camera relative to one fixed receiver. It holds the visible camera, sun and caster still so the 8 × 8 centre crop measures the same point throughout. Values are the difference in mean green-channel levels from the shadows-off control. The exact parent failed the outer-band check. Both software Chromium 143.0.7499.0 renderers gave the same candidate measurements.

| Light target offset in metres | Parent WebGL 2 | Candidate WebGL 2 and WebGPU |
|---:|---:|---:|
| 0 | 6.00 | 6.00 |
| 24 | 6.00 | 6.00 |
| 26 | 6.00 | 4.98 |
| 28 | 6.00 | 2.00 |
| 30 | 3.09 | 0.28 |
| 32 | 0.00 | 0.00 |

Reviewed the 28 m before and after. The baseline shows a diagonal clipping line across the caster's shadow. The candidate shadow blends into the matte ground. SHA-256 for the baseline WebGL 2 image is `4e3b36097874d8f6c5f8b313470f69d579bbaa18bb881cc8cbb117e286a74feb`. Candidate hashes are `07456c101831023c00a1645657782c46afc0288f257879b27d30048b636016d7` for WebGL 2 and `3e8d9384ec7e2a45606cab14d306b637e8e1f32cd0a595f27fad494165902bbf` for WebGPU.

## District movement and packaged play

Downtown camera pans passed at Dawn, Noon, Sunset and Night on both backends. Fractional shadow slip stayed below 1.14 × 10⁻¹³ texels. The Naqoura checks passed all four presets before and after a floating-origin shift, with at most 3.01 × 10⁻¹⁰ texels of drift and 88 materially changed pixels in the 28,800-pixel crop against the existing limit of 120. Disabling shadows changed measured pixels in every preset.

Reviewed Downtown Dawn on WebGL 2 and Sunset on WebGPU. Signs and near curb shadows remain visible. SHA-256 values are `6ee11b8649a012f58dee212df81f4860f8351b1f74aaf1d1053c2de606a530ee` and `039fa259dc1bcfaa238231f806c488559f9f78beaaf3ef6b620c06364760aaf4`, respectively. Actual packaged Downtown night rain started, rendered, paused and returned to the menu on both renderers. Reviewed both gameplay captures.

## Package measurements

Node 24.24.0 built the same `dist` bytes from a separate install. Both integrity checks and the existing caps of 3.5 MiB raw and 1.2 MiB gzip passed.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,896,932 | 864,443 | `571046109e039e86f26261094b77a491835598cfc6e5ea82f825696dcb0a065d` |
| South | 1,699,351 | 1,248,848 | `85e41f63c1decac9550fc98d1fa319bea9e789edda4a6b4540051b14a14e3b81` |

South retains 9,443 gzip bytes of headroom. Training and South booted and entered play with both native and forced legacy decoding on software WebGL 2. All 347 Node tests passed. The deterministic physics soak completed two identical 72,000-tick passes.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json AREA=0
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/edge node tests/render-matrix.js --shadow-edge
  GPU=$GPU OUT=/path/to/pan node tests/render-matrix.js --shadow-pan
  GPU=$GPU OUT=/path/to/recenter node tests/render-matrix.js --shadow-recenter
  GPU=$GPU OUT=/path/to/night node tests/wet-pavement-game.js
done
node tests/packed-browser.js
node tests/readiness.js
```

For the failing parent comparison, copy the candidate's `tests/render-matrix.js` and `tests/studio.js` to a checkout of the parent and repeat `--shadow-edge` on WebGL 2.

Software graphics evidence leaves the Phase 06 hardware and frame-time gates open. The register counts 16 verified phases out of 30.
