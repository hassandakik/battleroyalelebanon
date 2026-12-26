# Delivery register

A check requires working implementation and reproducible verification. Keep future milestones open until tested. Record physical-device and network results separately from simulation. No hosted CI before the final gate.

## Current status

21 of 30 phases have documented verification in their stated scope. Build d2010779818c32ad passed 113 tests, 144,000 movement steps, byte-identical independent packaging, both software browser smoke tests and 12 training and 28 arena layout checks. Standalone size is 3,300,137 bytes raw and 1,162,772 gzip. See [prior room results and reproduction commands](evidence/room-audio.md). The previous [profiles and recovery](evidence/profiles.md), [match](evidence/matches.md), [training](evidence/training.md), [operator](evidence/operator.md), [district](evidence/districts.md) and [gameplay](evidence/gameplay.md) reports apply to their recorded builds.

### Training sentries and stable district shadows · 2026-12-26

- Build d2010779818c32ad. Node 24.24.0, npm ci, npm run check:local and npm run soak passed. A separate clean install produced identical HTML. Set CHROME to Chromium 143.0.7499.0 and URL to the standalone file URL. Run npm run qualify, node tests/touch-layout.js and node tests/arena-layout.js. With GPU=0 and GPU=1 run npm run smoke, npm run play and npm run visual. Reviewed the four presets, aiming, driving and training feedback. The short SwiftShader diagnostics under concurrent work took 187.5–439.6 ms/frame on WebGL and 189.6–360.4 on WebGPU, above target. These software runs provide no hardware qualification.
- Phases 04 and 06. Run node tests/render-matrix.js with --drones and --lights separately on both backends. The three original targets at 88de853 took nine draws and 2,556 triangles in the isolated wide shot, excluding the background. Instanced housings and illuminated rings took two draws and 2,280 triangles on each backend, excluding shadow passes. Reviewed front, oblique and charging views. The ring and iris reset exactly after the warning. Hit spheres and respawn timing are unchanged.
- Phase 06. The old one-metre district shadow steps moved a fixed probe by up to 15.995 shadow texels at dawn in tests/visuals.test.js. The new light-space alignment limited movement to one texel in each 201-position sweep. Run AREA=0 node tests/render-matrix.js --shadow-pan with both GPU settings. Seven frames at each of four fixed times crossed the former snap boundary. Projected movement was at most one texel within floating-point precision, with fractional error below 1e-5. Reviewed both sets of storefront and interior frames. Moving sun and sustained hardware review remain open.
- Phases 05 and 27. Run node tests/training-cues.js and node tests/practice-browser.js. The directional chevron and sound now require a clear shot within 32 m. A hit leaves a distinct 42-tick arc that tracks turns. Reviewed first-person warning and impact frames. Offline audio measured impact channel RMS of 0.00165 and 0.02216, reversed on the opposite side. No covered warning, one exposed warning and zero signal after pause. Listening and local pronunciation review remain open.
- Phases 29 and 30. The review tool previously accepted a half-width sample at full scale. Tests now reject inconsistent buffer dimensions, impossible percentile totals and reordered checkpoints. node tests/desktop-browser.js rejected software acceleration and both interrupted captures. Save the standalone from 88de853 and pass its path to node tests/rollback.js. Old, new and restored versions booted locally. Corrupt archives were rejected and database recovery preserved existing data.
- Next, check low-tier rendering costs and shadow stability while moving through district streets. Capture matched weather and endurance evidence on a GPU desktop, lower-end Android and iPhone Safari for 02, 04–07 and 29. Keep 28 pending independent review. Final free CI, live recovery and approved publication remain deferred. The release gate still blocks at 21/30.

### Field pack, rooftop weathering and renderer recovery · 2026-12-26

