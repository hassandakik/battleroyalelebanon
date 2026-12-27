# Training and national weather · e232c49887160c60

2026-12-27 · Linux, Node 24.24.0, Chromium 143.0.7499.0 with SwiftShader. Based on GitHub main 631a589 (descendant of Windows integration 2b98a32). Build with `npm ci` and `npm run preview:offline`; set CHROME to Chromium, OUT to the capture directory, and repeat the browser tests with GPU=0 and GPU=1.

## Phase 09 · Time and weather

- Cycle and pause passed. `npm run matrix -- --weather` completed 240 accelerated steps across two full days on each renderer and ended at hour 11.999999999999899. In-cycle zero-time checks held state; the two cycle endpoints both retained 17 geometries and 9 textures on both renderers. The focused weather matrix does not create the operator poses used in the full matrix; those counts are not comparable to the earlier 19-geometry full matrix. The 28,800-step continuous-climate test and the 300 static-cover updates also passed in `npm test` (209 tests).
- Cover and visibility passed. A fixed-camera test on the original 631a589 source found 399 rain endpoints below a newly streamed roof inside its covered footprint. On this build none remain; removing the roof restores the original count immediately, including after a dry period. `tests/national.test.js` replays 15 town visits with 90 streaming updates per visit (15 origin shifts, 15 peak chunks), checking that changed cover invalidates the cached raster, that settled stationary streaming does not, and that recentering invalidates it only when the origin moves. The national map data is unchanged.
- Rain buffer transfer passed. `node tests/rain-browser.js` instruments the backend's real bufferSubData / writeBuffer calls for the rain position attribute, excluding initial buffer allocation. For all-exposed precipitation the old update path submitted the entire 28,800-byte vertex buffer each update. On both backends Low now submitted 5,760 bytes (80% less) and Medium 15,360 bytes (46.7% less); High still submitted 28,800 bytes. Frozen, fully covered and same-time restored-from-clear frames submitted zero position bytes. A first implementation using DynamicDrawUsage still submitted 28,800 bytes on a paused frame; the fix uses StreamDrawUsage and explicit versioned update ranges. The 256 KiB cover raster is allocated on first rain and reused, not reallocated each time the camera or streamed scene invalidates it. Drop counts and line length remain unchanged. These are API transfer bytes and CPU raster payload, not physical GPU allocation or FPS.
- Inspected both sets of fixed-camera rain captures (High, Medium, Low, covered, moving and restored) and the six Training views per backend at noon/night in clear weather, rain and fog. Both backends show matching rain densities; completely covered and clear frames match, removal restores the exact original frame, and the lane markings and foreground obstacles remain visible at night. Distant buildings and the lighthouse are appropriately muted in fog. The original rain distribution can still reveal diagonal bands at fixed angles; improve its decorrelation next without increasing particle counts or compromising continuity. The raster still represents solid-box extents, not arbitrary moving mesh surfaces. These are scoped local software checks, not physical-device acceptance for phases 04, 06 or 07.
- Both `npm run visual` runs passed on the standalone build; inspected all eight in-game captures. The High sunset cast shadows, Medium noon rain retained visible sentry rings and supplies, and Low night fog retained the orange target rings, dark rifle silhouette and lit lane. WebGL 2 eight-interval averages were 991.6, 847.9, 458.3 and 339.6 ms; WebGPU 895.8, 941.6, 320.8 and 333.3 ms, respectively for High sunset, Medium rain, Low night fog and Low sunset. These slow measurements overlapped other software tests and do not meet the sustained physical frame budgets. Initial runs on the intermediate build under heavier concurrent load timed out waiting on UI. The final runs completed with no page or shader errors.

