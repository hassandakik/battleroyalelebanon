# Fixed-area vehicle obstruction, shared-door reset and worker physics detail

## Source and scope

Exact parent `680eaaf3c4a2f82c3d35639a196479e6dcb2cb95`, tree `8778cd177bd956dc088c6ed0fab9c2cfa4abd0d5`. The GitHub compare reported Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` as an ancestor (behind 0). Node 24.24.0. No remote deployment or hosted CI.

This work adds a fixed-map authoritative vehicle collision index while keeping the original 120 m residency window, collider insertion/removal order, and exact existing oriented footprint obstruction checks. The mutable browser geometry retains the existing live-array lookup. The new 48 m bins conservatively cover the original collision descriptors plus 4 m, larger than the supported vehicles' maximum half-diagonal. Unsupported dimensions fall back to the full ordered geometry. No broad-phase approximation replaces the original obstruction test.

A second fix closes an already-open physical door immediately on reset even when its shared open flag has been set false before resetting. Previously the reset skipped that door until another synchronization poll. The same `setDoor` operation still changes the collider, visual flag and physics world. The only change in shared physics is the additional check in reset; no shared pose-cache or airborne query suppression is reintroduced.

## Red-first and targeted tests

- The new tight-window test initially failed because the parent has no vehicle-specific index. Across Downtown, Hamra, South, Downtown national start, Tripoli national and Baalbek national, it compares 39,366 real-geometry vehicle probes, including both sides of 48 m cell boundaries, all supported kinds, and exact ordered lists of intersecting descriptors versus the previous broad window. A separate live shared-fleet test drives each kind across cells into the same wall with either index, comparing the complete vehicle state, capsule pose and impact notes/damage each movement tick.
- The door reset test initially failed at the visible flag assertion on the actual open collider, with a reset callback clearing the shared flag. It now verifies immediate closed visibility and a blocking ray without a later `doors()` poll. The original entry/apartment/balcony/roof/return route still passes.
- The optional detailed worker measurement initially failed because the profile lacked physics stages. A 320-tick fixed command replay on both detailed and plain authority compares all reports (including silent player autopilot and landing); it verifies stage counters for doors, vehicle collider refresh, pose reads, airborne and grounded movement, and actual streaming. The original catch-up/credit test remains unchanged.
- Eight targeted tests passed on the final 48 m code. These are physics/software tests, not new rendered browser reviews.

## Measured vehicle query cost and retained index memory

See [raw samples](vehicle-window-samples.json). Three alternating separate parent/final processes each execute 120,000 real-map vehicle obstruction queries, distributed over six areas, dense and dispersed positions, all three footprints and varied yaw. The timings include the lookup and unchanged `some(overlaps)` short-circuit pass, with digest/counting outside the interval. Both trees produced 15,622 blocked results and exact digest `bc3833c3c0fa74c04e696408529fe9c454162438d50a6340aaea3e0567db0c16`. Candidate counts 18,337,484 → 857,431 (95.32% fewer), actual tested descriptors 17,001,790 → 800,557 (95.29% fewer), median isolated elapsed 4,226.822 → 883.412 ms (79.10% lower). Workload is deliberately vehicle-heavy and is **not** a whole-room improvement, frame rate or physical GPU measurement.

A 24 m experimental index reached 399,704 candidates and 372,621 actual checks, but the Baalbek Node retained heap sample grew from a median ~577,731 to ~2,813,562 bytes per index. The final 48 m bins trade some query savings for less memory: ~577,715 → ~1,180,138 bytes per index (about 602,424 additional bytes). This is an isolated GC-stabilized estimate from 24 fresh index copies with shared geometry allocated before measurement, not total process or GPU memory. No client map memory is added. The 24 m version was not retained.

Reproduce in an exact parent export and candidate with the same pinned dependencies. Copy the two diagnostics (only) into the parent:
```sh
node tests/vehicle-window-cost.js
node --expose-gc tests/vehicle-window-memory.js
```
Repeat each three times, alternating trees sequentially and preserving all samples. `AREA=212` is the default for the memory sample.

## Timing detail

Ordinary worker profiling remains the primary timing gate. In an explicitly measured local worker, `BRL_PHYSICS_PROFILE=1` additionally wraps only the public simulation operations with exclusive wall-clock calls and durations. It preserves the underlying receiver and return values. It accounts for human-command simulation calls before bot processing (not nested calls inside Rapier, later bot sight, snapshot packing or full process CPU). Run `BRL_PROFILE=1 BRL_PHYSICS_PROFILE=1 AREA=212 DURATION=60 BRL_TRACE_FILE=/tmp/baalbek.json node tests/national-room-load.js` with the built game. A trace, if requested, is written before the unchanged gate assertions. Compare wall stages with the existing whole-human CPU, worker queue, hub delivery and GC trace, but do not equate an elapsed spike in one method with solver CPU, since the worker can be descheduled there. The normal room never installs the wrapper.

## Final build and paired qualification

Build `b638b34707d9f4d2`; exact staged code tree `d11cb97a96c7f27d076b63e58113f68be7b4d1f1` before evidence-only files. All 271 tests passed on full and reduced Rapier. Initial concurrent 24 m trial testing had one reduced-suite test-file process failure (`tests/royale.test.js`, no individual assertion diagnostic) and the simultaneous full run stopped producing progress and was interrupted. The final 48 m source was tested sequentially with test-runner CPU affinity limited to three available CPUs (`taskset -c 0-2 npm run check:local` and `taskset -c 0-2 node tests/physics-size.js --suite`); no test or performance threshold was changed. The final suite reports 271/271 in both processes. All 169,200 paired full/reduced movement ticks plus 360 roof-contact ticks and the two direct 72,000-tick soaks with each physics library passed. [Selected red-first output and suite/build checks](vehicle-window-regression.txt).

All six paired 600-tick, 16-human/24-bot matches in areas 0, 1, 100, 200, 208 and 212 (seed 82) have exact human snapshot digests, alive/air counts, world/air steps, shared roof bytes, and the four Rapier query/API counters, 57,600 human reports in total. See [raw paired samples](vehicle-authority-samples.json). Run `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 QUERIES=1 node tests/roof-room-cost.js` (repeat for the six areas). Elapsed p95 was mixed, e.g. Downtown 11.234 → 6.104 ms, Tripoli 10.049 → 13.418 ms, Baalbek 9.394 → 6.549 ms. These generated walking/drop streams are not vehicle-heavy and are not the sustained HTTP gate; no whole-room acceleration claim.

Two additional full facade 72,000-tick soaks passed. The direct and browser-facade national streaming probes both returned to Tripoli after 794.210 km, 16,587 probes and 115 shifts; all 28 town records match for distance, steps and resource counts. Maxima 24 tiles, 16 chunks, 1,776 solid descriptors, six doors and four visible car models. [Raw direct/facade route samples](vehicle-route-samples.json). Run `node --expose-gc tests/national-route.js` and `POSE_CACHE=1 node --expose-gc tests/national-route.js`. This is software streaming, not full road driving or physical GPU/thermal qualification.

Two independent offline dependency installs and builds produced exactly the working HTML bytes and national archive. South 1,700,028 raw / 1,255,215 gzip (3,076 headroom), Training 1,875,354 raw / 862,825 gzip. Existing limits and assets unchanged. Details in [Phase 01 evidence](foundation.md). Browser startup attempted: the Chromium wrapper could not exec the missing executable; AF_UNIX socket creation denied. No new visual review, physical-device or internet-scale result.


## Sustained local room qualification — failed, Phase 23 stays open

Test actual 16-human/24-bot national rooms over loopback HTTP using the existing 20 Hz schedule, p95 strictly under 60 ms, absolute drift under 50 ms, contiguous worker trace and final progress/debt/landing requirements. All runs were sequential with no other test from this run executing concurrently during each timing window. The environment can still have unrelated workloads; the measurements do not establish a causal host effect. The exact parent was rebuilt as 0544cd30aca6ef6f, and the candidate was b638b34707d9f4d2. Only the test driver's optional raw trace output was copied into the parent; the room/physics code and served package remain the exact parent. All twelve attempts failed at least one existing assertion. No timing sample was discarded and no threshold was changed.

| Run | Worker intervals / lobby ticks | Worker p95 (ms) | Worker drift (ms) | Final max debt | Landed / 16 | First failed assertion |
|---|---:|---:|---:|---:|---:|---|
| tripoli | 601 / 601 | 63.176 | -0.440 | 1 | 16 | worker clock gate |
| downtown | 576 / 600 | 62.388 | 1289.829 | 28 | 16 | existing clock gate |
| baalbek30 | 550 / 600 | 112.546 | 2552.703 | 51 | 5 | existing clock gate |
| baalbek60 | 1200 / 1202 | 61.547 | 88.808 | 3 | 16 | worker clock gate |
| baalbek-detail60 | 1189 / 1201 | 68.320 | 601.159 | 12 | 16 | incomplete worker trace |
| control-208 | 596 / 602 | 67.321 | 248.004 | 6 | 16 | worker clock gate |
| control-200 | 592 / 601 | 61.532 | 447.845 | 9 | 16 | incomplete worker trace |
| control-212 | 600 / 602 | 58.258 | 93.676 | 3 | 16 | worker clock gate |
| repeat-208-30 | 602 / 602 | 65.331 | 1.981 | 1 | 16 | worker clock gate |
| repeat-200-30 | 600 / 601 | 64.845 | 49.256 | 4 | 16 | worker clock gate |
| repeat-212-60 | 1195 / 1202 | 61.961 | 362.052 | 8 | 16 | worker clock gate |
| control-212-60 | 1186 / 1202 | 60.423 | 798.969 | 17 | 16 | incomplete worker trace |


The parent failed at all three starts and a 60-second Baalbek repeat, so the intermittent failures exist on the unchanged baseline too. The candidate severe Baalbek 30-second run landed only five, reached 112.546 ms p95 and final debt 51; later 60-second ordinary candidate runs landed all 16 but still failed. This does not establish a whole-room performance improvement or prove the candidate cannot contribute to timing differences. The normal load sends movement only, not vehicle ride commands. Keep the targeted collision optimization with exact matches separately from the unqualified worker clock.

The more intrusive Baalbek detail run points to grounded character movement as a concrete next investigation. The three largest intervals were 378.504, 324.158 and 232.894 ms. They included 96, 90 and 36 walk calls respectively, with elapsed walk totals 114.455, 122.613 and 87.892 ms, corresponding human total wall 152.094/146.459/126.307 ms and human thread CPU 145.717/140.475/109.594 ms. No residency stream or GC overlapped those three intervals; peak attempts per human remained six. Another interval (tick 166) occurred while airborne (ray 45.26 ms across 60 calls; teleport 19.08 ms). Bot/packing/queue/delivery can also contribute and CPU is not assigned to individual methods. Measured detail p95: walk 10.244 ms, teleport 4.199, stream 0.405, free 1.275, ray 1.135, landing 0.613, pose 0.835, doors 0.364 and vehicles 0.836. This is a diagnostic with extra timers, not the primary gate. Next separate the Rapier character-controller movement from world stepping on the replayed walking workload; preserve motion and contact exactness and repeat ordinary national timings.

All national summaries (including hub and worker spikes, raw trace SHA-256, original failed assertion) are in [vehicle-room-results.json](vehicle-room-results.json). [Exact gate time series](vehicle-room-gates.json.gz) preserve every lobby tick, measured step/late time, worker ID/tick/interval/cost across all twelve attempts; the p95 and drift were recomputed from these series and matched the original results. Full detailed and severe-load traces are retained losslessly in [vehicle-baalbek-detail60.json.gz](vehicle-baalbek-detail60.json.gz) and [vehicle-baalbek30.json.gz](vehicle-baalbek30.json.gz); decompress with e.g. `gzip -dc evidence/vehicle-baalbek-detail60.json.gz`. Normal per-stage summaries retain all results without storing redundant full rows for every run.

Separately, `BRL_PROFILE=1 BRL_FAULTS=1 node tests/load.js --clients=100` passed the unchanged arena clock and fault gates: 602 ticks, 19.99 Hz, 58.44 ms p95, -1.09 ms drift, 61 KB/s per client, one resumed client, six reordered and six isolated cases; worst interval 216 ms. [Arena output](vehicle-arena100.txt). This is local protocol load, not browser, internet or real-device qualification.

Phase 23 remains implemented/open: no new verification. Scoped previous arena and browser results stay on their original builds. The room timing and mixed browser acceptance must pass repeatedly before phase closure. No hardware, host CI or release approval was claimed.
