# Preserve connected-road paint in low-resolution dusk driving

2027-01-02 · Phase 06 (open) and Phase 01. Tested build `c311c0e18f3eee2e` was developed from freshly fetched main `c4b6b65d67810f918527368833f84e6a2bbe81ad`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. National map data, collision, vehicle physics, qualification and recovery logic are unchanged.

The shared regional road painter now gives major arterial centre stripes a 0.46 m footprint (previously 0.32 m) and their edge guides 0.30 m (previously 0.22 m). The secondary centre stripe remains 0.32 m; the existing 3 m paint / 4 m gap, phase, road widths, verge and road IDs are preserved. These are stylized game markings, not a claim about real road dimensions. Connected towns and countryside use the same 8x anisotropic color-map sampler (previously 4x), including recycled countryside maps. The fixed sampler matters because the WebGPU renderer allocates it once, even when the pooled canvas changes. Local unconnected district maps retain 4x. Existing canvas sizes, mip chains, geometry, texture count and draw passes are unchanged; higher anisotropy may increase hardware sampling cost.

## Reproduction

Node 24.24.0, pinned npm dependencies, Chromium 143.0.7499.0/SwiftShader; software WebGL 2 and WebGPU. No hosted CI, physical GPU, phone or external deployment.

```sh
npm ci --offline --no-audit --no-fund
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
node tests/soak.js
POSE_CACHE=1 node tests/soak.js
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-dusk-south node tests/render-matrix.js --road-dusk
  GPU=$gpu OUT=/tmp/brl-dusk-national node tests/render-matrix.js --road-dusk --national
  GPU=$gpu OUT=/tmp/brl-join-south node tests/render-matrix.js --road-join
  GPU=$gpu OUT=/tmp/brl-join-national node tests/render-matrix.js --road-join --national
  GPU=$gpu OUT=/tmp/brl-wet node tests/render-matrix.js --wet-seam
done
GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js
node --test --test-name-pattern='completed connected match keeps its final snapshot' tests/worker-recovery.test.js
for gpu in 0 1; do
  for area in Training South; do
    for decoder in native fallback; do
      GPU=$gpu PACKED_AREA=$area PACKED_DECODER=$decoder node tests/packed-browser.js
    done
  done
done
npm run readiness
```

Repeat the build/packaging commands in a separate clean checkout with the same lockfile and compare `dist` with `diff -qr`. To reproduce the paint regression, copy only the candidate's `tests/studio.js` and `tests/render-matrix.js` into a checkout of the exact parent and run the new dusk fixture. Its JSON is written before the contrast assertions; the parent is expected to fail those assertions. The unchanged older road-join test still enforces at most three phase mismatches per side.

## Dusk contrast and stability

The fixture renders Low at 480×300 with MSAA disabled, at fixed Sunset and Clear/Rain states. For both maps it starts 55 m outside Sidon's north town boundary and drives across at 18–29 m/s. At each of four checkpoints (0, 80, 145, 205 physics ticks; total 91.61 m), seven poses offset the camera laterally by −45, −30, −15, 0, +15, +30 and +45 mm. The probe tracks the same world-space positions in the middle of actual regional dashes, projects into the frame, and bilinearly samples screenshot luma (0–255 code values). Contrast is centre paint minus the mean of asphalt 1 m to either side. Variation is the range across the seven poses, averaged among the probes in each distance band. Dash centres are 6–42 m ahead along the road, with probes at centre and ±0.65 m along each dash; near is below 20 m and far is at or above 20 m. This isolates camera sampling, not changing weather or continuous frame pacing.

All four map/renderer combinations run eight checkpoint/weather groups with seven screenshots each (224 frames per build). The diagnostic requires near/far mean contrast ≥60/40 in Clear, ≥30/11 in Rain, and mean absolute luma range ≤6 and relative range ≤13% of mean contrast. It checks the same probe IDs in each pose; the prior road-join gap/stripe classification is a separate assertion. The exact parent fails the contrast gate (South WebGL 2: first Clear checkpoint 47.78 near, 29.33 far).

