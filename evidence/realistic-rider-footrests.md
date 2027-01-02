# Phase 10 – Seated foot, saddle and grip contact

2027-01-02. Build `1fd659733177739d`, starting from live main `f1cad1ee8b32153fdec133a7e3509873c74e2734`, retaining the Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` and the connected national map. Local Debian x86-64, Node 24.24.0 and Chromium 143.0.7499.0 using SwiftShader. Neither software renderer is physical-device evidence. No hosted CI, paid service, release or deployment.

## Implementation and regression

The previous build aligned realistic palms but still used a fixed seated leg pose: the rider's pelvis sank into the saddle and boots could intersect the bike frame, quad and boat floor. Running the new tests against the unchanged parent fails both checks: the realistic Bike pelvis surface is 145.95 mm below the saddle, and the built-in operator's hip does not match the visible seat.

- Bike gains original footpegs and brackets; Quad has broader floorboards. The boat's rear thwart is raised 170 mm with longer supports and its helm is raised 120 mm, so the driver can sit above the deck with knees facing forward and feet planted on the deck instead of below it. These changes stay inside the existing chassis scope. No physics, authority, spawn, handling or seat-transform change.
- Vehicle models return seat, foot-support and grip coordinates in the rider rig frame. The inverse-kinematics solve bends the knees out and forward, preserves flat soles and uses the actual thigh and shin lengths. The built-in full and pooled rigs use these same surfaces, their own limb lengths, and palm offsets. This fixes Low quality and the missing-pack fallback as well as realistic models; non-mounted gait resets the axes touched by the mounted pose.
- Both the local rider and observed teammate use the same contact targets. This is not a full remote-player animation or garment-intersection audit. The character pack binary, outfits, recorded clips and licensing notices were inherited unchanged.

## Local contact measurements

`node --test tests/rider-feet.test.js tests/rider-grip.test.js` checks six realistic figures on Bike, Quad and Boat at three orientations (yaw, slope and bank), entering from a running aim pose. It rays the actual merged model for sole and seat support surfaces, measures skinned vertices (foot/toe-dominant sole and central pelvis-dominant vertices), and checks dismount. The fallback test checks the full and pooled built-in models with the same three chassis/orientation combinations, both palms, both rendered soles and dismount joint reset.

| Measurement | Result |
|---|---:|
| Realistic sole samples | 108, within 10 mm |
| Realistic maximum sole-anchor error | below 0.001 mm |
| Realistic rendered-sole height error range | −0.010 to +2.450 mm |
| Realistic central pelvis height error relative to sampled seat | −3.733 to +10.698 mm |
| Highest knee relative to hip | +20.766 mm |
| Realistic palm samples / maximum gap | 108 / 2.981 mm |
| Built-in full/pooled sole and palm pairs / maximum palm gap | 36 / 0.277 mm |
| Built-in rendered-sole height error | below 0.001 mm |

The palm gate remains 10 mm. Sole contact also requires a 10 mm anchor tolerance and actual weighted mesh vertices within 12 mm of their support, including in-footprint samples. Seat height checks are limited to the central pelvis vertices; the bike's angled saddle and full thigh/clothing intersections are not exhaustively checked. No acceptance threshold was loosened.

## Phase 01 – Package integrity

Two independent detached copies of the parent received the exact source diff and separately ran `npm ci --prefer-offline --fetch-retries=0`, `npm run preview:offline`, and `node tests/production-package.js`. The resulting `dist` trees compare byte for byte. The source diff includes no asset changes.

| File | Raw bytes | gzip bytes | SHA-256 |
|---|---:|---:|---|
| Lebanon-Training.html | 3,623,949 | 2,088,662 | `99a8cc66086794212a1470d05cc963b8b87b082e4120b83533c560e6ebd07563` |
| Lebanon-South.html | 3,329,505 | 2,459,787 | `b3c17c1f1f6ee04cb8256ea632c7720c3300d3448dc4b8be19f3c95f8f1a8258` |
| Web planner | 7,461 | 3,320 | — |

Both standalone files meet the checked-in 4 MiB raw / 2.75 MiB gzip limits previously approved for realistic figures; neither meets the historical 1.5 MiB gzip limit. The separate planner stays below 4 KiB gzip. Relative to the preceding candidate, the added gzip size is 1,142 bytes Training and 815 bytes South.

## CPU pose diagnostic (not a frame-time budget)

`node tests/mount-pose-cost.js` was run separately on the parent and final source with no browser or other test executing. It measures 3,000 seated pose calls after 600 warmups per rig type, rotating and tilting all three chassis, and excludes GPU work, skinning submission, transforms outside the animation call, streaming and network activity.

| Rig | Parent median / p95 (ms) | Candidate median / p95 (ms) |
|---|---:|---:|
| Built-in full | 0.0021 / 0.0145 | 0.0070 / 0.0150 |
| Pooled | 0.0028 / 0.0036 | 0.0106 / 0.0136 |
| Realistic | 0.0070 / 0.0177 | 0.0096 / 0.0385 |

The extra inverse-kinematics solves increase CPU pose work. These are one local sample per revision, not proof of real-device FPS or thermal performance.

## Full regression suite

On the exact candidate source in the first clean install, `node --test --test-concurrency=2 tests/*.test.js` passed **639/639** (0 failed, 0 cancelled, 0 skipped, 365.570 s). The earlier worker-completion watchdog regression passed in 13.957 s without changing its 30-second threshold. That is a fresh uncontended test on this source, not a physical performance qualification.

## Software renderer review

`GPU=0/1 node tests/figure-rider.js` passed both native renderer paths with no page, shader or validation errors. Each renderer checked 30 paired palm/sole contacts (12 two-figure realistic samples, six side-detail samples, 12 built-in/pooled samples). Maximum realistic palm error was 2.981 mm and the worst fallback palm error 0.277 mm; all sole anchor errors were below 0.001 mm. Draw counts and triangle counts agree across the software renderers.

| Two realistic riders and vehicles | Parent draws / triangles | Candidate draws / triangles |
|---|---:|---:|
| Bike | 19 / 34,559 | 19 / 34,751 |
| Quad | 27 / 36,111 | 27 / 36,111 |
| Boat | 15 / 34,607 | 15 / 34,607 |

The bike pegs/brackets add 192 triangles across the two vehicles, without extra draw objects. The fallback fixture counts are 19/41,539, 27/42,899 and 15/41,395 respectively (one detailed built-in model and one pooled model). The boat bench/floor and quad geometry keep the earlier draw count. The stage deliberately lifts the tilted models above the plane; it is not a tyre-ground or hull-draft test.

Reviewed [parent and candidate front views](rider-footrests-1fd65973.jpg) (the parent image is the earlier review from the same fetched revision) and [new side, deck and fallback comparisons](rider-footrests-detail-1fd65973.jpg). The previously low seated figures now straddle the bike/quad and sit above the boat deck; the visible boots align with the supports. The boat's elevated view shows the position near the helm and deck, and no missing figures on either path. Toe overhang on the small bike rest is intentional; precise finger wrapping and all garment intersections are still open. These are software-rendered visual inspections, not independent human or physical-device sign-off.

The actual Downtown free-roam ride (`FIGURE=0/1 GPU=0/1 node tests/grade-ride.js`) passed all four renderer/rig combinations on both uphill and downhill paths: eight first rendered seat frames, 16 palms and 16 soles. Worst palm error 1.630 mm; soles below 0.001 mm; seat-root position error zero, chassis orientation error at most 4.22e-8 radians, camera clearance at least 3.855 m. Touch Ride and keyboard dismount returned to a free, grounded player. Reviewed [all eight gameplay captures](rider-footrests-grade-1fd65973.jpg). Both 72,000-tick physics soaks completed.

Both standalone files also passed `GPU=0/1 node tests/packed-browser.js`: native and legacy decompression on both renderer paths, the pinned physics digest `6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc`, zero HTTP requests, and monotonic South progress (91/87 GL2, 75/82 WebGPU). All eight combinations passed on the first sequential runs without changing the 30-second startup watchdog; this resolves the earlier local reproduction for this run, not the real-device startup budget.

Packaged national regression (`GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js`) passed 27 locations, deferred map requests, Tripoli exploration (34.4363 / 35.8382), manual aircraft exit into the 100-participant local match, healthy touchdown (HP 100), and corrupt map recovery to training. Reviewed [national captures](rider-footrests-national-1fd65973.jpg) including descent at 26 m and landed HUD/road view. This preserves the prior local national route; it does not qualify Phase 16, 22 or 23 on physical hardware or public networking.

The full `GPU=0/1 node tests/figure-browser.js` fixture passed on both renderer paths, including missing, refused, HTML, damaged and truncated cast binaries. Reviewed [posture and close-up sheets](rider-footrests-character-1fd65973.jpg); the other poses and outfit colours remain visible. The detailed rifle geometry and hand wrapping still need improvement. Ten drawn built-in/realistic figures produce 71,523/165,005 triangles. Best of three software frame samples (12 frames each): GL2 570.2/909.6 ms, WebGPU 889.9/2,190.8 ms. These are SwiftShader measurements, not real GPU qualification, and do not meet normal interactive frame targets. No physical-device performance claim.

## Reproduce and continue

Use the pinned Node version, install with `npm ci --prefer-offline --fetch-retries=0`. Set `CHROME` to the local Chromium binary and, for the software Vulkan path on Linux, `VK_ICD_FILENAMES` and the local driver library search path. On the exact source:

- `node --test tests/rider-feet.test.js tests/rider-grip.test.js` (copy the new foot test to the parent to see the failure), `node tests/mount-pose-cost.js`, `node --test --test-concurrency=2 tests/*.test.js`, and `npm run soak`.
- `npm run preview:offline && node tests/production-package.js` in two clean installs, then compare their `dist` trees.
- For `GPU=0` and `GPU=1`, run `OUT=/tmp/rider-review node tests/figure-rider.js`, `node tests/figure-browser.js`, and `node tests/packed-browser.js`. Run `FIGURE=0/1 GPU=0/1 OUT=/tmp/grade-review node tests/grade-ride.js` in all four combinations; create the output folder. Use separate output directories for each run to retain all captures.
- `GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 OUT=/tmp/national-review node tests/national-browser.js` (create output folder).
- `npm run readiness` reports 15/30; `node tests/readiness.js --release` rejects the candidate with the expected 15 vs required 30.

Phase 10 stays implemented/open. There is no independent visual reviewer or physical test device here. Next: remote-player combat/posture and garment/weapon intersection review, then repeat the Low-resolution dusk road stability check and qualify the actual device matrix. The authoritative match, connected national terrain, and local recovery paths were preserved. Other acceptance records remain scoped to their individual builds.
