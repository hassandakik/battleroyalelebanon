# Delivery register

A check requires working implementation and reproducible verification. Keep future milestones open until tested. Record physical-device and network results separately from simulation. No hosted CI before the final gate.

## Foundation

- [x] 01 Repository, pinned dependencies, isolated modules, local scripts and contribution rules.
- [x] 02 Three.js WebGPU scene, WebGL 2 fallback, perspective camera, resize and device-loss handling.
- [x] 03 Rapier fixed-step capsule, gravity, grounded jump, solid roof, barriers, sprint and reset.
- [x] 04 Touch and hardware detection, three quality budgets, adaptive resolution, overrides and FPS readout.
- [x] 05 Loading, solo menu, desktop and touch HUD, persistent preferences, pause, resume, restart and exit.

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

Foundation uses local Node tests and a Chromium software renderer. Device emulation does not establish real hardware FPS or Safari compatibility. Keep physical benchmarks open for phase 29. Phase 6 should introduce shadow casting and receiving on the rooftop, ambient occlusion with an off switch, and comparative frame measurements.

Verified on 2026-12-26: five Node tests passed, Vite production build passed, and both standalone Chromium smoke runs passed (WebGPU desktop and WebGL 2 touch emulation). Exercised loading, graphics choice across reload, training, pause, restart and exit.
