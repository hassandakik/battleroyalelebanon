# Rejected shared door-state and authority-pose trial

**Not the final candidate.** The shared physics and soldier source changes were rejected after contemporaneous ordinary HTTP clock failures; final authority sources are restored to the exact parent. The trial is retained for reproducibility.

## Exact source and scope

Parent `2b48ef7995918f0df004fe86602b5de3523eb2ef`, tree `12d35daec716c2137b0176a36ce2dc8db285e4b6`. Fresh main includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` (behind 0). Linux, Node 24.24.0. No deployment, hosted CI, paid resources, asset or dependency changes.

Each physical door retains its own last synchronized open state; the flag can be shared by multiple independent physics worlds, but a world only updates Rapier when its own state differs. All enable/disable operations still go through the original private collider, including interactions and reset. The previous shared-flag reset regression remains covered. The authoritative soldier also reuses the exact pose that was already sampled immediately before calculating speed for its position publication. This is not a persistent authority pose cache; every later report and sight query still reads current physics.

The red-first two-world door regression initially counted 2,880 unnecessary enabled-state WASM reads; after the change it verifies zero redundant reads, correct shared flag updates in both worlds, interaction, immediate reset, removal and re-addition on the next ordinary physics tick. All three interior tests pass, including the original apartment/balcony/roof route. No step, controller, collision shape, streaming radius, command cap or timing threshold was removed or relaxed.

## Targeted and actual-authority replay

[Raw matched trial measurements](door-authority-trial-samples.json). Run `node tests/door-poll-cost.js` in three independent alternating parent/candidate processes (copy only the diagnostic into exact parent). Each samples 480,000 polls over 16 independent physics worlds in six actual area door layouts, toggling a shared door each 200 ticks and hashing ray outputs. The parent called Collider.isEnabled 1,280,000 times per process; candidate zero. Ray digest identical across all six processes. Median isolated elapsed 95.403 → 53.572 ms (43.85% less); includes real shared flag changes and measured polling work, not whole-room CPU, browser FPS or GPU timings.

Run `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 QUERIES=1 SOLVER_PROFILE=1 node tests/roof-room-cost.js` (repeat for 0, 1, 100, 200, 208, 212). All 57,600 paired complete human reports in six real 16-human/24-bot matches match byte-for-byte by JSON digest, including alive/air counts, world and air step counts, roof mesh bytes and original ray/shape/intersection counts. Collider enabled reads 153,600 → 0, body translation calls 556,863 → 499,263 (57,600 fewer). A separate unprofiled candidate Baalbek comparison has identical report digest and counters. Per-room elapsed p95 varies in both directions; no claim of sustained room-clock improvement.

The diagnostic separately measures elapsed public Rapier World.step and KinematicCharacterController.computeColliderMovement calls. The following p95s are summed per replay tick after all humans have landed, not single calls, thread CPU or GPU measurements.

| Area | Parent whole-tick p95 ms | Candidate whole-tick p95 ms | Candidate grounded World.step p95 ms | Candidate grounded controller p95 ms |
|---|---:|---:|---:|---:|
| Downtown (0) | 10.219 | 11.025 | 3.547 | 4.969 |
| Hamra (1) | 10.354 | 7.931 | 2.588 | 3.692 |
| South (100) | 9.123 | 6.628 | 1.544 | 2.299 |
| Downtown national (200) | 7.199 | 13.356 | 4.099 | 6.693 |
| Tripoli national (208) | 11.022 | 7.776 | 2.325 | 2.724 |
| Baalbek national (212) | 5.306 | 7.689 | 2.984 | 4.358 |

The controller remains the larger of these two grounded per-tick stages on the candidate samples. Do not infer an isolated cause from elapsed time: scheduler pauses, instrumentation and other work can contribute.

Added separate opt-in worker solver timing via `BRL_SOLVER_PROFILE=1`, reporting world step and controller calls, aggregate elapsed time, max call time and thread CPU time (or null if unavailable). The wrappers are synchronous, only active during an instrumented worker match step, retain receiver/arguments/results, and restore both methods in finally, even when step throws. The normal worker does not install the wrappers. These are exclusive public API call measurements, not an independent estimate of WASM-only CPU; timing overhead is included. A new 320-tick paired real-match test verified complete report parity, actual movement/step counts, finite bucket values and restoration on success/failure.

## Trial software verification (not release acceptance)

Build `151e55e055dc53ff`, staged source/test tree `59cbf3befc08febcd36fb2af7e9dc3e30a1d439d`. Final `taskset -c 0-2 npm run check:local`, `node tests/production-package.js`, `taskset -c 0-2 node tests/physics-size.js --suite`, direct and browser-facade `npm run soak` completed. All 273 tests pass on each full and reduced Rapier implementation, 150 seeded rooftop matches, all 27 districts and all 27 national starts, 169,200 paired movement ticks, 360 paired roof contact ticks, and six 72,000-tick direct/facade soaks. [Selected red, green, build and parity output](door-authority-trial-regression.txt).

The direct and facade national streaming circuits both returned to Tripoli after exactly 794.210 km, 16,587 probes and 115 shifts. All 28 town records agree on route and resource counts; maxima 24 terrain tiles, 16 chunks, six doors, 1,776 solid descriptors and four visible vehicle models. [Raw route records](door-authority-trial-route.json), `node --expose-gc tests/national-route.js` and `POSE_CACHE=1 node --expose-gc tests/national-route.js`. This is software route validation, not physical vehicle driving or GPU memory.

Two separate offline installs/builds and the working package matched all three output files byte for byte. Training 1,875,354 raw / 862,836 gzip bytes; South 1,699,990 raw / 1,255,197 gzip (3,094 bytes of unchanged budget headroom). The trial package is not the retained Phase 01 build. Existing engine size warning remains. Chromium launch attempted on this exact build, but installed wrapper cannot execute missing Chromium, exit 127, and AF_UNIX creation returns EPERM. No fresh renderer screenshots, audio review, internet scale or physical-device qualification. Read-only TriggerCMD command-list check returned "No computers found for this user"; no remote device command was created or run.

## Sustained HTTP trial: reject the shared changes

Exact parent build b638b34707d9f4d2, trial 151e55e055dc53ff. Actual loopback HTTP rooms with 16 humans and 24 bots. Ordinary runs were sequential and paired with exact parent controls; both use the existing first room seed and unchanged clock, drift, contiguous worker progress, debt and landing assertions. No samples discarded. The candidate missed three of four ordinary tests while the contemporaneous exact parent passed all four. The old shared authority code is retained, not the apparently cheaper shared door/pose trial. Earlier runs showed environment variability, so this comparison is evidence of timing risk, not proof of a specific causal bottleneck. The nested instrumented run is diagnostic only.

| Run | Worker intervals / lobby ticks | Worker p95 ms | Worker drift ms | Final max debt | Landed | Outcome |
|---|---:|---:|---:|---:|---:|---|
| candidate-212-solver60 | 1202 / 1202 | 61.450 | 1.570 | 0 | 16/16 | worker clock gate |
| parent-212-60 | 1201 / 1201 | 58.944 | 2.198 | 1 | 16/16 | Pass |
| candidate-212-60 | 1201 / 1201 | 60.349 | 0.409 | 1 | 16/16 | worker clock gate |
| parent-212 | 601 / 601 | 57.683 | 2.334 | 1 | 16/16 | Pass |
| candidate-212 | 594 / 600 | 59.076 | 300.290 | 6 | 16/16 | worker clock gate |
| parent-200 | 601 / 602 | 56.691 | 24.701 | 1 | 16/16 | Pass |
| candidate-200 | 601 / 602 | 58.853 | 3.348 | 1 | 16/16 | Pass |
| parent-208 | 602 / 602 | 58.902 | 1.837 | 0 | 16/16 | Pass |
| candidate-208 | 599 / 601 | 61.404 | 100.080 | 2 | 16/16 | worker clock gate |


All paired-candidate ordinary runs landed all 16 humans. The candidate's 100-client arena fault test passed (p95 54.03 ms); this does not rescue the national worker failures. [All exact lobby/worker timing series and result records](door-authority-trial-gates.json.gz); worker tuples are id, tick, interval, cost. [Complete nested detail trace](door-authority-trial-solver60.json.gz). [Arena result](door-authority-trial-arena.txt). The exact rejected source changes, including the tests and instrumentation on the named parent, can be reconstructed with `base64 -d evidence/rejected-door-authority.patch.gz.base64 | gzip -dc | git apply` in a clean parent checkout (copy the patch file first).

Nested Baalbek 60-second trial: world-step p95 sum 4.174 ms wall/4.923 ms measured CPU, controller 5.902/6.371 ms. Per-call instrumentation overhead is included. Worker p95 61.450 ms failed; all 1,202 intervals and progress retained. In the two largest grounded intervals (158.938 and 148.916 ms), human wall time 113.849 and 105.915 ms, the dominant public stage was actually *stream* (93.672 and 90.942 ms), not walk (19.403 and 14.282 ms); recorded GC overlap 15.254 and 9.874 ms. Controller and world-step timings do not explain the full stream cost. Investigate residency collider creation/removal and terrain/roof meshes under a replayable affected command stream; do not change solver resolution or skip steps speculatively.

The retained implementation isolates unchanged-door polling in the browser facade only, leaving src/physics.js, src/soldier.js and server/district-game.js byte-for-byte identical to the parent. See [retained evidence](door-browser-runtime.md).
