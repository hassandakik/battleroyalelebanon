# Update field HUD visibility only when it changes

Phase 04 supplement for build `9cddab8cb8942c9d`. Parent `22c4b06e8ca9de2dcad2f9e4ccc36e84a64ce8c4` includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The field HUD used to reassign visibility every rendered frame. Writing an already-present `hidden` attribute still creates a mutation record. The field renderer now checks the existing value before it writes. The original visibility conditions for ground combat, vehicles, aircraft and spectating still apply.

## Browser workload

The comparison observes the same twelve HUD elements for twelve animation frames in the same packaged Sidon flow. It uses Chromium 143.0.7499.0 and SwiftShader.

| Sidon state | Parent WebGL 2 | Candidate WebGL 2 | Candidate WebGPU |
| --- | ---: | ---: | ---: |
| Ready before loot | 60 | 0 | 0 |
| Optic raised after loot | 48 | 0 | 0 |

Counts measure DOM work and do not establish a physical frame-rate or memory gain.

Both software renderers passed loot, optic, reload, resize, simulated cutout, vault feedback and resume checks. Both also passed aircraft exit and manual chute checks. Downtown's WebGPU run changed the field control to Brake, stopped the moving vehicle with Enter and Space and left Seat activation independent. I reviewed the parent and candidate compact HUD, reload, parachute and vehicle screenshots. All 349 Node tests and both deterministic 72,000-tick physics passes succeeded.

## Packages

Both offline packages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and the payload integrity checks. A separate lockfile install and build produced identical `dist` bytes. South retains 8,349 gzip bytes.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,033 | 866,298 | `3082394540a73a5cd56519c2af3374b666ab36848066c8f8d4b2e49131e0a162` |
| South | 1,701,091 | 1,249,942 | `5023b6f1749a9feca861aae1908c10ea2e2840ed92410b594e52fd4589b8b79f` |

## Reproduce

Use Node 24 and Chromium 143.0.7499.0. Set CHROME and the SwiftShader Vulkan manifest (VK_ICD_FILENAMES). Set OUT to an existing directory for captures. To run the paired parent comparison, set OFFLINE_PAGE to its packaged Training HTML and HUD_BASELINE=1.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  node tests/compact-field.js
  node tests/flight-browser.js
done
GPU=1 node tests/vehicle-brake.js
npm run readiness
```

Phase 04 stays open for the documented physical frame-time, thermal and memory checks.
