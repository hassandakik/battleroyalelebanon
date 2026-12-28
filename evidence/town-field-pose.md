# Terrain sampling, navigation construction and operator pose · phases 04, 10–17, 21, 23

2026-12-28 · Linux · Node 24.24.0 · build 33d1e104e4ccaacf · parent 1a390971a4394d275535262f9602b022689b4ad8. Required Windows integration 2b98a322ec24a8b213b3e9b1acf1e61f70517647 verified in parent history before editing.

## Terrain sampling and local authority setup

Index the 27 national towns (12 in South) in sparse 512 m buckets, retaining source order and a conservative 426 m square influence envelope. The exact original relief blending, district extent, coast depth, lot clearance and cutout tests still decide each sample. Cache the last bucket bounds to avoid repeated lookup within a tile. Malformed coordinates cannot enter an unbounded insertion loop. Each connected district also reuses its decoded source plan without sharing its translated collision descriptors, doors or render resources. No geographic data, roads, height, geometry, collision or map bytes changed.

The walking and vehicle component floods now reuse one bounded typed-array queue, release scratch storage after creating the labels, and test all eight lane neighbours explicitly. The walking neighbour order, largest-component tie rule, coordinate samples and A* ordering remain unchanged. The queue is 640,000 transient bytes for a 160,000-cell national field; this is not evidence of total memory reduction.

Run `node --test tests/town-window.test.js tests/field-build.test.js tests/field-path.test.js tests/field-nearest.test.js`. Tests compare overlapping town envelopes, exact and epsilon-adjacent boundaries and re-entry; construct independent copies of each connected map type; verify open cells and lanes with an independent exhaustive component oracle over 150 synthetic fields.

Export clean parent and candidate trees, install the same lockfile with `npm ci --no-audit --no-fund`, copy the three new diagnostic scripts into the parent, and run three isolated alternating parent/candidate pairs:

- `node tests/town-sample-cost.js` — sample height, inside and depth for each of 543,555 South and 1,281,086 national positions, including fractional tile points and coastal samples. Excludes decoding and hashing.
- `node --expose-gc tests/server-terrain-cost.js` — build 13 actual authority area terrains/navigation maps in each process. Includes setup, excludes hashing.
- `node --expose-gc tests/field-build-cost.js` — build six real-area navigation fields (0, 100, 200, 208, 212, 226) three times each, excluding terrain construction, GC, hashing and path generation.

| Elapsed ms (median of 3 process totals) | Parent | Candidate | Reduction |
|---|---:|---:|---:|
| South sample | 239.529 | 212.289 | 11.37% |
| National sample | 796.471 | 637.334 | 19.98% |
| 13 actual room terrain setups | 2,189.403 | 1,767.219 | 19.28% |
| 18 navigation field builds | 2,325.244 | 1,569.358 | 32.51% |

Raw process totals parent → candidate (ms):
- South: 367.089/239.529/233.061 → 210.490/257.167/212.289 (one sample slower).
- National: 799.472/796.471/793.813 → 623.284/637.334/774.969.
- Room setup: 2,071.373/2,308.933/2,189.403 → 1,767.219/2,180.191/1,679.154.
- Field builds: 2,325.244/2,449.316/2,286.185 → 1,511.271/1,680.474/1,569.358.

Exact output SHA-256 digests shared by every parent/candidate repetition:
- South height/mask/depth: cc888a19059667cd440aeec632ba1bcaa28a627d0f16a2bad8f1ad70c0a5a0d2
- National height/mask/depth: 41e6a101fb1a367d1524e5435dc3b747f2a8d5073136a6e789d8ba9b8884ada2
- Ordered authority solids, doors, grid topology and sampled physical tile arrays: f3d7ffe9f0a35af3381b1a44e7f86e2412ad3ccf0bcb688332be724c6acb2a3f
- Field open/lane indices and sampled deterministic walking/vehicle routes: 6a9c1ea27bf9c404027e93e7665c4706f8804e89e24938f37fc83143fba27c43

## Operator animation CPU path

Foot clearance no longer destructures every collision descriptor or runs the second axis and height tests for an obvious horizontal miss. It still scans the live ordered list, so a contact can shift the next footprint exactly as before; streamed props and floating-origin mutations cannot leave a stale index. This affects CPU pose preparation, not draw calls, GPU allocation, animation rig or collision geometry.

Run `node --test tests/boot-clearance.test.js tests/operator.test.js`. The new tests compare against the original ordered clearance function: 1,000 synthetic poses with steps, overlaps, excluded descriptors and a live rebase/replacement, plus 6,000 foot probes over actual collision lists in five areas.

Run `node tests/boot-pose-cost.js` in three isolated alternating parent/candidate pairs. This drives 1,800 full operator poses each in Downtown corridor (1,228 solids), Tripoli district (414), Tripoli national (1,042) and Baalbek national (671), using the actual streamed collision lists for the latter two. Real pose calls are timed; transforms of every bone are hashed outside the timed loop. Median total pose elapsed: 1,144.617 → 128.622 ms (88.76% less for these 7,200 pose calls). Process totals: 1,144.617/1,132.571/1,455.039 → 128.622/159.168/124.348. Every repetition has identical bone position/quaternion digest 0de0ced8f336f2c655d0d6ce41e0a04d1add4539905afa72e53fc0da829b8daf. Node CPU-only diagnostic with canvas stubs; not game FPS, frame budget, real movement visual review or proof of a whole-device performance gain.

