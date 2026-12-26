# Delivery register

A check requires working implementation and reproducible verification. Keep future milestones open until tested. Record physical-device and network results separately from simulation. No hosted CI before the final gate.

## Current status

Production requirements and device protocol are in PRODUCTION.md. Phases 01 and 03 passed scoped repository and movement checks. Phase 02 and phases 04–10 remain open. Earlier captures below describe the prototype. Their timings do not establish production performance.

Current build fcfd0e16eec46d75 includes bounded course movement, animated feet, world-relative rain, cloud and moon lighting, shoreline foam, adaptive detail and frame-time export. The movement soak completed two identical 72,000-tick passes. A previous run exposed the rooftop escape and led to the new railing and course boundary.

Next work prioritizes renderer lifecycle recovery, multi-touch handling, target hardware validation and replacing the stylized operator with a finished character. Record new evidence before advancing.

On this build npm run qualify verified malformed preferences, narrow and wide viewport layout, defaults, pointer lock rejection, local report export and a forced WebGL context loss recovery screen. A short software-rendered capture measured 4.58 FPS over seven intervals. It establishes neither a steady-state rate nor device readiness. The earlier four-scene sweep on build cd46deab73b5eba2 preceded the rail and physics changes. Repeat visual comparisons for release.

## Foundation

- [x] 01 Repository, pinned dependencies, isolated modules, local scripts and contribution rules.
- [ ] 02 Three.js WebGPU scene, WebGL 2 fallback, perspective camera, resize and device-loss handling.
- [x] 03 Rapier fixed-step capsule, gravity, grounded jump, solid roof, barriers, sprint and reset.
- [ ] 04 Touch and hardware detection, three quality budgets, adaptive resolution, overrides and FPS readout.
- [ ] 05 Loading, solo menu, desktop and touch HUD, persistent preferences, pause, resume, restart and exit.

## Visuals

- [ ] 06 Lighting, shadow maps and ambient occlusion. Compare quality tiers on the course with timings and screenshots.
- [ ] 07 Licensed PBR materials, texture compression, mip levels and measured memory limits.
- [ ] 08 Animated sea, reflections and atmospheric sky. Verify shorelines and low graphics fallback.
- [ ] 09 Day cycle and weather including fog and rain. Verify transitions and visibility.
- [ ] 10 Original or licensed characters, clothing, skeletal animation and responsive blends.

## Lebanese world

- [ ] 11 Licensed elevation, geographic coordinates and terrain tiles. Validate known heights.
- [ ] 12 OSM roads, intersections and highways. Check attribution, alignment and connectivity.
- [ ] 13 Procedural regional architecture with balconies and accessible rooftops.
- [ ] 14 Enterable apartments and shops with tested stairs, doors and collision.
- [ ] 15 Beirut landmarks, Arabic signs, street props and vegetation. Extend regional coverage.
- [ ] 16 Stream terrain, props and LODs. Drive across tile boundaries with stable memory and no gaps.

Start in Beirut including Downtown, Hamra, Achrafieh and Karantina. Cover Dora, Bourj Hammoud, Jounieh, Byblos, Tripoli, Sidon, Tyre, Zahle, Baalbek, Bekaa, mountain regions and Beirut airport. Verify coverage against source data.

## Gameplay

- [ ] 17 First and third person, crouch, vault and full locomotion with camera collision.
- [ ] 18 Ranged gameplay, recoil, reloads and attachments with hit and timing tests.
- [ ] 19 Loot, inventory, healing, armor and health. Test item conservation and elimination.
- [ ] 20 Cars, motorcycles and trucks. Test driving, seats, impacts and recovery.
- [ ] 21 Navigating bots, configurable difficulty and squads. Verify complete offline matches.
- [ ] 22 Drop, parachute, shrinking zones, eliminations and victory. Test complete rounds and rematches.

## Online play

- [ ] 23 Authoritative multiplayer and synchronization. Test loss, latency, reconnect and scale from 8–16 to 32, 50 and 100 as measured targets.
- [ ] 24 Parties, friends, invite codes, private rooms and matchmaking. Test solo through five-person squads, team deathmatch and free for all.
- [ ] 25 Opt-in voice, text, pings, mute, block, reports and moderation. Verify privacy defaults.
- [ ] 26 Accounts, profiles, progression, statistics and ranking. Test permissions and persistence.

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
