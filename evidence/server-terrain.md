# Authoritative terrain setup · phases 13, 16, 21, 23

2026-12-28 · Linux · Node 24.24.0 · build 83bed981b875fb06 · parent 082f1606843d6fb1a7195f86578678ce427dd8fb. Required Windows ancestor 2b98a322ec24a8b213b3e9b1acf1e61f70517647 verified before editing.

## Actual implementation and regression

The room worker previously constructed and immediately discarded the decorative district and corridor meshes, land material, canvas maps, facade details and landmark geometry. Its fake DOM provided stub canvas contexts just to let this happen. The new collision-only scenery kit uses the same authored procedural layout, including grouped roof parts and all door descriptors, and omits the drawing work. District and national generation share the same placements and physical tile creation; corridor origin shifts, road shapes and tile ordering are retained. Countryside collision no longer constructs unused hip-roof cones even for the browser's offline navigation field. No new assets, dependencies or changes to map bytes, match rules or rendered placements.

The original no-canvas authority test failed on the parent in mapCanvas at src/land.js:21. The final test also asserts that importing the authority does not install a fake DOM, then constructs a room without one. Run `node --test tests/server-terrain.test.js`: all 27 district starts (including both corridor orientations), three South starts and three nationwide starts compare every ordered solid, door, bound, tile origin and physical vertex/index array against the drawing path. Ground sampling, corridor seam offsets and zero mesh/material/door allocations are checked. Actual authority is exercised for ten district and connected starts with an absent or throwing DOM.

## Isolated startup measurement

Copy tests/server-terrain-cost.js into the parent export; in separate fresh Node processes with no other local workloads, alternate parent and candidate `node --expose-gc tests/server-terrain-cost.js` three times. Each sample constructs the real authority terrain and grid for 0, 1, 4, 8, 12, 14, 100, 107, 111, 200, 208, 212, 226, with its six-entry cache and forced GC before each area. Map decoding on first use is included. Canvas create calls and BufferGeometry objects receiving attributes are counted; this is not a retained-GPU-memory measurement.

| Sample | Parent elapsed ms | New elapsed ms | Parent thread CPU ms | New thread CPU ms |
|---:|---:|---:|---:|---:|
| 1 | 5,424.569 | 3,059.176 | 5,328.732 | 2,991.118 |
| 2 | 5,275.035 | 2,881.410 | 5,176.380 | 2,850.313 |
| 3 | 5,291.007 | 3,331.558 | 5,202.748 | 3,282.752 |
| Median | 5,291.007 | 3,059.176 | 5,202.748 | 2,991.118 |

Median elapsed setup fell 42.18%, thread CPU 42.51%. All three parent runs created 60,097 attributed geometry objects and 92 stub canvases; all candidate runs created zero of either. Area-specific median elapsed samples (parent → candidate): Downtown corridor 749.163 → 196.260 ms; Hamra corridor 652.327 → 174.300; South 100 624.203 → 488.391; national Tripoli 325.224 → 220.405; Baalbek 336.643 → 199.667.

All six runs reproduced SHA-256 f3d7ffe9f0a35af3381b1a44e7f86e2412ad3ccf0bcb688332be724c6acb2a3f over ordered collision and door data, open/driveable navigation topology, tile origins and sampled physical arrays. This is authority setup, not actual worker tick duration or end-to-end join time.

The existing `node tests/facade-geometry.js` reproduced the parent source-geometry digest 04dcbd6a323783691189e2753444e3f411dd4ff787f614a503e19dba81c1863c and body digest eeb588ed09e55051ea3e4fe5c7cb246e8984aec6d2396b965305bf1af535f024, with 5,156 meshes, 3,057,492 indexed triangles, 17,272 collision descriptors and 38,716 grouped physical parts. This is source geometry, not pixel equality or a new visual review.

## Match and build parity

Copy the existing snapshot diagnostic from the candidate if needed; run `AREA=0/1/100/208/212 DIGEST=1 node tests/roof-room-cost.js` separately for each area on parent and candidate. All five pairs matched every reported snapshot (600 ticks × 16 humans × 5 areas = 48,000 snapshots), physics step/air-step counts, survivors, roof-group counts and shared roof-buffer bytes. The comparisons ran alongside other functional tests; do not infer timing improvements.

| Area | Exact shared snapshot SHA-256 | Physics steps | Roof bytes |
|---:|---|---:|---:|
| 0 | d2a1d5e66497dd95b814ea47130729034e3dc32d533032fb0f3ae4c8035e88f7 | 28,957 | 345,960 |
| 1 | 9f892f7359493461d1ea79ce917be59bbe732a6f49ee78d7eb1ac71bea2b99d4 | 28,964 | 313,560 |
| 100 | 09fe4446caa0dd9d727beb2d73f67824a9cc195be699a9898fb2855e4552c9bd | 28,962 | 344,904 |
| 208 | a62a0c8538869db9791c67f4194549415423dffe35b74cbf7a42a888955fc5c9 | 28,964 | 605,376 |
| 212 | 65154a0bd295bdb28aaacf0469b173797a49e2ce269d517f43080df97bf241be | 28,965 | 168,300 |

- All 245 tests each with full and browser-reduced Rapier passed; 169,200 paired movement ticks, 360 paired roof-contact ticks and four 72,000-tick soaks passed. Reduced engine remains unchanged at 447,967 gzip bytes.
- The region-cost test preserved all 33,702 original body-only descriptors and digest a92790ce588fcd2e066973d4c20f48c4fb0dd5d0dfaa09fe89467a18e3a0815e. Region-memory retained 6,480,024 bytes below its 10 MiB gate, all 333,496 ordered road references and original digest. Software heap/array-buffer data, not GPU memory.
- National streaming round trip passed all 27 destinations and returned to Tripoli: 16,587 steps, 794,209.754 m of sampled route, 115 origin shifts, maxima 24 tiles, 16 chunks, six doors and 1,776 collision descriptors. This exercises software streaming and ground contact, not every road or physical-device residency.
- Two independent clean builds match working HTML and national map byte for byte. Both package gates pass (South 1,254,185 gzip, Training 861,758). See [Phase 01 evidence](foundation.md). Packed Chromium launch attempted and failed before the game opened (executable missing; AF_UNIX denied). No new visual review or physical device evidence.

## Actual local worker timing

After all other local tests completed, run `AREA=208/212/200 node tests/national-room-load.js` sequentially (one area per run). Each tests 16 HTTP human clients, 24 bots and the actual lobby/worker clocks for 30 seconds. All passed the unchanged <60 ms p95, <50 ms absolute drift, contiguous worker trace, progress, debt and landing gates.

| Area | Polls | Worker ticks | Lobby p95 ms | Worker p95 ms | Worker max ms | Worker drift ms | Worker cost p95/max ms | Final maximum debt |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Tripoli | 4,913 | 601 | 50.841 | 55.137 | 93.197 | 0.894 | 8.103 / 47.246 | 1 |
| Baalbek | 4,905 | 602 | 50.957 | 56.032 | 155.732 | 2.087 | 8.308 / 40.135 | 0 |
| Downtown national | 4,892 | 601 | 51.043 | 54.901 | 105.407 | -0.847 | 7.272 / 52.670 | 0 |

All 16 landed in each run. Maximum sampled debt two ticks. Baalbek still recorded a 155.732 ms worker interval, so occasional spikes remain a next optimization target. No whole-room tick-speed improvement is inferred from the setup benchmark. These are loopback tests, not Internet-scale or physical hardware qualification. Readiness register: 21 of 30 verified in their documented scopes; release gate still rejects.
