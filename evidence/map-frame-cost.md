# District lot planning and multiplayer publication · phases 11–16, 23, 28
2026-12-28 · Linux · Node 24.24.0 · build c3f52fcd65d1cc85 · parent af6b957148f5330290f3810a7ae1f6631310ae22. Required Windows integration 2b98a322ec24a8b213b3e9b1acf1e61f70517647 verified in parent history before editing.

## Exact district lot planning, faster loading

A CPU profile of the parent Baalbek authority diagnostic identified road projection and lot planning among the busiest JS functions, besides the Rapier workload and garbage collection. Planning 27 districts for a national map repeatedly tested every road segment against a proposed lot, even when the road was far away. Retain a compact immutable four-coordinate Float64 bounding box per segment and use a conservative axis-aligned rejection before the same exact segment projection. The nearest-road search likewise only skips bounds that cannot beat its current exact minimum. The 0.1 micrometre broad-phase pad avoids a floating-point boundary rejection; it does not permit any smaller road clearance. Road width, landmark clearance, ties, grades, road order, origins, geometry coordinates, terrain and map bytes are unchanged. The extra bound storage for all 10,352 national district segments is 331,264 typed-array bytes (not GPU bytes or total memory).

Run `node --test tests/geo-plan.test.js`: an independent exhaustive comparison of the origin search and clearance for every district, including outside the district, five radii, both verge normals and contacts within 1e-8 m on either side. Run `node tests/geo-plan-cost.js` on both trees (copy the new diagnostic to a clean parent export using the identical lockfile). Three alternating isolated processes per tree; each measures fresh lot planning with 68,121 clearance probes, then decode of the actual national map after gzip inflation. Identical digest of every origin, relief probe, clearance result and national town coordinate/base: bdd07e99a515bdea921610baa0a694179cba33c98259544dc8ba6e89285d758e.

| Elapsed (ms), median of three | Parent | Candidate |
|---|---:|---:|
| 27 plans + clearance probes | 1,388.113 | 296.559 |
| Worst individual district in each run | 185.018 | 25.079 |
| National post-inflation decode | 519.641 | 215.204 |

78.64% less plan/probe elapsed and 58.59% less decode elapsed in these samples. Actual plan/probe totals (parent 1,979.710/1,175.321/1,388.113; candidate 296.559/279.143/429.737) and decode totals (676.460/466.332/519.641; 207.335/217.568/215.204) vary on this host. Not launch-to-play time on a device, not a GPU speed claim. `node --expose-gc tests/server-terrain-cost.js` across 13 authority area starts retains exact ordered solids, doors, grid and sampled tile buffer digest f3d7ffe9f0a35af3381b1a44e7f86e2412ad3ccf0bcb688332be724c6acb2a3f; one matched setup observation 2,849.690 → 1,981.456 ms, not a sustained benchmark. The matched `node tests/facade-geometry.js` diagnostic on both trees also produced the same mesh/index/attribute/transform digest 04dcbd6a323783691189e2753444e3f411dd4ff787f614a503e19dba81c1863c and body digest eeb588ed09e55051ea3e4fe5c7cb246e8984aec6d2396b965305bf1af535f024 (27 districts, two corridor origins, three national starts; 5,156 meshes, 3,057,492 indexed triangles, 17,272 colliders, 38,716 grouped parts). This is Node geometry parity, not a new screenshot or human review.

## Authoritative frame packing

A district worker now assembles all human reports in one synchronous publication, sharing the quantized zone, vehicle and door data, optional loot rows, and at most three immutable wire-row variants per player (teammate health, visible rival with zero health, hidden rival with no coordinates). Each viewer's sight is still checked against their own living player or eligible spectating teammate; only matching variants are reused. No match-to-match or tick-to-tick cache. Each recipient still gets only their own report. No different network protocol, bandwidth policy, simulation step or timing threshold. No team-only data is shared in a rival row.

Run `node --test tests/duty-batch.test.js`: exact boundary at 240 m, distant rivals, health masking, dead viewer sight, stale shots, loot versions, fresh frame data and shared wire identity through structured cloning. Actual national 16-human report comparison includes a released player. Run `node tests/room-frame-cost.js` on a clean parent and candidate (copy the new diagnostic to the parent). At Baalbek with 16 humans/24 bots, 600 ticks and 9,600 human views per run, record actual report assembly and a structured-clone round trip separately from physics. Three isolated alternating pairs had identical JSON digest 09da974157924115a31f3729b9ada1f62bbad7f4c429a8f20419ec179816ee34 and 24,672,836 JSON bytes for all reports combined.

