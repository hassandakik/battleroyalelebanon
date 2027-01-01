# District smoke edges

Build `74510c3aae723f93` starts from `285b1710f819f7678df226d4c387caf793a86be1` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Smoke now blends into its surroundings as each puff approaches a grazing view angle. The shader applies the fade to both sides, so dense smoke is visible from inside a puff. The existing puff geometry, growth and expiry timings, and match visibility and hit rules are preserved.

## Visual comparison

The fixture renders the actual Sidon match scene at 640 × 430 with a mature cloud. Clear and smoky noon captures use the same camera and match tick. The test isolates the left smoke edge against the storefront by taking the maximum RGB difference from the clear capture at each pixel. It takes the peak neighbor-to-neighbor change at the edge in each of 42 rows and reports the median on the 8-bit channel scale.

| Software renderer · Chromium 143.0.7499.0 | Parent | Candidate | Rows |
| --- | ---: | ---: | ---: |
| WebGL 2 | 89 | 48 | 42 |
| WebGPU | 89 | 48 | 42 |

The regression requires a median of at most 60 across at least 35 rows in this fixture. This is a scene-specific visual check. The comparison captures show softer outlines, the dense cloud still hides the storefront from inside, and the reticle and HUD remain visible. The WebGPU night-fog view also kept the smoke readable against the storefront. Growth, steady frames with zero matrix rewrites, compaction, fade and expiry were checked locally.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,975,642 | 895,054 | `2ee537ae1817a22c40984f267c6e7bb770a3f52c970815e8335fc3e57bc2c9a1` |
| South | 1,737,309 | 1,274,277 | `b65adf303d0937635e76de06b064f41fef0668cf1c332be7039da84e37b5f232` |

An independent pinned install and build matched the entire `dist` directory byte for byte. The 3.5 MiB raw and 1.5 MiB gzip package budgets passed. South is 15,986 bytes above the original 1.2 MiB ceiling. All 465 local tests passed, and both physics soaks completed 72,000 ticks. Training and South both started offline on software WebGL 2 with native and fallback decoding. The release check still blocks release at 16 verified phases, 13 implemented with open acceptance and one prototype.

## Reproduce

Use Node 24.24.0 and Chromium. The browser fixture runs on the local Vite server and captures the actual scene. Copy the test into a checkout of `285b171` to reproduce the earlier edge score. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-smoke-edges
mkdir -p "$OUT" "$OUT/night"
GPU=0 node tests/district-smoke-browser.js
GPU=1 node tests/district-smoke-browser.js
OUT="$OUT/night" GPU=1 PERIOD=Night WEATHER=Fog node tests/district-smoke-browser.js
GPU=0 node tests/packed-browser.js
npm run readiness
```

Hardware frame time and the 20-minute endurance run remain open for Phase 04. Include repeated overlapping smoke, close and distant views, and night fog in the physical comparison.