| Map / software renderer | Worst Clear near, parent → candidate | Clear far | Rain near | Rain far | Worst relative range |
|---|---:|---:|---:|---:|---:|
| South WebGL 2 | 47.78 → 71.59 | 29.33 → 47.83 | 21.65 → 33.92 | 5.88 → 12.24 | 16.13% → 10.60% |
| South WebGPU | 51.44 → 71.02 | 31.34 → 51.03 | 28.29 → 33.47 | 6.44 → 13.19 | 15.07% → 10.07% |
| National WebGL 2 | 48.81 → 73.39 | 34.18 → 54.78 | 19.00 → 32.27 | 10.98 → 17.95 | 7.73% → 5.58% |
| National WebGPU | 52.82 → 73.46 | 37.60 → 59.36 | 25.00 → 31.22 | 11.93 → 19.66 | 7.48% → 5.58% |

Across all 64 band summaries, unweighted mean contrast rises 41.257 → 59.043 (+43.1%). Mean relative variation drops 4.18% → 2.87%. Mean absolute variation rises slightly, 1.416 → 1.482 (+4.7%), so this is improved contrast and relative stability, **not** a claim of reduced absolute shimmer everywhere. The 32 matched checkpoint/weather observations have identical draw-call, triangle and renderer texture counts before and after. No GPU allocation or hardware frame-time claim.

The national fixture also follows the next real segment with the game's motor and collision checks for 720 ticks in Low/Rain, not by teleporting between frames. Both renderers cover 340.51 m, crossing the town border and a bend, reach 29 m/s, finish at 100 vehicle HP and stay within 1.5 m of the intended lane at all seven checkpoints (observed maximum 0.20 mm at those checkpoints). Peak sampled resource counts: 75 draws, 64,325 triangles, 32 renderer textures, 123 renderer geometries. Static weather is deliberately held during these checkpoints; this is a route and visual regression, not an endurance or thermal measurement.

Reviewed paired Clear and Rain entry/exit captures across all combinations and the seven national travel frames on both backends. Yellow dashes remain more visible at the grazing angle in rain, including the next city segment. Some close paint and verge edges remain soft because the connected textures are 2 and 3 texels/m; this is not a finished physical-device or independent human visual acceptance.

The [per-checkpoint CSV](connected-road-dusk.csv) retains the matched parent/candidate measurements. Two independent executions of both map matrices returned identical JSON and the selected PNGs byte for byte. An intermediate width-only South WebGL 2 experiment retained the 4x sampler and met the new contrast/stability gates, but retained less far detail at the rainy town exit (21.75 versus 28.10 with 8x). The sampler choice remains subject to actual hardware frame-time and resource qualification.

| Reviewed PNG (Rain, 205 ticks, zero camera offset; or final travel checkpoint) | SHA-256 |
|---|---|
| South WebGL 2 | `90fc225a086df54d5fc961ac24ddb3179b3b8b6295a7f4b9b86745de8628fed2` |
| South WebGPU | `62cae521880bae80c345deb9fea05e35728fc2bfbe21cf565a498a0dc8f31407` |
| National WebGL 2 | `4e239936903eea967eadcc71773d27314c1193556a431516b1a08defc1d17069` |
| National WebGPU | `2e7a379ff219bc0e8174e5cb07c8c7e6e25d73f154b3e32bff3e591aeb211241` |
| National travel WebGL 2 | `28a8b1e62fb8551448871eb4e11e232eaaa4d8dcdb2e9690d52c44bfa85bfbdc` |
| National travel WebGPU | `33d0fa33643e7213de0c7bcec7bfcb9d0f3d4ef41f69d209a8caf21ff008d531` |

## Existing road and terrain regression gates

The high-quality wet join drive passed on both maps and both software renderers. The underlying texture phase test allows ≤3 mismatches per side; no change to that threshold.

| Map / renderer | Countryside mismatches | Town mismatches | Compared samples |
|---|---:|---:|---:|
| South WebGL 2 | 0 | 0 | 64 |
| South WebGPU | 0 | 0 | 64 |
| National WebGL 2 | 1 | 0 | 71 |
| National WebGPU | 0 | 0 | 71 |

Reviewed the four high-quality wet join views as well. The repeated wet join views are byte-identical at their respective join checkpoints and the clear-to-rain visual difference still passes. The existing wet-terrain seam test passes in both backends (median luma jumps 2 Clear / 3 Rain). The unit regression verifies arterial versus secondary width, edge location, original dash phase and gap, dirt-track exclusion, reset of Canvas state and matching connected-town / pooled-terrain mip sampler settings.