- Build 114a4ccff8e750d7 from Node 24.24.0. Run npm ci, npm run check:local, npm run soak and npm run qualify. Set CHROME to Chromium 143.0.7499.0 and URL to the standalone file URL. Run npm run smoke, npm run play, npm run visual, npm run lifecycle and node tests/device-loss.js with GPU=0 and GPU=1. All browser evidence here uses SwiftShader and simulated input. The clean install in a separate directory reproduced identical HTML.
- Phases 02 and 05. Before the change B kept the pointer locked and left keyboard focus outside the inventory. Run node tests/bag.js. Keyboard at 800×480 and touch at 320×568 and 568×320 passed opening, Tab in both directions, dropping supplies, preventing stray crouch and fire, Escape, Done and interruption. Lock returned only for the locked desktop case. Reviewed the compact landscape and portrait pack, including unavailable actions and quantities. Run node tests/touch-layout.js and node tests/arena-layout.js for the 12 and 28 layout cases. Both rendering paths passed 20 lifecycle cycles, simultaneous move/look/jump, unsupported startup and recovery from device loss. When WebGPU exposed no adapter, the game started with a single WebGL canvas, displayed the course and paused successfully.
- Phases 04 and 07. To reproduce the CPU comparison, create .baseline under the checkout. Export git show 0608130:src/surfaces.js and git show 0608130:src/compress.js into .baseline/surfaces.mjs and .baseline/compress.mjs respectively. Run node tests/roof-bench.js .baseline. Nine alternating pairs gave median combined map generation and BC4 encoding times of 293.96 ms before and 119.47 ms after in this Node environment. An earlier pass during development measured 308.27 and 117.26 ms. The packed map, height data and all 11 BC4 levels matched byte for byte. Mip payload including guides and exposure is 4,565,673 bytes for R8 or 3,866,636 for BC4. These are computed payloads. GPU allocation and startup times on hardware remain unmeasured.
- Phases 06 and 07. Run node tests/render-matrix.js --lights and --deck separately on both GPU settings. Reviewed all four lighting presets, dry and wet close-ups and overhead views, compressed detail and night fog. Large-scale weathering and rain now reuse the existing packed map. The two adjacent-slab comparisons measured mean green-channel differences of 3.39–3.61 dry and 5.74–6.30 wet. WebGPU BC4 vs R8 mean absolute RGB error was 0.00024 levels, maximum 1. Both paths restored the original lighting frames exactly. The 11-frame seam pan peaked at 11 levels on WebGL and 10 on WebGPU, with contrast 8.08 and 8.24 respectively. Each time preset reported 9 textures and 16 geometries. Reviewed gameplay views across all three presets. The short software diagnostic measured 206.2–516.6 ms/frame on WebGL and 358.3–572.9 on WebGPU with other checks running. Both exceed the device budgets and do not qualify hardware.
- Phases 23 and 29. node tests/network.js passed with 18 delayed inputs, 10 skipped, 9 lost responses and recovery at sequence 101. BRL_FAULTS=1 node tests/load.js --clients=100 passed the 30-second loopback run with 20.02 Hz, 51.15 ms p95 interval, 1.14 ms drift and 72 kB/s per client. One reconnect and seven reordered and isolated input cases passed. Internet and physical device performance remain unmeasured.
- Phase 30. Save the standalone from 0608130 and pass its path to node tests/rollback.js after rebuilding. Local boots passed for 041de089e83b2916, 114a4ccff8e750d7 and the restored original. Corrupt archives were rejected and the isolated database restoration preserved the existing database.
- Next for 02 and 04–07, repeat loss, focus, control reach, sustained frame and memory tests plus wet-surface review on GPU desktop, lower-end Android and iPhone Safari. Keep 27 open for listening and Lebanese pronunciation review, 28 for independent review, 29 for physical device sessions and 30 for final free CI, authorized publication and live recovery validation. No hosted CI or deployment.

### Touch combat, deck rendering and drone feedback · 2026-12-26

