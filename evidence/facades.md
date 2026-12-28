# Facade collision and squad rotation · phases 03, 09, 13, 16, 17, 21, 22, 23

2026-12-28 · Linux · Node 24.24.0 · build c16bd7696695f77c · parent 5e5753c330eb42fe126f6564325563c0d93713ba. Required Windows ancestor 2b98a322ec24a8b213b3e9b1acf1e61f70517647 verified before work.

## Red/green

- Copy tests/facade.test.js to the parent and run node --test tests/facade.test.js. All four tests failed against the old collision: first corridor cap collision 0.225 m below the visible surface from both starting districts, and the district/countryside lateral rays missed visible balcony geometry altogether. The new geometry stays exactly where painted; the existing closed grouped roof boxes now include the corridor caps/ledges, nearby district balcony slabs and rails and countryside projections.
- Initial collision-only trial reproduced a standing-capsule overlap at Downtown (x=4.5, z=58.5) in the existing open-cell test. A steep adjacent street put the projecting slab at head height. Only the flagged individual facade parts now affect cells where standing clearance is obstructed; overhead groups do not block their whole bounds, and sight clips exact pieces rather than painting solid columns. The old roof-route invariant is retained for the overhead-only parts and the added test checks exclusion of the actual low obstruction. No geometry or route-budget threshold was relaxed.
- Updated routes exposed an existing human-led squad issue: the 45-second squad-follow check reached 45.471 m (limit 45). Bots preparing for a new ring picked unrelated random destinations. Under an advancing ring they now target a nearby reachable safe cell at the edge nearest the living grounded human leader if available, with the existing random fallback for unreachable safe cells and tiny rings. An independent synthetic scenario checks a safe common destination within 35 m of the leader; it fails on the parent and passes on the candidate. The original squad proximity test is unchanged.
- node --test tests/facade.test.js tests/roof.test.js tests/royale.test.js verifies both corridor origins, cap overhangs, sloped-street occupancy, empty gaps between ledges, exact ray distances, rain cover, landing on a roof/ledge, stable balcony stance and rail movement, matched countryside server/client capsule contact and squad outcomes. Triangle/physics ray tolerance 0.003 m. The separate roof primitive suite retains existing 0.002 m tests.

## Geometry and map invariants

Run node tests/facade-geometry.js in both trees (copy only the diagnostic to the parent). All 27 districts, both corridor views and three national streamed starts compared:
- 5,156 mesh buffers, 3,057,492 indexed source triangles and local mesh transforms/LOD prefixes: exact position/normal/color/glow/index byte digest 04dcbd6a323783691189e2753444e3f411dd4ff787f614a503e19dba81c1863c before and after. This is a source mesh diagnostic, not measured render submissions, pixel comparisons or new GPU/hardware evidence. Rain termination now follows the additional surfaces.
- Non-roof body descriptors exactly match (eeb588ed09e55051ea3e4fe5c7cb246e8984aec6d2396b965305bf1af535f024); total sampled collider descriptors 17,088 → 17,272 (+1.08%), grouped pieces 20,750 → 38,716 and largest group 66 → 185. Extra physics triangles and larger grouped bounds are a real cost, not an optimization claim.
- The all-27 district check in tests/geography.test.js retains 5,696 lots, max 97,762 triangles and max 565 static descriptors, under unchanged 250,000 and 700 limits. All four 400-cell real capsule checks now pass.
- node tests/region-cost.js: all 33,702 original non-roof descriptors with original exact digest a92790ce588fcd2e066973d4c20f48c4fb0dd5d0dfaa09fe89467a18e3a0815e. The original body-only digest predated grouped roof collision and the diagnostic formerly included them despite that reference; it now checks the unchanged original body invariant separately and reports 5,723 grouped roof/facade descriptors beyond the body set / 88,855 parts with sha256 cbd11a73a7ef42840dbb473bce46fa12461803d2b3b0c250861116d2894d4c10.
- node --expose-gc tests/region-memory.js retained 6,479,712 bytes (unchanged 10 MiB gate) and exact 333,496 ordered entries, sha256 405965ee873a4a6aa4b835dda6f6642ea7416b0f6f3ec945fc921b570841b6f4. This measures Node map data, not GPU or whole-device memory.

## Qualification

- npm run check:local and node tests/production-package.js succeeded, 242/242 tests. node tests/physics-size.js --suite and npm run soak succeeded, 242/242 on reduced physics, 169,200 paired movement ticks, 360 paired roof ticks, four 72,000-tick soaks. Reduced physics payload 447,967 gzip bytes under the same 450,000-byte limit. Two independent clean source installs and builds match working bytes and both offline bundle limits (foundation.md).
- Browser execution attempted via CHROME=/usr/bin/chromium node tests/packed-browser.js; wrapper failed with missing /usr/lib/chromium/chromium, exit 127 from the browser process. A fresh AF_UNIX socket probe returned EPERM, as in the prior run. No new pixel, browser session, device or physical frame-time evidence; existing screenshot and browser reports stay on their recorded builds. No public deployment, paid resource or hosted CI. Remaining human/device gates stay open.
- node tests/national-route.js completed all 27 national destinations and the return to Tripoli: 16,587 sampled steps, 115 origin shifts, observed maxima 24 terrain tiles, 16 chunks, 1,776 descriptors, six doors and four resident vehicle models. Actual map positions and ground contact stayed valid under the unchanged residency gates. This is sampled teleport/streaming coverage, not continuous real-road driving or hardware memory. Earlier sampled maximum descriptors was 1,741; the additional collision is not a memory-saving claim.

## Authoritative worker budgets

Three sequential actual lobby/worker loopback HTTP runs (16 human clients and 24 bots; 30 seconds each; AREA=208/212/200 node tests/national-room-load.js). Each measured 602 contiguous worker ticks, zero final maximum worker debt, all 16 humans landed, and passed both unchanged p95 <60 ms and absolute drift <50 ms gates:

| Area | Polls | Lobby p95 ms | Worker p95 ms | Worker max interval ms | Worker drift ms | Worker cost p95/max ms |
|---|---:|---:|---:|---:|---:|---:|
| Tripoli | 4,873 | 51.733 | 57.156 | 103.337 | 2.935 | 11.468 / 38.812 |
| Baalbek | 4,864 | 50.964 | 55.107 | 157.595 | 1.716 | 7.596 / 50.172 |
| Downtown national | 4,890 | 50.972 | 55.138 | 114.328 | 3.415 | 6.788 / 41.065 |

The worst single worker interval is higher than the previous sampled maximum (88.551 ms); these are different runs and areas, not proof of a measured whole-room speedup or an unchanged worst-case tick. Supported room capacity, not Internet performance or a 32/50/100-human claim. Continue investigating outliers and group-level collision costs.

Separate sequential direct authoritative CPU diagnostic (AREA=208/212 PROFILE=1 node tests/roof-room-cost.js, one alternating parent/candidate sample per area, 600 ticks each, 16 humans plus 24 bots):
- Tripoli: elapsed p95 6.942 → 6.383 ms; thread CPU 2,015.402 → 1,893.545 ms, shared retained roof mesh bytes 372,936 → 605,376. Baalbek: elapsed p95 5.965 → 6.325 ms; thread CPU 1,758.550 → 2,039.116 ms, shared retained roof mesh bytes 102,300 → 168,300. Timing results mixed; larger physical mesh cost is measurable, and the intentional collision/ring behavior changes mean these are not exact-snapshot equivalent workloads. No claim of general CPU acceleration.