## Package verification

Two independent clean pinned offline builds match byte for byte. Both standalone pages pass the current approved production budgets. Pinned dependency metadata and exact payload reconstruction checks passed. The independent `dist` trees are byte-identical and pass release/package checks. All limits remain the owner-approved 4 MiB raw and 2.75 MiB gzip per standalone page; web planner 4 KiB gzip.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 4,009,674 | 2,342,210 | `95de9e00294bce663a0300dd3b00a45131ed0bddf115ae3e4fc4b720763e1cd2` |
| South | 3,664,576 | 2,705,816 | `4aff6c61ccf9077b29b41456001a12403cec229f72dd94e252f683e5c9c650f4` |

The Training and South pages grow respectively by 13 and 40 gzip bytes over the exact parent. Web planner is 7,574 raw / 3,381 gzip bytes, unchanged.

The packaged national WebGL 2 browser scenario loaded Tripoli, entered battle in Sidon, deployed and landed in Rain at HP 100, then returned to Training after a deliberately corrupted national map response. The first run, alongside other renderer/tests, timed out at the unchanged 90-second wait for the low parachute checkpoint. A fresh browser without competing renderer runs completed the exact same checks and deadlines. Retain the original timeout in the record; this is not a physical performance qualification.

Both deterministic physics soaks completed two 72,000-tick passes each (default and POSE_CACHE=1). The combined 740-test Node suite passed 739 with zero assertion failures and one cancellation: the connected final-snapshot/replacement worker test hit its unchanged 30-second timeout. All new road regressions, national geometry, terrain joins and streaming tests passed.

The isolated final-snapshot test then passed on both the candidate (25.36 s test-body duration) and exact parent (23.09 s), under the original 30-second timeout. The combined-suite cancellation remains a timing concern, not an asserted full-suite pass.

The initial eight isolated standalone renderer/decoder checks passed six: both pages on software WebGL 2 with native and fallback decompression, and both Training paths on software WebGPU. South WebGPU hit its unchanged 30-second startup gate with both decoders. Alternating exact-parent (`b7295838b2aeb62d`) and candidate native checks, under the same software rendering flags, produced one out of three passes on the parent and one out of four passes on the candidate (including the initial candidate run). The final candidate native retry passed the complete check including progress stages, exact embedded physics fingerprint and entering play. The parent native failures and candidate failures include cases where Start became enabled just after the original deadline; no page/shader errors were reported. All three candidate fallback attempts and the exact-parent fallback attempt timed out. These results demonstrate an existing timing-sensitive startup gate, not equivalence of runtime costs or a passed full matrix.

An additional fallback-only diagnostic kept the first 30-second selector wait unchanged. After its failure it observed the late page (bounded 120-second *diagnostic* wait) and ran the existing remaining assertions; all passed, including 89 progress updates, both scene stages, the exact embedded physics digest, visible HUD and no page errors. The diagnostic still exited 1. To reproduce without modifying the acceptance test, copy `tests/packed-browser.js` temporarily alongside the original, add `let late=false` before browser launch, replace only the timeout catch's `throw error` with `late=true; await p.waitForSelector('#start:enabled',{timeout:120000})`, and append `if(late)process.exitCode=1` after browser closure. Run that temporary copy with `GPU=1 PACKED_AREA=South PACKED_DECODER=fallback`, then remove it. Do not treat late functionality as having passed the 30-second gate: the unchanged matrix remains **7/8**, and Phase 02 startup investigation remains open.

## Status and next steps

`npm run readiness` returns 15 of 30 documented verified phases; the release gate returns exit 1 (15 versus 30). Phase 01's repeatability and package checks were reverified; Phase 06 remains implemented/open. There are 14 implemented/open phases and one prototype (30), not 30 production-ready phases. No threshold was weakened. The software samples do not establish performance on the required physical iPhone Safari, lower-end Android Chrome, and GPU-backed desktop device matrix. Obtain physical frame/resource measurements including the higher sampling cost, and independent visual review. Continue Phase 10 arm/stock, steep sidearm, transient toe/slope clearance and Phase 02 software startup profiling without changing acceptance timeouts. No CI, publication or deployment was initiated.