- Build 041de089e83b2916. Use Node 24.24.0, npm ci, npm run check:local, npm run soak and npm run smoke with GPU=0 and GPU=1. Set CHROME to Chromium 143 and URL to the standalone file URL. A separate install and rebuild matched byte for byte. All browser and audio measurements here used software rendering or simulated input.
- Phase 05. Run node tests/arena-input.js, node tests/arena-layout.js and node tests/touch-layout.js. Before the fix a canvas tap left the trigger held, draining 24 rounds to 19 during observation. After release the count held at 23. Manual reload, simultaneous move and fire, cancellation and freeze passed. Expanded checks exposed small Pause, Ride and Open buttons in five landscape layouts. All 12 now pass. The arena passed 28 portrait and landscape cases including simulated insets, voice, captions and ping. Reviewed the 568×320 reload view.
- Phases 04, 06 and 07. Run node tests/render-matrix.js with --deck then --lights on each GPU setting. Reviewed four times of day, dry and wet tiles, fog and night lights. Filtered shader lines replace 22 thin boxes. A 10 cm pan in 1 cm steps at 480×300 without MSAA reduced the peak frame-to-frame green channel change across a 704-pixel joint strip from 47 to 11 on both backends. Column contrast remained 8.43 WebGL and 8.42 WebGPU. To compare, use the same inspection scripts with src/world.js and src/surfaces.js from 485e500. Shadow and AO changes restored exactly with 9 textures and 16 geometries. Measure real GPU cost, grazing angles and allocation before signing off.
- Offline camera motion now interpolates between 20 Hz poses. Local aim, collision, events and scoring stay authoritative. Tests cover shortest-angle turns, resets, respawns and teleports. On 4e3fe166dacae105 before the final training button CSS change, both GPU settings passed node tests/play.js. GPU=0 node tests/battle.js, node tests/multiround.js --reconnect, GPU=0 node tests/battle.js --rooms and npm run qualify passed. The WebGPU battle and a repeat of WebGL training passed on 041de089e83b2916. Reviewed drop, firing, optic and vehicle views.
- Phase 27. Run node tests/training-cues.js and node tests/practice-browser.js. Reviewed first-person warning and damage frames. Drone tracers terminate at the first obstruction and expire after eight simulation steps. The audio graph produced one warning per charge with channel RMS 0.02023 and 0.00165, reversed after a half turn and zero on pause. Mixed pointer release preserved held keyboard fire. Listening and Lebanese voice review remain open.
- Phase 30. Save the standalone from 485e500 and run node tests/rollback.js with its path after rebuilding. The old, current and restored files booted, corrupt data was rejected and an isolated SQLite fixture was recovered without overwriting its source. Next repeat the mobile controls and renderer checks on hardware, profile frame stalls and collect paired weather and endurance results. Independent review, final free CI and release approval remain outstanding.

### Graphics recovery, tactical map and server timing · 2026-12-26

- Use Node 24.24.0, npm ci, npm run check:local and npm run soak. Set CHROME to Chromium 143 and URL to the file URL of dist/Lebanon-Training.html. Run node tests/touch-layout.js and node tests/radar.js. For GPU=0 and GPU=1 run npm run smoke, npm run lifecycle and node tests/device-loss.js. All passed on c3d8bcee59f9b9ae using SwiftShader. Each backend passed 20 lifecycle cycles, simultaneous simulated touches, partial export and unsupported startup. An injected WebGL loss in a room previously left the lobby and combat controls active. The new shutdown stops battle drawing, effects, polling and the microphone. WebGL reload and WebGPU device destruction followed by WebGL fallback each allowed a fresh match with voice off. These restarts do not restore an interrupted match.
- On 676765a (363e8b1ad81a134c), node tests/render-matrix.js --lights with each GPU setting passed without the old warm-up. The first WebGPU shadow camera now uses the correct depth range. Reviewed all four times side by side. The first Dawn image has visible cast shadows, night lane lights remain distinct and both toggle sequences restored each original exactly. Both paths held at 9 textures and 16 geometries. No physical GPU allocation measurement. Reviewed both node tests/battle.js drop and firing captures and the radar fixture. Teammates have diamond markers, the player arrow turns, pings pulse and the danger area shows the direction back inside. Map redraw skips unchanged ticks.
- Reproduce spawn and bot comparisons with `git show 3682d8e:src/round.js > /tmp/old-round.mjs` then `node tests/round-replay.js /tmp/old-round.mjs`. Across 120 paired FFA seeds, 100-player creation fell from 10.10 to 0.45 ms median and 20.42 to 3.88 ms p95 on this shared host. Timings vary. All initial states and 214,537 ticks across 180 full matches were identical. The new search stops scoring a spawn as soon as it cannot win. Bots select targets without sorting.
- On the recovery build, both GPU settings passed node tests/battle.js. The training checks in npm run qualify passed. Also, node tests/multiround.js --reconnect, GPU=0 node tests/battle.js --rooms and node tests/host.js passed. Duo identity survived interruption, the pair finished and started another match. Two-way synthetic audio, explicit re-consent, chat, pings, profile restart and session expiry passed.
- Phase 23 passed the [local multiplayer requirements](evidence/local-rooms.md) on the server at 676765a. Both complete mixed sweeps passed at 8, 16, 32, 50 and 100 HTTP clients. At 100 players the two 120-second runs held 20 Hz with 54.55 and 54.18 ms p95, −6.85 and −7.83 ms drift and 66 and 67 kB/s each. The second run added reconnection, late input and isolation probes. Individual stalls reached 163 ms. Investigate dispatch jitter, repeat after server changes and reopen on any regression. Internet operation remains unqualified.
- Next for 02 and 04–07, repeat loss, sustained performance, touch reach, lighting and texture allocation checks on real desktop and mobile hardware. Keep 27 open for listening review, 28 for independent review, 29 for device sessions and 30 for final validation and release approval. Keep hosted CI deferred.

