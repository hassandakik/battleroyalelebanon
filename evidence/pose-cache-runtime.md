# Browser-only pose facade and internal worker measurement · Phases 03, 04, 23

2026-12-28 · Linux / Node 24.24.0 · exact parent eccbf2afa03631b49cbeff8518a6198c2800ae42, Windows integration 2b98a32 confirmed in history. Final selected build 0544cd30aca6ef6f.

## Final implementation and regression isolation

The browser creates the original physics simulation through a new client-only facade. It memoizes only repeated public pose reads and always returns independent Rapier Vector3 instances. Read-only operations preserve the sample; every other method invalidates it both before and after the call, including streaming, origin shifts, movement, reset, doors, stance and camera sweeps that may advance the physics world. Future functions are invalidating by default. Internal physics reads and arithmetic are untouched. The complete `src/physics.js` is byte-for-byte identical to the exact remote parent (SHA-256 dfc5dce15de1ed850186ec67c68ba3a850f9e128e66ecbed2e554da77412f4b7), and the only source differences from the instrumented control are new client-physics.js and the browser main.js import/call. The entire server directory matches that control. Neither the air-query guard nor the shared internal pose cache is retained in authority.

The [combined experiment](air-pose-trial.md) and [intermediate shared-source experiment](shared-pose-trial.md) passed exact physics comparisons, but produced repeatable unacceptable worker timing/debt in some runs. The direct-read parent also failed some later Tripoli and Downtown gates. Rather than risk the shared physics hot path, both experiments were discarded; source patches, all failed measurements and raw data are retained separately.

The existing worker diagnostic additionally records total and peak per-human command attempts, thread CPU/wall time in human, bot and packing phases and optional hub interval spikes. CPU time is unknown/null if this API is unavailable; never substituted. Command caps/order and silent-client autopilot are unchanged. Diagnostic data stays out of player reports. The load driver reports premature child exit, not an indefinite wait. `node --test tests/pose-cache.test.js tests/worker-workload.test.js` passed all four focused tests covering independent mutable vectors, refresh after pose changes and possible world steps, direct authority reads, 3,600 exact facade/direct movement ticks with crouch/vault/reset/shift/support probes, and exact profiled/unprofiled outputs including 30/3 command attempts.

## Matched CPU-only diagnostics

With only the new diagnostic copied onto the parent, run `POSE_CACHE=0 node tests/pose-read-cost.js` in the parent, and `POSE_CACHE=1 node tests/pose-read-cost.js` in the candidate. Three alternating independent processes per tree, 24,000 simulation ticks and 192,000 external reads per sample. All six output digests equal 1b4e36a1f0f778eaf5df9f339a4d2a697e396d0aa9392673ec837136af4c4906. Translation API calls including all internal movement reads: 240,114 → 72,114 (69.97% fewer). Median elapsed inside repeated external reads (excluding steps and hashing) 141.229 → 30.590 ms (78.34% lower). Parent totals 141.229/127.345/154.423 ms; client facade 29.900/45.105/30.590 ms. This Node CPU diagnostic does not establish browser FPS or GPU/visual gains.

Run `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 QUERIES=1 node tests/roof-room-cost.js` also areas 0, 1, 100, 200 and 208. All 57,600 paired human reports in 16-human/24-bot actual matches match the exact parent digests, alive/air tick counts, world and air step counts, shared roof mesh bytes and all four Rapier query/API counts. No server speedup claimed. Raw matched [pose and room measurements](pose-cache-samples.json).

## Final build regression qualification


- `npm run check:local` and `node tests/production-package.js` passed 267 tests and unchanged packaging gates. `node tests/physics-size.js --suite` passed the same 267 tests using reduced Rapier, plus 169,200 existing paired movement ticks and 360 paired roof contact ticks. The new 3,600-tick direct/facade match passes on both full and reduced engines. Four default 72,000-tick soaks (two per implementation, `npm run soak` for full Rapier) and two extra browser-facade full-Rapier 72,000-tick soaks (`POSE_CACHE=1 npm run soak`) passed.
- Two independent offline clean builds and the working build matched byte for byte, confirmed with cmp. South 1,255,162 gzip bytes (3,129 headroom), Training 862,815; national map/reduced Rapier/dependencies unchanged. [Foundation evidence](foundation.md). No new browser scene: packed Chromium lacked executable and AF_UNIX is denied. No new raster review, GPU measurements, frame or thermal qualification.
- `POSE_CACHE=1 node --expose-gc tests/national-route.js` completed the 794.210 km sampled national return circuit, 16,587 collision probes, 115 shifts, peak 24 terrain tiles, 16 chunks, six doors, 1,776 collision descriptors and four attached fleet roots. Every logged deterministic route and resource-count field matched the earlier direct-read trial at every stop. [Raw route samples](pose-cache-route.json). This is software streaming verification, not real driving or device memory/thermal qualification.

## Final national and arena timing checks

The final server source and shared physics source are identical to the instrumented control used in the preceding [intermediate trial](shared-pose-trial.md), which itself reproduced intermittent control failures. Run sequentially with no other test processes: `BRL_PROFILE=1 AREA=208 node tests/national-room-load.js`, then 212, then 200; also `BRL_PROFILE=1 AREA=212 DURATION=60 node tests/national-room-load.js`. Maximum supported local national room: 16 humans + 24 bots. Keep p95 strictly below 60 ms, absolute drift strictly below 50 ms, contiguous and sufficiently complete worker trace, final per-client debt no higher than four, sufficient progress and all landings. No threshold or hardware scope altered.

[Raw national results](pose-cache-room-traces.json). All sixteen landed in every run.

| Run | Seconds | Worker p95 ms | Max interval ms | Worker drift ms | Final max debt | Gate |
|---|---:|---:|---:|---:|---:|---|
| final-208-30 | 30.095 | 59.072 | 170.076 | 0.467 | 1 | pass |
| final-212-30 | 30.056 | 57.653 | 288.427 | 144.335 | 3 | worker clock gate |
| final-200-30 | 30.065 | 58.392 | 190.150 | -1.289 | 0 | pass |
| final-212-60 | 60.093 | 62.985 | 378.706 | 600.884 | 12 | incomplete worker trace |

Tripoli and Downtown passed. Baalbek 30-second p95 passed but worker drift failed (144.335 ms). The 60-second repeat missed worker p95 (62.985 ms), drift (600.884 ms) and completeness/progress (final max debt 12). No samples discarded. This occurs with the same authoritative source as the earlier instrumented control, whose later area 208 and 200 samples also failed. Timing is not qualified and no room-wide acceleration established. Worst final Baalbek interval 378.706 ms, human wall 265.909 ms, thread CPU 260.012 ms, no recorded GC overlap, peak per-human attempts six; a separate 355.552 ms interval had just 1.005 ms measured worker cost and zero attempted commands. Both work and interval-delivery scheduling require investigation; not proof of a particular culprit. Next collect replayable per-human movement, Rapier step and streaming/residency phase attribution on the unchanged server, follow with repeated national and full mixed-client gates, without reviving the rejected universal cache.

Final arena test `BRL_PROFILE=1 BRL_FAULTS=1 node tests/load.js --clients=100` passed: 603 ticks, 20.02 Hz, p95 54.74 ms, drift -0.02 ms, max 184 ms, 64 kB/s/client; 1 reconnect, 6 reordered submissions, 6 cross-room isolation checks, 2642 intentionally skipped polls. [Raw arena output](pose-cache-arena-100.txt). Not the full sweep or browser/internet qualification. Phase 23 remains implemented/open.