| 600-tick diagnostic | Parent | Candidate |
|---|---:|---:|
| View row references | 384,000 | 384,000 |
| Distinct row objects across cloned frames | 384,000 | 36,055 |
| Median total report packing (ms) | 76.537 | 55.566 |
| Median total structured-clone round trip (ms) | 284.900 | 91.394 |
| Median per-frame packing p95 (ms) | 0.275 | 0.173 |
| Median per-frame clone p95 (ms) | 0.849 | 0.230 |

90.61% fewer distinct player row objects (not total heap bytes), 27.40% less packing and 67.92% less structured-clone elapsed in these samples. Pack totals parent 73.336/76.537/97.702, candidate 67.067/54.171/55.566; clone totals 266.015/284.900/313.742 vs 102.298/85.290/91.394. The clone round trip is a diagnostic, not actual worker IPC or a physical network measure. No claim of lower JSON bandwidth or resolution of worker interval outliers.

## Authoritative movement parity and regression qualification

Copy the updated `tests/roof-room-cost.js` to the clean parent and run `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 node tests/roof-room-cost.js` (three alternating pairs). Repeat for areas 0, 1, 100, 208 and 200 (one pair each). Baseline falls back to its individual reports. Across the six areas, all 57,600 paired human snapshots (16 × 600 × 6), recorded Rapier world-step counts and roof mesh byte counts match exactly. Additional Baalbek repetitions also match, digest bee0948a9e5da3e4bbd95638c0adcbb3300f58827b1641194db69201c705af8e. Full step + report timing is mixed. Baalbek median total 1,700.062 → 1,670.721 ms, median p95 5.665 → 5.583 ms, median max 30.774 → 32.823 ms. Downtown district's one sampled p95 also increased 5.676 → 6.270 ms. No claim of a whole-match speedup.

- `npm run check:local` and `node tests/production-package.js` passed: 254 tests, all 150 seeded rooftop solo/squad matches, every district and all 27 national starts, build and package checks.
- `node tests/physics-size.js --suite` passed the same 254 tests with reduced Rapier, 169,200 paired movement ticks and 360 paired roof ticks; full and reduced physics each passed two 72,000-tick soaks (`npm run soak` for full).
- `node --expose-gc tests/national-route.js` passed the complete sampled return circuit across all 27 national starts: 794.210 km, 16,587 collision-ground probes, 115 origin shifts, maximum 24 physics terrain tiles, 16 chunks, 6 active doors, 1,776 solid descriptors and 4 attached fleet roots. Exact collider accounting and finite ground assertions passed. Teleport/probe test of streaming, not a real drive or device residency/thermal measure.
- Two independent staged-tree clean installs/builds passed byte-for-byte against each other and the working build (see [Phase 01 foundation](foundation.md)). No dependencies, art, map data or acceptance thresholds changed.
- Real packaged Chromium launch attempted. Wrapper points to missing /usr/lib/chromium/chromium; exit 127. AF_UNIX probe returns EPERM. No new visual review, WebGL/WebGPU browser interaction or physical device qualification; earlier visual and hardware-independent evidence applies only to its recorded scope/build.

## Actual maximum-human national rooms

Run sequentially `AREA=208 node tests/national-room-load.js`, then 212, then 200 during an otherwise idle test window. All three 30-second loopback HTTP runs passed unchanged gates, all 16 humans and 24 bots present. 602 hub ticks in each room, contiguous worker traces of 602, 601, 602, all humans landed; final maximum worker debt zero (transient sampled maximum 2). Hub p95 50.953–51.058 ms, 20.006–20.021 Hz. Worker timing (ms):

| Area | Replies | p95 interval | Max interval | Drift | p95 step + pack | Max step + pack | KB/s per client |
|---|---:|---:|---:|---:|---:|---:|---:|
| Tripoli 208 | 4,906 | 54.407 | 115.482 | 0.179 | 7.346 | 67.909 | 28.319 |
| Baalbek 212 | 4,928 | 53.235 | 81.662 | -2.314 | 6.352 | 35.405 | 28.684 |
| Downtown 200 | 4,913 | 54.083 | 100.726 | 1.424 | 7.697 | 54.628 | 29.527 |

All pass worker p95 under 60 ms and absolute drift under 50 ms, with progress/debt and landing checked. Baalbek's sampled maxima improved from the parent's 198.263 ms worker interval and 152.118 ms step cost, but room seeds and workload scheduling differ. Two other areas still have single intervals over 100 ms; no guarantee that spikes are removed. Profile longer, repeat fixed-seed traces and investigate remaining physics costs. No internet or device qualification. Privacy regression tests are local evidence, not independent security review or phase 28 closure.