### Night training and reconnect checks

- On Node 24.24.0 run npm ci, npm run check:local and npm run soak. Set CHROME to Chromium and URL to the file URL of dist/Lebanon-Training.html. Run npm run smoke with GPU=0 and GPU=1, node tests/touch-layout.js and node tests/multiround.js --reconnect. The 568×320 Fire and Bag overlap was fixed. The new touch optic is available outside the bag. Unit tests check its unobstructed aim ray through recoil and the 30-tick return-fire warning.
- Phases 02 and 04–07 stay open. Chromium 143 software rendering only. Run node tests/render-matrix.js --lights with each GPU setting. In the final scene source, both backends showed changes for shadow and AO toggles at Dawn, Noon, Sunset and Night. Restored images matched exactly after a WebGPU warm-up render. Without warm-up the first Dawn frame lacked shadows, so investigate first-frame readiness separately. Reviewed wet and dry tiles, BC4 and fallback, fog, covers and both sight views. The guide lights separate the lane from the darker deck. The new R8 mask adds 21,845 bytes including mip levels and the 74 lenses use one mesh. Verify actual allocations, contrast, control reach and sustained frame times on devices.
- Phase 23 remains open. The mixed script on build bb20dbe26a0ae343 with server CPU 3, driver CPUs 4–5 and browser CPUs 6–8 measured 51.67, 51.90, 55.00, 54.34 and 64.94 ms p95 at 8, 16, 32, 50 and 100 clients. The last missed 60 ms. In the 120-second run 100 clients measured 20 Hz, 57.73 ms p95, −3.65 ms drift and 63 kB/s each. The duo reconnect timed out. On 830f00f9e2692767, repeating both multiround suites alongside node tests/load.js --clients=100 with the same CPU layout produced 58.56 ms p95 and 59 kB/s each but failed with −51.01 ms drift. Start lateness was 52.08 ms and end lateness 1.07 ms, with zero schedule shift. Extra software renderers shared this host. Profile the admission burst on reserved CPUs and repeat the full workload. Keep both raw thresholds.
- The browser now stops voice capture on offline events and requires a new successful room response to confirm recovery. Two browser contexts preserved the room through a 3.8-second interruption, completed a duo match and started a rematch.
- Build 830f00f9e2692767 passed seven two-context matches (node tests/multiround.js with and without --squads). GPU=0 node tests/battle.js --rooms verified two-way synthetic RTP, ended tracks, ignored an online hint during the outage and required fresh consent. Only the injected disconnected request on the affected page was expected. No real microphone was tested. The clock and network tests recovered after 9 missing replies and a 307 ms stall. GPU=0 and GPU=1 node tests/play.js passed the optic, crouch, firing, reload, audio, driving and exit checks. Earlier simultaneous WebGPU runs stalled and were stopped before repeating sequentially.
- The only runtime change after 830f00f9e2692767 clamps a first animation timestamp preceding benchmark startup to zero elapsed time. This prevents empty immediate-pause exports without advancing warmup. The initial WebGPU lifecycle check also reported a duplicate timestamp once. The new test records callback details and checks for duplicate outstanding requests as well. On d174495b6c90a0e7 both GPU=0 and GPU=1 node tests/lifecycle.js passed 20 cycles each, three emulated touches, partial export and unsupported startup. The duplicate warning did not recur. Keep phase 02 open and repeat on hardware.