- `WEATHER=Rain node tests/national-browser.js` also passed on the built national map via WebGL 2. The scenario entered Tripoli and Baalbek, sampled automatic chute deployment at 26 m and then landed at 100 HP. The initial 127–135 m descent screenshots show sky and radar with terrain obscured by storm haze; nearby terrain is visible in the final landed capture. Improve high-altitude storm visibility and inspect landings from other towns. Corrupt-map recovery also passed. This is a spot check, not a complete all-town weather/device qualification.

# Training build · fe35535c92c202af

2026-12-27 · Linux, Node 24.24.0, Chromium 143.0.7499.0, SwiftShader. Set CHROME to the executable. Run `npm run matrix -- --shore` and `npm run matrix` on loopback with GPU=0 then GPU=1. Review the captures under /tmp/BRL-gl and /tmp/BRL-gpu. These checks cover the rooftop course. See ROADMAP.md for South. Physical GPU and sustained frame budgets remain open.

## Phase 08 · Sea and sky

- Perimeter review passed. The five roof and six shore views per tier per backend showed the bay extending to the horizon, with no visible gap at the retaining wall or lighthouse. At eye height the railing blocks part of the foreground. Detailed reflections were visible on High. The flat Low surface retained the horizon.
- Wave sequence passed. Eight captures per backend at 83 ms spacing changed over time. Inspected early, middle and end frames for highlights and reflection alignment at the beacon. No visible jump in those views. South has a separate regression check for wave phase across origin shifts.

## Phase 09 · Time and weather

- Cycle and pause passed. Each renderer completed 240 accelerated frames over two days, held state at zero time and returned to noon. The two cycle endpoints on each renderer retained 19 geometries and 9 textures. These counts do not measure physical GPU memory.
- Cover and visibility passed. `npm test` checked the 28,800-tick climate sequence and 300 updates of rain against static cover across three presets. Rain and fog reviews at noon and night showed the near targets, barriers and lane markings. Distant buildings faded into fog. The checks exclude moving cover.

# Training build · b0c8ac16a1467ede

2026-12-27 · Node 24.24.0 · Chromium 143.0.7499.0 on Linux · SwiftShader

Repeat with CHROME set and GPU=0 for WebGL 2, then GPU=1 for WebGPU. Run `npm run matrix` and `npm run matrix -- --shore` on loopback. Inspect /tmp/BRL-gl and /tmp/BRL-gpu. Scope is the Training rooftop. South has separate spot checks in ROADMAP.md. These runs cannot qualify a physical GPU or confirm thermal performance.

## Phase 08 · Sea and sky

- Perimeter review passed. Reviewed five roof viewpoints and six closer shoreline and beacon views per preset on each backend. Low and High showed a continuous bay, horizon and joined lighthouse base. Near railings partly hide the shore. Side views show the built-up city. No visible breaks or floating structures in the inspected frames.
- Wave sequence passed. Eight frames at 83 ms intervals changed on each backend. The inspected highlights and beacon reflection on High followed the water without visible jumps. Low uses simplified water. `node tests/sea-allocation.js` separately checks reuse on the travelling South surface.

## Phase 09 · Time and weather

- Cycle and pause passed. Both backends completed 240 accelerated frames across two days and returned to noon. Zero-time draws held climate state during transitions. No renderer errors. Both cycles ended at 19 geometries and 9 textures per renderer, one more of each than the preceding report. These are object counts. GPU bytes remain unmeasured.
- Cover and visibility passed. `npm test` checked 28,800 simulation ticks and rain endpoints over static cover for 300 updates across the three tiers. Reviewed noon fog and night rain captures. Nearby obstacles and roof markings remained visible with haze reducing distant contrast. Moving shelters and other maps fall outside this test.

# Training build · ab52f42a66469eb2

2026-12-26 · Linux · Chromium 143.0.7499.0 · SwiftShader · Node 24.24.0

Scope is the original rooftop training scene. The visual matrix is a loopback test of the source modules. Both backends ran with GPU=0 and GPU=1. No phone, desktop GPU, or thermal data is represented. The environment passes used the same shoreline and climate modules before the final character-only gait and ground-alignment edits. Repeat after changing any relevant module or scene geometry. Hardware and release gates remain separate.

