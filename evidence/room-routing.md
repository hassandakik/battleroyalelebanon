# Phases 03, 16, 21, 23 · Ordered collision residency and bot routing

2026-12-28 · Linux, Node 24.24.0 · offline build f71a0381cdadbb6a. Started from live main dcd52b1a1d6967109fa4d8308077258faced7e92 with Windows integration 2b98a322ec24a8b213b3e9b1acf1e61f70517647 verified in its ancestry. This report is supplemental to the prior movement, terrain, bot, room and visual evidence; it does not change their scope or certify new hardware.

## Actual improvements and regression checks

- The national bot field had a linear scan of every open cell whenever a walk/vehicle destination was blocked. It now uses two row-offset arrays over the existing ordered open/driveable lists (3,208 bytes on a 400 by 400 national grid). A binary search checks the nearest column on either side in each eligible row, discarding rows whose distance cannot win. The old row-major tie rule is explicitly preserved. No path, terrain, bot rules, or cell mask is changed.
- Fixed authoritative room geometry now has a conservative 120 m window index. It preserves exact original residency filtering and old creation/removal order (including handle reuse); vehicle overlap checks use the same shortlist. Mutable/rebased browser geometry retains the live-array path. Roof vertex/index buffers are allocated directly without intermediate number arrays; only fixed server terrain shares the packed relative buffers between player worlds. Rapier still creates independent colliders. The measured Tripoli room cached 87 groups / 372,936 bytes of typed buffers. The index and buffers are retained only by the bounded server terrain cache; this is not a reduction in total server memory.
- `node --test tests/field-nearest.test.js tests/collision-window.test.js`: exact brute-force destination comparison on 2,952 small-grid and 360 national-grid queries including map boundaries, blocked cells, ties and disconnected land. Across Downtown, Tripoli and Baalbek, 625 window probes per area (1,875 total) retained every original nearby descriptor, in order, and exactly matched all three vehicle types against full-array overlap tests. All 960 character ticks plus 200 ray and 200 landing probes matched across the original live-array path and two indexed worlds over eight boundary/return trips, with exact collider counts. No relaxed geometry or movement tolerances.
- Actual candidate shortlist mean: Downtown 18.930 of 1,135 descriptors, Tripoli 117.610 of 4,557 (2.58%), Baalbek 104.598 of 3,914 (2.67%) across the fixed probe grid. This is sampled candidate work, not a whole-frame or memory figure. The previous roof group fixture is unchanged.
- `node tests/field-nearest-cost.js` on the exact parent and candidate (same test copied into the parent, two alternating runs): 2,000 queries, 70,754 walkable and 69,264 driveable cells. Baseline 568.267 and 575.097 ms; candidate 10.628 and 11.627 ms. All four output digests equal d9216c1233c3b52722887ca7cf329662c1047b2b2a67d0f637a402095952b45b. This is a 49–53× CPU elapsed improvement for this blocked-destination sample, not 49× game FPS.
- `AREA=208 DIGEST=1 node tests/roof-room-cost.js` (repeat AREA=212 and 0) compares actual authoritative 600-tick runs with 16 humans, 24 bots, commands and all 16 reports every tick. Exact parent/candidate output digests (28,800 human snapshots total across 3 areas):
  - 208 Tripoli: fb798f56c94831238216d530b7e357c334fa6414b34f4a81cebc3ef1d8be2452
  - 212 Baalbek: 03025eba805ce8037bf7f2269aca8f9aa70df3474e85488abb428d80513229db
  - 0 Downtown: d3e64c94db39985ecf83a1c0b404c2fca485fbee8eb993dfc00c7852e21681cc
  - Rapier step counts were identical per pair (28,965 / 28,965 / 28,957). An earlier experimental shortcut skipped world steps during descent; it was rejected after the full Tripoli replay found a 1.594 cm post-touchdown contact difference. The final change retains every original physics step.

## Direct room cost and actual local worker clock