### Laptop and arena follow-up

- Run Test-Laptop.cmd from a fresh Windows checkout with Node 24 and Edge. The launcher checks the build and runs both timed pairs. It samples JS heap, collects warmup screenshots and screens exports. Windows execution, screen review, device loss, sustained memory, GPU and phone checks remain open. No laptop was connected.
- Run node tests/desktop-browser.js with CHROME pointing at Chromium. Both interrupted downloads and SwiftShader were rejected. The screenshot checks passed. After setting the correct standalone URL and Vulkan software driver, GPU=0 and GPU=1 smoke and battle tests passed with Chromium 143. Reviewed drop and firing captures in portrait and landscape. Both showed a deployed canopy, team colors and aim line. Physical readability remains open.
- The arena clips ground markers independently of elevated rigs. A 100-player fixture drew five rings and four shadows, including one airborne marker. Nearest-target aim skips sorting and tests cover ties, exclusions and fallback.
- Loopback fault tests recovered after nine lost responses and a clock stall of 348 ms with 0.35 ms drift. Reproduce with node tests/network.js and node tests/clock.js.

- Phase 23 mixed rerun on df6f00b6 with unchanged server code. Set CHROME to Chromium 143, BRL_SERVER_CPU=3, BRL_CLIENT_CPUS=4-5 and BRL_RENDER_CPUS=6-8 for bash tests/mixed.sh. Seven two-context matches completed. Short p95 intervals at 8, 16, 32, 50 and 100 clients were 51.64, 51.43, 54.81, 56.03 and 57.78 ms. The 120-second 100-client trial reached 20.01 Hz, 56.14 ms p95, 197 ms maximum and 63 kB/s each. Raw drift was −120.29 ms, outside the 50 ms limit. This shared host also ran builds, browser checks and a separate load run whose browser binary was missing. That incomplete run failed at 50 clients (61.89 ms) and 100 clients (−80.96 ms drift). Keep the phase open. New diagnostics preserve the raw gate. BRL_SERVER_CPU=3 taskset -c 4-5 node tests/load.js --clients=100 measured 1.15 ms initial and 0.59 ms final lateness, zero schedule shift, −0.56 ms raw drift and 52.64 ms p95 in a separate 30-second run. Repeat under the full mixed workload before attributing the earlier failure.
- Rendering now batches rings, contact shadows and shot trails. In a synthetic scene of 100 players with two visible, the camera needed two animated rigs and preserved incoming offscreen fire. No physical FPS claim.
- 02 and 04–07 remain open under [the production gates](PRODUCTION.md). Both software renderers passed 20 lifecycle cycles each. Check real iPhone Safari, lower-end Android Chrome and desktop GPU behavior, sustained budgets, device loss, touch, shadows and texture allocation. SwiftShader and emulated touch do not qualify.
- 23 remains open. Inputs are bound to rounds and shots use compact snapshots. The default 30-second sweep passed 8, 16, 32, 50 and 100 clients at 55.42–59.31 ms p95. The default 100-client 120-second run passed at 20 Hz and 58.67 ms p95. Under a different concurrent workload, the Linux CPU affinity trial missed the 60 ms p95 limit at 16 and 32 sessions and tripped the whole-tick drift check at 50. The mixed 100-client endurance run measured 65.82 ms p95, including 1.40 ms p95 simulation and 29.22 ms p95 dispatch delay measured separately. Next profile scheduling and event-loop pauses on a host with independently reserved capacity and repeat the complete sweep. Keep the 20 Hz and 60 ms gates.
- 26 passed for authenticated device profiles on the local server. Completed matches between opposing profiles award server-calculated XP and update the leaderboard. Browser practice records are separate. This does not establish public service readiness.
- 27 remains open. Training and district sound now covers driving, rain, surface changes, combat and movement. Check speaker and headphone mix and local Lebanese pronunciation by listening. Review performance on district startup under contention.
- 28 remains open. Account moderation includes categorized reports, a local CLI, time-limited suspension, reversal, retention and enforcement across sessions. Independent security and abuse review, including guest evasion, remains necessary.
- 29 has an export checker. Collect paired weather and endurance reports at the hardware stage. 30 has a local recovery prototype. The old build, candidate and rollback booted and a database fixture was restored. Public monitoring, release operations, final free CI and approved launch are outstanding. No publishing, paid services or hosted CI.

