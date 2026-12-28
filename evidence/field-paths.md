# District navigation corner safety and routing cost · phases 16, 21, 23

2026-12-28 · Linux · Node 24.24.0 · build ce5921f04c9f387d · parent 460fefd9a39b0c25e50a1d7ddbbfee4948ffd55b. Required Windows ancestor 2b98a322ec24a8b213b3e9b1acf1e61f70517647 verified before editing.

## Gameplay defect and red/green

The old A* search correctly disallowed diagonal steps between blocked cells, but its 0.6 m sample-based shortcut check could undo that restriction. A line could also briefly cross a blocked cell between samples. Both red-first fixtures failed with true instead of false on the old direct check. The new grid-boundary traversal checks every crossed cell and at simultaneous diagonal crossings checks both orthogonal neighbours. It is conservative at a shared corner. Cars use the stricter lane map; invalid endpoints are rejected. A third red-first fixture showed a moving bot taking a shortcut valid from its cell centre but not its live position. Routes now prepend that centre only when needed and the live position is in the snapped cell. Existing nearest-cell snap behaviour for starts outside the eligible grid is retained.

Run `node --test tests/field-path.test.js`: six tests cover both corner regressions, actual-position replanning, lane/foot separation and disconnected drives, diagonal vehicle corners and 4,000 directed comparisons against an independent segment-versus-rectangle oracle. Existing field obstacle padding, ground, A* move costs, heap ordering, zone/loot rules and original rendered geography remain unchanged.

## Actual path audit

Copy tests/field-path-cost.js into a clean parent export. The diagnostic queries 128 deterministic start/goal pairs in each of 0, 1, 100, 200, 208, 212 (768 total), half by vehicle. Run `LEGACY=/path/to/parent node tests/field-path-cost.js` on the candidate to compare the same ordered open/vehicle lane lists and evaluate the parent's routes against the corrected traversal. All candidate segments pass the corrected rule, including all 7,008 waypoints; old routes contain 596 segments rejected by the rule, in 334 of 768 queries. This is a conservative navigation-cell safety check, not 596 observed real physics penetrations.

| Area | Old routes with rejected segments | Old rejected segments |
|---|---:|---:|
| 0 Downtown | 39 | 53 |
| 1 Hamra | 46 | 71 |
| 100 South | 60 | 107 |
| 200 Downtown national | 52 | 91 |
| 208 Tripoli | 75 | 170 |
| 212 Baalbek | 62 | 104 |
| Total | 334 | 596 |

Old digest 98aa6ac347c4ee1006b78bd3a1492075b9fe72ae8b870501a42288a1a49b990c; corrected digest d56b2315097924507bc006680770047fe848d25bcc31cd62da101537aad57358. Routes intentionally change, but all five old empty route cases remain empty and all nonempty destinations match the nearest eligible cell.

## Isolated matched optimization

Static fields now label connected vehicle lanes (four-way components also cover the legal diagonal graph) and reject disconnected drives before searching. Independent lazy byte masks cache legal ordered pedestrian and vehicle neighbours. The search still visits neighbours and resolves equal priorities in the original order. No cache invalidation is required because the navigation topology is immutable within one field; live doors remain part of the separate furnished-building route.

To isolate the optimization from the correctness change, create a second parent export as a correctness-only control. In its src/field.js replace the original direct function with the entire candidate section from `// Cross each grid boundary` through immediately before `// Segment against one box`, and insert only the candidate `// A bot can request a new route mid-stride` section (up to but not including `return route`) before the original path's final `return route`. Keep its original A* search, field construction and lane masks. Copy the same test and diagnostic into the export. The six unit regressions also pass on this control. Run `node tests/field-path-cost.js` against parent, control and candidate in alternating fresh processes, three times without other local workloads. The actual elapsed timer covers path calls only; validation, room setup, and digest hashing are outside it.

| Sample | Parent ms | Correctness-only control ms | Optimized corrected ms | Parent CPU ms | Control CPU ms | Candidate CPU ms |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 1,997.347 | 1,877.361 | 1,520.483 | 1,989.725 | 1,869.837 | 1,514.374 |
| 2 | 1,987.951 | 1,923.150 | 1,577.675 | 1,956.687 | 1,933.990 | 1,578.107 |
| 3 | 2,082.529 | 1,965.869 | 1,409.953 | 2,070.968 | 1,956.920 | 1,403.705 |
| Median | 1,997.347 | 1,923.150 | 1,520.483 | 1,989.725 | 1,933.990 | 1,514.374 |

