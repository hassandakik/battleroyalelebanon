# Browser-only door polling and measured worker solver stages

Parent `2b48ef7995918f0df004fe86602b5de3523eb2ef`, exact tree `12d35daec716c2137b0176a36ce2dc8db285e4b6`. Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` confirmed in live main (behind 0). No paid resources, hosted CI, published game, copied assets, or dependency changes.

## Retained gameplay optimization

The browser facade now skips repeated physical door polls when its watched door records are unchanged. It keeps the actual authority src/physics.js, src/soldier.js and server/district-game.js byte-for-byte at the original parent. It tracks the same private door references as the original simulation, snapshots shared open flags only after a successful full synchronization, and invalidates on interaction, reset (including reset through a fall), addition and removal. User-space door changes can occur separately in each physics world: each facade compares its own last synchronized flags. The original physics code remains the only code that changes colliders, applies door states and advances the world. A non-array iterable, failed mutation or unclassified future operation falls back to actual polling and releases the watched references. No physics steps, contact tests, thresholds, movement commands, or rendering quality levels were removed. The existing pose cache still invalidates around all prior mutators.

The red-first actual two-world Rapier regression produced 2,928 enabled-state queries after 48 baseline queries (2,880 redundant); the retained facade makes no additional queries for the 60 unchanged polls and correctly applies shared flags, local interaction, fall/reset, remove/add, an unregistered added door and non-array iterable fallback. The original interior route and shared-flag reset regression are retained.

[Raw measurements](door-browser-samples.json). Run `POSE_CACHE=1 node tests/door-poll-cost.js` (copy diagnostic into exact parent) across three alternating reverse-order candidate/parent processes. Each samples 480,000 polls in 16 independent physics worlds over six actual area door layouts and toggles flags every 200 ticks while hashing ray outputs. Identical ray digest in all six final runs. WASM Collider.isEnabled calls 1,280,000 → 6,400 (99.50% fewer). Median elapsed 110.733 → 81.839 ms (26.09% less). The first generic wrapper was rejected because median actual time increased despite the same read reduction; final specialization avoids repeated wrapper dispatch and callback allocations. This is a CPU-side isolated door-poll diagnostic, not FPS, GPU timing, or whole-room performance.

A prior shared authority door state/pose experiment produced complete matching reports and isolated CPU savings but missed three of four ordinary maximum-human HTTP gates while the exact contemporaneous parent passed all four. It was rejected rather than shipped. [Full rejected trial evidence](door-authority-trial.md), including exact patch and timings. No thresholds changed. The retained source isolates the improvement to the client facade. The authority worker also acquires optional Rapier solver instrumentation described below; no wrapper is installed in normal rooms.

## Optional worker diagnosis

`BRL_SOLVER_PROFILE=1` records the per-step sum, maximum call time, count and thread CPU time (null if unavailable) of World.step and KinematicCharacterController.computeColliderMovement. It restores both prototype methods in finally after the synchronous worker step, even on failure. The existing local physics-stage profile remains independently opt-in. No profile data appears in player snapshots. A 320-tick real-match parity test compares all complete reports with ordinary simulation and checks actual solver calls, metric validity, and restoration following both success and intentional throw. CPU/wall measurements include instrumentation overhead; this is a diagnostic, not hardware. The retained command replay driver can also separate both wall stages with `SOLVER_PROFILE=1`.

## Retained build verification

Final build `283f4c95f64cd0f6`, exact staged source/test tree `3deb3abe7227d19081c8c7b5d498c157b43cda95` before evidence-only updates. `taskset -c 0-2 npm run check:local`, `node tests/production-package.js`, `taskset -c 0-2 node tests/physics-size.js --suite`, direct and facade `npm run soak` passed. All 273 tests on each full and reduced Rapier, including 150 seeded rooftop matches, all 27 districts and national starts, 169,200 paired movement ticks, 360 paired roof ticks and six 72,000-tick soaks passed. [Selected raw red/green, test and build output](door-browser-regression.txt).

Retained authority still matches all 57,600 exact human report digests in six 600-tick, 16-human/24-bot district matches, alive/air counts, world/air step counts, roof mesh bytes, and all five Rapier query/API counters, including enabled and translation calls, against the exact parent. [Paired samples](door-browser-authority.json). Reproduce with `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 QUERIES=1 SOLVER_PROFILE=1 node tests/roof-room-cost.js` and areas 0, 1, 100, 200, 208. Whole-tick timings vary; no sustained server acceleration claim.

Both direct/facade national streaming circuits completed 794.210 km, 16,587 probes, 115 shifts and all 28 town records match for distance and resource counts. Peaks 24 tiles, 16 chunks, six doors, 1,776 solid descriptors and four visible vehicle models. [Raw route records](door-browser-route.json). Run `node --expose-gc tests/national-route.js` and `POSE_CACHE=1 node --expose-gc tests/national-route.js`. This is software simulation, not actual road driving, GPU or thermal qualification.

Two independent clean offline installs/builds produced byte-identical HTML pages and unchanged national map to the working build. Training 1,876,062 raw / 863,152 gzip bytes and South 1,700,333 raw / 1,255,478 gzip (2,813 bytes headroom). [Phase 01 exact build evidence](foundation.md). No new dependency or asset. Browser launch attempted but installed executable missing and AF_UNIX denied; no new screenshots, listening review, physical-device evidence or Internet-scale qualification. Read-only TriggerCMD list returned "No computers found for this user." No remote command created or run.

## Retained sustained room verification — phase 23 stays open

All sequential 16-human/24-bot loopback HTTP tests on the retained build (283f4c95f64cd0f6), exact parent controls on b638b34707d9f4d2, with the original 20 Hz hub/worker checks, worker p95 strictly under 60 ms, drift strictly within 50 ms, contiguous worker progress, landing and debt limits. No tests run concurrently during timing windows; unrelated host workload and arrival timing can still vary. Each of the six ordinary retained tests landed all 16 humans and kept final max debt at most two; only Downtown passed the entire gate. Both late exact-parent controls failed (unlike the earlier four exact-parent controls): the near-threshold Tripoli repeat and longer Baalbek sample do not establish a causal retained-source regression or a whole-room improvement. Never count the diagnostic run as a normal gate.

| Run | Worker intervals / hub ticks | Worker p95 ms | Worker drift ms | Final max debt | Landed | Gate |
|---|---:|---:|---:|---:|---:|---|
| tripoli208 | 601 / 601 | 60.113 | -6.232 | 0 | 16/16 | worker clock gate |
| downtown200 | 602 / 602 | 59.412 | -4.635 | 0 | 16/16 | Pass |
| baalbek212 | 602 / 602 | 63.125 | 0.456 | 1 | 16/16 | worker clock gate |
| baalbek212-60 | 1201 / 1202 | 62.467 | 49.481 | 2 | 16/16 | worker clock gate |
| baalbek212-solver60 | 1195 / 1201 | 65.700 | 301.043 | 6 | 16/16 | worker clock gate |
| parent-late208 | 601 / 601 | 60.408 | 5.449 | 0 | 16/16 | worker clock gate |
| repeat-tripoli208 | 602 / 603 | 60.412 | -4.442 | 1 | 16/16 | worker clock gate |
| parent-late212 | 1193 / 1201 | 62.536 | 445.688 | 9 | 16/16 | worker clock gate |
| repeat-baalbek212 | 601 / 602 | 63.086 | 45.349 | 1 | 16/16 | worker clock gate |


[Exact timing series and all result records](door-browser-gates.json.gz), worker tuples id, tick, interval, cost; [complete nested 60-second trace](door-browser-solver60.json.gz). `BRL_PROFILE=1 AREA=208 DURATION=30 BRL_TRACE_FILE=/tmp/tripoli.json node tests/national-room-load.js`; repeat for 200, 212, and 212 at 60 seconds. Add `BRL_PHYSICS_PROFILE=1 BRL_SOLVER_PROFILE=1` for bounded diagnostic timings only. All failed assertions retained.

The retained Baalbek detail trace found 339.045 and 266.110 ms worst grounded worker intervals, human wall/CPU 270.943/267.813 and 176.474/174.720 ms, no stream calls or recorded GC overlap, peak six attempts/player. Walk accounted for 250.575 and 150.232 ms; summed world-step 69.711 and 47.817 ms, controller 87.777 and 76.086 ms. Maximum individual world-step/controller calls reached 55.344/64.267 ms. Worker per-tick solver p95 world-step wall/CPU 4.349/5.413 ms and controller 5.179/5.825 ms; measured CPU includes profiler call overhead. The earlier rejected trial also found two different stream-dominated spikes (93.672/90.942 ms public stream time). These are different events, not evidence that only one stage causes all misses. Next capture the actual generated accepted-command stream and seed per match for affected ticks, split the remaining walk calls and stream collider add/remove/mesh creation, and make exact replay-based improvements without dropping commands, steps or quality thresholds.

The final actual 100-client arena fault/reconnect/isolation loopback passed p95 58.55 ms, 20 Hz, -0.58 ms drift; [raw arena output](door-browser-arena100.txt). This does not close the national worker/mixed-browser phase. No new internet-scale, physical-device or visual result. No new phase is closed.