## Phase 08 · Sea and sky

- Perimeter review passed. Run npm run matrix and npm run matrix -- --shore on each backend. Five rooftop views plus six edge and beacon views per tier at 480 × 300 showed continuous land and water at the bay, retaining walls and lighthouse base on High and Low. The side and rear views look across the fictional city. Railings partially obscure the near shore at eye height. No visible floating base or horizon break in these views.
- Wave sequence passed. Eight consecutive views at 83 ms spacing changed with time. The sun path and highlights were consistent with the viewing direction in the inspected samples. A world-space analytic beacon reflection and sky reflection are used on detailed water. Low intentionally omits detailed reflections and uses a moving flat surface. The tests also cover geometry reuse. This review does not extend to future geographic shorelines.

## Phase 09 · Time and weather

- Cycle and pause passed. Each renderer ran 240 accelerated frames spanning two full days with changing weather. Zero-time renders during transitions held the same climate state. The final hour returned to noon. Geometry and texture counts ended at 18 and 8 after both passes. No shader or page errors. Counts are renderer objects, not GPU bytes. A separate 28,800-step check sampled each 60 Hz update with bounds on direction, light, rain and mist.
- Cover and visibility passed. The automated rain test checked the displayed line endpoints over cover at three detail levels across 300 updates. Edge views plus day and night fog and rain captures retained visible near obstacles, roof markings and horizon haze. Heavy night fog intentionally obscures distant buildings. The cover grid represents the course's static boxes. Moving shelters and other maps need new tests.

## Open work

- Phase 02 and Phase 05. npm run lifecycle on each backend dispatches three concurrent touches, alternates 20 resize and page lifecycle event sequences, checks scene capture size and duplicate callbacks, validates a partial device report and disables WebGL 2 to test startup recovery. npm run qualify covers denied lock, preference reset and forced WebGL loss. Synthetic events do not reproduce real OS suspension, touch hardware, physical cutouts or a real WebGPU device reset. Run on iPhone Safari, Android Chrome and GPU-backed desktop Chromium.
- Phase 04. The two timed modes are available in Device test. Unit tests exercise full-length simulated timestamps and a forced stall. Run the physical protocol in PRODUCTION.md. Slow software renderer timings cannot qualify the frame budget.
- Phase 06. Daybreak, noon, sunset and night captures changed independently with shadows and baked AO disabled on both backends. Check grazing-angle stability and performance on hardware.
- Phase 07. Reviewed dry, wet and compressed samples. The BC4 mip chain is 699,064 bytes. WebGL 2 used the R8 fallback. Driver allocations and physical-device comparisons are still missing.
- Phase 10. The operator has profiled weighted clothing, articulated gloves and boots, three palettes, landing and camera blends, plus plane alignment from the physics surface normal. Tests cover both soles on a 15-degree plane, 1,080 pose updates and steady planted movement at 4.5 and 8 m/s. Check rapid direction changes, clipping at step edges and the final appearance in close-up before character sign-off.

## Final rerun

Both lifecycle suites passed on ab52f42a66469eb2, including interrupted report downloads and unsupported startup. The WebGL loss test reached the recovery screen. A short WebGL software sample returned 4.89 FPS across ten intervals under concurrent load. This is a pipeline diagnostic only. Both standalone smoke runs passed.

The WebGPU motion review sampled 36 views across sprint, strafe, reverse, airborne, landing and idle poses. The model remains stylized. The previous sprint solve slid roughly 7 cm per grounded frame on average at 60 Hz. The updated regression requires less than 4 mm between adjacent samples during steady contact with the flat floor at 60 Hz. It covers five directions at both speeds. A separate test checks idle heel and toe heights within 2 mm on the ramp in four orientations. The motion studio holds the root in place and cannot certify complete moving contact or garment clearance.