Median elapsed pathing fell 23.87% against the original (different corrected routes) and 20.94% against the identical-output correctness-only control; thread CPU fell 21.70% versus that control. Per-area median maxima in Tripoli were 108.240 ms (parent), 113.943 ms (control) and 21.019 ms (candidate). Baalbek 82.295, 78.822 and 19.877 ms respectively. All corrected runs, including the control, produced the same digest. Individual areas vary, including slower samples on short routes; room setup timings are mixed. These are CPU path-call samples, not a whole-frame or network latency measurement.

Run `node --expose-gc tests/field-path-memory.js` on the same fixture in parent/candidate. Retained array buffers before first search: 3,523,208 → 3,843,208 bytes. After walking: 3,523,208 → 4,003,208. After both route types: 3,523,208 → 4,163,208. The 160,000-cell field adds 640,000 bytes after both lazy caches (320,000 for compact lane labels and 160,000 for each neighbor mask); the larger temporary component scratch array is released. This measures typed-array memory, not total process heap or GPU memory. Physical-device budgets are unchanged and not verified here.

## Actual authority and local release checks

Run `AREA=0/1/100/208/212 DIGEST=1 node tests/roof-room-cost.js` separately for each area in the correctness-only control and optimized candidate. All five pairs match every reported snapshot (600 ticks × 16 humans × 5 areas = 48,000 snapshots), physics step/air-step counts, survivors, roof groups and shared roof-buffer bytes. Four snapshot digests change from the original head because parking and navigation paths were repaired; these are intentional behavior changes, not a claim of equality to the unsafe parent. These runs took place alongside other functional work, so no timing comparison is inferred.

| Area | Exact corrected-control/candidate snapshot digest | Physics steps | Shared roof bytes |
|---:|---|---:|---:|
| 0 | 88b8f6c57283a249c4f7014c4c0e317895db9a93802c14afde05256bc874a677 | 28,957 | 345,960 |
| 1 | e5336f58f89dadf9284c3f3d9e4a05ef6fbad430fecdbc95e426bbe938af0de7 | 28,964 | 313,560 |
| 100 | 09fe4446caa0dd9d727beb2d73f67824a9cc195be699a9898fb2855e4552c9bd | 28,962 | 344,904 |
| 208 | 0f89664b30fd9404ec25592b54ffacc36355c003d3a2d0195668b9ae73e57796 | 28,964 | 605,376 |
| 212 | bee0948a9e5da3e4bbd95638c0adcbb3300f58827b1641194db69201c705af8e | 28,965 | 168,300 |

- All 251 tests on both full and browser-reduced Rapier passed, including 150 rooftop seeded rounds, every district and all 27 national match starts, the existing bot vehicle wall, parking, squad cohesion and route destination checks, authority/prediction and terrain streaming checks. The rooftop arena uses the unchanged round controller and cover graph; the original Phase 21 rooftop visual evidence remains on its earlier build.
- 169,200 paired movement ticks, 360 paired roof-contact ticks, four 72,000-tick physics soaks passed. Reduced Rapier is still 447,967 gzip bytes.
- Two independent clean builds match working HTML and national map byte for byte; both package gates pass (South 1,254,637 gzip, Training 862,106). See [Phase 01 evidence](foundation.md). Packed Chromium launch attempted but executable unavailable; the independent AF_UNIX probe also returned EPERM. No new software-browser movement, screenshots, visual review or physical-device evidence. District bot movement on both renderer paths remains a next browser review, not a newly qualified visual result.

## Actual local worker timing

After all other local tests completed, run `AREA=208/212/200 node tests/national-room-load.js` sequentially (one area per run). All three actual room tests for 16 human HTTP clients and 24 bots passed the unchanged worker/lobby p95 <60 ms, absolute drift <50 ms, contiguous trace, progress, debt and landing gates over 30 seconds.

| Area | Polls | Worker ticks | Lobby p95 ms | Worker p95 ms | Worker max interval ms | Worker drift ms | Worker cost p95/max ms | Final max debt |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Tripoli | 4,913 | 602 | 51.047 | 54.524 | 83.776 | 1.476 | 7.980 / 38.930 | 1 |
| Baalbek | 4,879 | 602 | 51.018 | 55.499 | 198.263 | -0.206 | 9.471 / 152.118 | 0 |
| Downtown national | 4,885 | 601 | 51.018 | 55.622 | 109.945 | 0.272 | 7.897 / 65.033 | 0 |

All 16 landed in each run; maximum sampled debt two ticks. The single Baalbek 198.263 ms interval and 152.118 ms worker step cost exceed the previous sample maxima despite improved path-call timing. Prioritize profiling that spike; do not infer a whole-room speedup from this result. Loopback tests do not certify Internet-scale or physical-hardware performance. Readiness remains 21/30 in the documented scopes; final release gate correctly blocks.