Repeat `PROFILE=1 node tests/roof-room-cost.js` with the same script in the parent. The profile adds calling-thread CPU usage over the entire 600-tick measurement, with no digest hashing. Three alternating baseline/candidate samples yielded:

| Run | Parent CPU ms | Candidate CPU ms | Parent elapsed p95 ms | Candidate elapsed p95 ms |
|---|---:|---:|---:|---:|
| 1 | 2,231.520 | 2,116.665 | 9.263 | 7.690 |
| 2 | 1,614.318 | 1,880.521 | 5.496 | 7.116 |
| 3 | 1,571.657 | 1,673.572 | 5.370 | 6.625 |

An additional two non-profile pairs had parent p95 4.417/4.626 ms and candidate 5.570/6.478 ms, including an isolated 117.958 ms candidate elapsed sample. A field-only intermediate also showed varying costs. The local CPU environment is variable and solver steps dominate; these measurements do **not** demonstrate a whole-room CPU improvement. Do not hide the slower samples or conflate targeted query savings with the worker clock. Continue profiling solver cost and occasional long steps before any stronger load claim.

The real `node tests/national-room-load.js` now captures an opt-in monotonic completion timestamp and cost in the actual worker immediately after building snapshots, before IPC transmission. The trace is private to the host test callback, absent in normal worker messages and never sent to clients. A new host regression verifies this. In addition to the prior lobby clock, acknowledgement, isolation, progress and landing checks, require a contiguous worker trace, the same p95 <60 ms and absolute aggregate drift <50 ms. No poll-derived or inferred worker intervals. Timing excludes IPC serialization from measured worker cost but the end-to-end HTTP checks still cover actual requests. No discarded slow samples.

| Area/build | Lobby ticks | Lobby p95 ms | Worker intervals | Worker p95 ms | Worker max ms | Worker drift ms | Worker cost p95 ms | Response KB/s/client |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Tripoli candidate 1 | 602 | 50.886 | 602 | 56.008 | 88.551 | +1.518 | 8.801 | 28.745 |
| Tripoli candidate 2 | 602 | 50.956 | 602 | 55.063 | 88.015 | +1.559 | 7.363 | 28.828 |
| Baalbek candidate | 601 | 50.894 | 601 | 53.099 | 87.456 | +1.608 | 5.461 | 28.836 |
| Tripoli parent (same new trace instrumentation only) | 601 | 51.000 | 601 | 53.399 | 88.081 | −0.170 | 6.326 | 28.859 |

All four sequential 30-second tests passed the unchanged local clock gates and all 16 humans landed. Candidate minimum sampled worker advance 598–599 ticks, final observed worker debt zero, max sampled debt 1–3, lobby drift −0.818 to +0.303 ms. This covers the maximum supported national human room size with 24 bots, not internet conditions, simultaneous full national rooms, GPU hardware or long-duration physical qualification. Earlier arena capacity and security evidence remains separate.

## Full checks and limitations

- npm run check:local, node tests/production-package.js, npm run soak and node tests/physics-size.js --suite passed. Final full and reduced Rapier suites each passed all 237 tests, including the host-only timing regression. All 27 national bot match routes concluded; 169,200 paired movement ticks and 360 paired roof-contact ticks agreed, and four 72,000-tick soaks passed. Reduced Rapier 447,967 gzip bytes with original 450,000-byte limit and unchanged digest. Two independent clean builds match the working artifacts byte for byte; see foundation.md for hashes and unchanged package budgets.
- Actual Chromium startup was attempted on the candidate; it aborted before the first game page (AF_UNIX socket denied, EPERM in process_singleton_posix.cc). No new browser or screenshot review was possible in this environment. No rendered geometry was modified; the earlier reviewed roof/camera images and both renderer checks remain on e42c3092507f75d2 and their previous builds. Rerun national Tripoli/Baalbek landings, two-client matches, both packaged startup paths and standalone smokes when a browser-enabled execution host is available.
- Phase 04 and the physical-device, listening and independent security gates remain open, as does final release. No paid resources, CI, deployment or publication.