## Paired geometry and authority regression qualification

`node tests/facade-geometry.js` on both trees produced identical geometry and non-roof body digests (04dcbd6a323783691189e2753444e3f411dd4ff787f614a503e19dba81c1863c and eeb588ed09e55051ea3e4fe5c7cb246e8984aec6d2396b965305bf1af535f024), 5,156 meshes, 3,057,492 triangles, 17,272 solids and 38,716 grouped parts. This compares the source geometry arrays, not screenshot pixels.

`AREA=212 BATCH=1 PROFILE=1 DIGEST=1 node tests/roof-room-cost.js` on both trees, repeated in areas 0, 1, 100, 208 and 200, compared six 600-tick actual simulations per tree at 16 humans/24 bots. All 57,600 paired human snapshots, recorded steps, alive/air ticks and shared roof byte counts matched exactly. These concurrent regression diagnostics are not timing comparisons.

| Area | Snapshot digest | World steps | Roof bytes |
|---|---|---:|---:|
| 0 | 88b8f6c57283a249c4f7014c4c0e317895db9a93802c14afde05256bc874a677 | 28,957 | 345,960 |
| 1 | e5336f58f89dadf9284c3f3d9e4a05ef6fbad430fecdbc95e426bbe938af0de7 | 28,964 | 313,560 |
| 100 | 09fe4446caa0dd9d727beb2d73f67824a9cc195be699a9898fb2855e4552c9bd | 28,962 | 344,904 |
| 208 | 0f89664b30fd9404ec25592b54ffacc36355c003d3a2d0195668b9ae73e57796 | 28,964 | 605,376 |
| 200 | ddad50f3d966a261577e72a0c08b01cf009d486fe3a94e919c7def20f14e4956 | 28,957 | 309,120 |
| 212 | bee0948a9e5da3e4bbd95638c0adcbb3300f58827b1641194db69201c705af8e | 28,965 | 168,300 |

- `npm run check:local` and `node tests/production-package.js` passed 259 tests, 150 seeded rooftop matches, every district and national start, and unchanged packaging gates.
- `node tests/physics-size.js --suite` passed all 259 tests with reduced Rapier, 169,200 paired movement ticks and 360 paired roof-contact ticks. Four 72,000-tick soaks passed (two per implementation; `npm run soak` for full Rapier). Reduced physics remains 447,967 gzip bytes.
- Two independent staged-tree clean installs/builds produced byte-identical packages to each other and the working tree; see [Phase 01 foundation](foundation.md). No new dependencies, map data, art or thresholds changed.
- Attempted actual packed Chromium launch on the first clean build; executable absent (exit 127), AF_UNIX denied (EPERM). No new renderer pass, reviewed screenshots or physical device evidence; previous visual reports remain on their recorded builds.
- `node --expose-gc tests/national-route.js` passed the full sampled return circuit across all 27 national starts: 794.210 km, 16,587 collision-ground probes and 115 origin shifts, maximum 24 physics terrain tiles, 16 chunks, six doors, 1,776 collision descriptors and four attached fleet roots. Finite ground and collider accounting assertions passed. Teleport/probe streaming test, not a real drive or device thermal or memory measurement.

## National 40-player room clock

Run sequentially in an otherwise idle local test window: `AREA=208 node tests/national-room-load.js`, then 212, then 200. Each actual 30-second loopback HTTP room used 16 independent protocol clients and 24 bots. All 16 clients landed in each room. Hub p95 51.186–51.345 ms, 19.979–20.002 Hz, 601/602/601 hub ticks, contiguous worker traces of 601/602/601, final maximum debt zero and maximum sampled debt two. Timing gates remain p95 under 60 ms and absolute drift under 50 ms, including worker progress and landing. Results:

| Area | Replies | Worker p95 interval ms | Max interval ms | Drift ms | p95 step + pack ms | Max step + pack ms | KB/s per client |
|---|---:|---:|---:|---:|---:|---:|---:|
| Tripoli 208 | 4,860 | 55.350 | 131.760 | 0.111 | 10.795 | 44.820 | 28.096 |
| Baalbek 212 | 4,842 | 58.707 | 92.298 | 2.573 | 12.567 | 54.871 | 28.240 |
| Downtown 200 | 4,854 | 57.476 | 100.173 | 2.059 | 10.066 | 55.777 | 29.085 |

All three pass the unchanged gates, but worker interval p95 was higher in all three than in the preceding samples (see map-frame-cost.md); Baalbek is only 1.293 ms below the existing limit. Tripoli's sampled maximum interval also increased from 115.482 to 131.760 ms. Seeds and host scheduling differ, so these are observed differences, not a causal comparison. The changes reduce measured *setup* and *pose* work; they have not demonstrated improved sustained room clocks. Next, correlate longer fixed-seed worker interval traces with per-step categories (human physics, bots, report construction, message delivery and GC), and address repeatedly over-budget spikes. No internet, physical-device, independent security or listening acceptance.
