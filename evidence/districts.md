# District acceptance · f2439adf0dedb9bb

26 December 2026 · Linux · Node 24.24.0 · Chromium 143.0.7499.0 with SwiftShader WebGPU and WebGL 2.

The acceptance scope is the 17 individually selectable district scenes listed in GEOGRAPHY.md. It excludes seamless streaming, driving, navigation, physical device qualification and release. The tests use freely available software. Neither the browser runs nor timings qualify physical hardware.

## Phase 11

Terrain checks passed. Rebuild with tools/districts.py per GEOGRAPHY.md. The second extraction matched the first byte for byte. src/lebanon.json SHA-256 d82dc3601b9cd74cdb5dfd53d37982a17ce7cee8359ed0a88c9ac7c3a5dd633b. Source readings were 3,080 m at the 3,088 m reference summit and 0 m after sea clamping. The full grid is 6,137 samples. npm test checks geographic round trips, valid sample ranges, finite meshes, all duplicate tile coordinates, 16 tiles and 16,641 unique grid vertices per area. The same indexed arrays drive terrain collision. The player settled safely in all 17 areas.

## Phase 12

Local road checks passed. The generator measured 0.07017 m maximum point rounding error against the projected lines, below the 0.1 m limit. This measures the transformation, not surveying accuracy. Tests checked 1,088 way fragments, 5,175 segments, 982 junctions of degree three or more and 160 motorway segments. Every segment connects its endpoints in both directions at one grade. Each district had a component of at least 30 nodes and at least one junction. There were 83 components across the 17 graphs. Clips and separate grade layers remain disconnected where the source subset does not provide a continuous path. No artificial links were created. Physical bridge ramps, tunnel traversal and routing between areas are outside this road-layer test. The in-game ODbL download and credits were inspected and the downloaded file parsed on both backends.

## Phase 13

Building checks passed. Deterministic procedural generation placed 3,747 exterior lots in six regional styles. Every exterior lot passed the clearance check against road widths and protected landmarks. The main building includes an accessible balcony, parapets and a serviced roof. The player reached the roof in every district. The exterior scene maximum before player, sky and weather was 138,246 triangles and 527 static solid boxes, below local regression limits of 250,000 and 700. This measures geometry, not frame rate. Outlying buildings are solid shells.

## Phase 14

Interior checks passed. tests/interior.test.js replays the full return trip, blocks passage at the closed shop door and refuses out-of-range interaction and closing on the capsule. It enters the apartment, balcony and roof, descends, exits and resets both doors. tests/geography.test.js repeats the ascent through the actual terrain and scene colliders across all 17 areas. The existing camera and low-ceiling regression tests also passed. Initial browser testing identified a focus problem after tapping the interaction button. The control now releases focus. Both keyboard E and simulated touch opened the shop on the final run.

## Phase 15

Regional review passed. The two landmark centers matched the original OSM centroids within a centimetre in local coordinates. The models are interpretive. Reviewed the clock tower, blue-domed mosque, rooftop, apartment, stocked shop, Arabic signs, facade, props, trees and overhead roads in Downtown on both backends and the Bsharri variant on WebGL 2. Increased street planting, added regional roof forms and decreased excess haze after the initial review. The location picker contains all named regional stops, including the public airport approach. No claim of full national footprint coverage.

## Reproduction

1. npm run check:local passed 44 tests and produced 3,183,968 standalone bytes and 1,117,562 gzip bytes. An isolated npm ci --offline rebuild was byte-identical. npm run soak completed two identical 72,000-step runs.
2. Set CHROME and URL to the Chromium executable and built HTML file URL. Run npm run smoke and npm run travel with GPU=0 then GPU=1. The first smoke run looked for FPS in the newly added address output and timed out. After targeting #metrics, both passed with the original timeout. Travel checked the atlas download, menu navigation, street, shop and return to training. npm run qualify reached forced WebGL recovery. A short 10-frame sample measured 3.52 FPS under software rendering and concurrent load. Hardware qualification remains open.
3. Run AREA=0 npm run matrix with each GPU flag and AREA=14 GPU=0 npm run matrix. Inspect sight and region images in /tmp/BRL-gl and /tmp/BRL-gpu. These are 480 × 300 render inspections. The standalone interaction runs use 390 × 760 and 900 × 530. No hosted CI or external publication.
