# Delivery register

A check requires working implementation and reproducible verification. Keep future milestones open until tested. Record physical-device and network results separately from simulation. No hosted CI before the final gate.

## Current status

20 of 30 phases have documented verification in their stated scope. Build da37c288793d9e31 passed 101 tests, 144,000 movement steps, an identical clean build, both software browser paths and offline battles. Standalone size is 3,286,141 bytes raw and 1,157,295 gzip. See [prior room results and reproduction commands](evidence/room-audio.md). The previous [profiles and recovery](evidence/profiles.md), [match](evidence/matches.md), [training](evidence/training.md), [operator](evidence/operator.md), [district](evidence/districts.md) and [gameplay](evidence/gameplay.md) reports apply to their recorded builds.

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

- [ ] 23 Authoritative multiplayer and synchronization. Test loss, latency, reconnect and scale from 8–16 to 32, 50 and 100 as measured targets.
- [x] 24 Parties, friends, invite codes, private rooms and matchmaking. Test solo through five-person squads, team deathmatch and free for all.
- [x] 25 Opt-in voice, text, pings, mute, block, reports and moderation. Verify privacy defaults.
- [x] 26 Accounts, profiles, progression, statistics and ranking. Test permissions and persistence.

## Release

- [ ] 27 Licensed spatial audio, footsteps, environmental effects and Lebanese voice lines. Verify directional cues.
- [ ] 28 Defensive server validation, account protection, abuse controls and security review.
- [ ] 29 Physical phone and computer matrix, frame-time and multiplayer load reports, regression fixes. Target 30 FPS low-end and 60 FPS capable hardware.
- [ ] 30 Final free CI, deployment, updates, monitoring, backups, restore and rollback drill, authorized public launch. Confirm zero-cost limits before provisioning.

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