## Foundation

- [x] 01 Repository, pinned dependencies, isolated modules, local scripts and contribution rules.
- [ ] 02 Three.js WebGPU scene, WebGL 2 fallback, perspective camera, resize and device-loss handling.
- [x] 03 Rapier fixed-step capsule, gravity, grounded jump, solid roof, barriers, sprint and reset.
- [ ] 04 Touch and hardware detection, three quality budgets, adaptive resolution, overrides and FPS readout.
- [ ] 05 Loading, solo menu, desktop and touch HUD, persistent preferences, pause, resume, restart and exit.

## Visuals

- [ ] 06 Lighting, shadow maps and ambient occlusion. Compare quality tiers on the course with timings and screenshots.
- [ ] 07 Licensed PBR materials, texture compression, mip levels and measured memory limits.
- [x] 08 Animated sea, reflections and atmospheric sky. Verify shorelines and low graphics fallback.
- [x] 09 Day cycle and weather including fog and rain. Verify transitions and visibility.
- [x] 10 Original or licensed characters, clothing, skeletal animation and responsive blends.

## Lebanese world

- [x] 11 Licensed elevation, geographic coordinates and terrain tiles. Validate known heights.
- [x] 12 OSM roads, intersections and highways. Check attribution, alignment and connectivity.
- [x] 13 Procedural regional architecture with balconies and accessible rooftops.
- [x] 14 Enterable apartments and shops with tested stairs, doors and collision.
- [x] 15 Beirut landmarks, Arabic signs, street props and vegetation. Extend regional coverage.
- [x] 16 Stream terrain, props and LODs. Drive across tile boundaries with stable memory and no gaps.

Start in Beirut including Downtown, Hamra, Achrafieh and Karantina. Cover Dora, Bourj Hammoud, Jounieh, Byblos, Tripoli, Sidon, Tyre, Zahle, Baalbek, Bekaa, mountain regions and Beirut airport. Verify coverage against source data.

## Gameplay

- [x] 17 First and third person, crouch, vault and full locomotion with camera collision.
- [x] 18 Ranged gameplay, recoil, reloads and attachments with hit and timing tests.
- [x] 19 Loot, inventory, healing, armor and health. Test item conservation and elimination.
- [x] 20 Cars, motorcycles and trucks. Test driving, seats, impacts and recovery.
- [x] 21 Navigating bots, configurable difficulty and squads. Verify complete offline matches.
- [x] 22 Drop, parachute, shrinking zones, eliminations and victory. Test complete rounds and rematches.

## Online play

- [x] 23 Authoritative multiplayer and synchronization. Test loss, latency, reconnect and scale from 8–16 to 32, 50 and 100 as measured targets.
- [x] 24 Parties, friends, invite codes, private rooms and matchmaking. Test solo through five-person squads, team deathmatch and free for all.
- [x] 25 Opt-in voice, text, pings, mute, block, reports and moderation. Verify privacy defaults.
- [x] 26 Accounts, profiles, progression, statistics and ranking. Test permissions and persistence.

## Release

- [ ] 27 Licensed spatial audio, footsteps, environmental effects and Lebanese voice lines. Verify directional cues.
- [ ] 28 Defensive server validation, account protection, abuse controls and security review.
- [ ] 29 Physical phone and computer matrix, frame-time and multiplayer load reports, regression fixes. Target 30 FPS low-end and 60 FPS capable hardware.
- [ ] 30 Final free CI, deployment, updates, monitoring, backups, restore and rollback drill, authorized public launch. Confirm zero-cost limits before provisioning.

## Battle royale across Lebanon

The main game is a full battle royale on the Lebanese map, starting with the original 17 districts, then South Lebanon, then the whole country. These stages follow the 30 phases above and are tracked separately from the readiness count.

- [x] L1 Offline solo match in each district with parachute drop, bots, loot, vehicles, closing ring, result and rematch.
- [x] L2 District squads of up to four, squad markers, spectating, saved results, and bots that drive, ride along and search the furnished building.
- [x] L3 Online district matches with server-owned movement, terrain, hits, loot, vehicles and ring, in rooms of up to 16 people. Local server by default, configurable for hosting. No public service exists.
- [x] L4 South Lebanon as one connected, streamed map at real size with its twelve districts in place, free travel and 40-player matches around each town, offline and online. Local landmarks are still open.
- [ ] L5 All of Lebanon. tools/fetch-roads.py saves the roads of the whole country and src/region.js streams any area of this kind. The data must then load on demand, because one file for the country would be too large.

L1 was checked on 2026-12-26 with Node tests and Chromium software rendering on WebGL 2. WebGPU lost its device at startup in that environment, before and after this change, and recovered to WebGL. No physical device was tested.

L2–L4 were checked on 2026-12-26 with Node 22.24 in the same environment. tests/online.test.js runs a browser model against the real server match at 200 ms delay, with packet loss, a three-second outage, forged commands and two people fighting. tests/region.test.js travels from Sidon to Tyre, checks every town edge and finishes a match around all twelve towns. tests/district-online.js joined two browser contexts by invite across towns, on a district and on the connected map. No physical device, real network or independent security test was done. Next: play on real phones and over the internet, tune, then collect the evidence for phases 28 and 29.

## Evidence and next work

Foundation uses local Node tests and a Chromium software renderer. Device emulation does not establish real hardware FPS or Safari compatibility. Keep physical benchmarks open for phase 29.

Verified on 2026-12-26: five Node tests passed, Vite production build passed, and both standalone Chromium smoke runs passed (WebGPU desktop and WebGL 2 touch emulation). Exercised loading, graphics choice across reload, training, pause, restart and exit.

### Historical prototype checks • 2026-12-26

- 06 • Direct and hemispheric lighting, 1024² shadow map with casting props and player, roof contact AO with an independent switch. Low disables shadow updates. Screen comparison harness in tests/visual.js.
- 07 • Original procedural PBR roof, packed albedo/roughness, mipmapped bump relief, optional BC4, metal props and wet response. Measured typed-array payload including calculated mip overhead is under 4.5 MiB for these maps. No network texture requests.
- 08 • Moving waves, Fresnel sky and solar reflection, horizon haze, harbour retaining wall and beacon. Low substitutes a flat moving surface. Reflection is sky-based and excludes nearby buildings. Shore height bounds tested.
- 09 • Four lighting presets, continuous cycle, rain, fog and automatic transitions. Tested time wrap, easing, rain response and night visibility.
- 10 • Original stylized operator, 16 bones, three clothing palettes, gait from movement, airborne and breathing blends, follow camera with collision fallback. Tests cover clothing restoration, skin weights, pose changes, camera obstruction and the cursor warp on lock.
- Local checks • 15 tests, production build, offline packaging and Chromium smoke tests on WebGPU desktop and WebGL 2 touch emulation. Hosted CI deferred. No physical hardware FPS claim. No external art or paid services.


Local software rasterizer observations (800 × 480, ms/frame over eight intervals, other test processes overlapped). Both renderers completed all four scenes without reported errors. These are slow, noisy virtual-machine measurements, not a hardware benchmark. Low did not consistently improve software throughput. Recheck on real devices in phase 29.

| Scene | WebGPU | WebGL 2 |
|---|---:|---:|
| High, sunset, clear | 558.3 | 897.9 |
| Medium, noon, rain | 445.8 | 822.9 |
| Low, night, fog | 472.9 | 362.5 |
| Low, sunset, clear | 745.8 | 718.7 |
