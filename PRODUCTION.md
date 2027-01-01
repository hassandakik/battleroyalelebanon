# Production acceptance

Only a verified phase may be checked in ROADMAP.md. The original ten checks represented prototypes. Keep phases 1–10 first. Do useful independent work if a remaining test requires a device that is unavailable. Hosted CI stays deferred to the final gate. Use free resources only.

## Local verification

Use Node 24, npm ci, then npm run check:local. This executes unit tests, creates the site and standalone build, validates lockfile integrity metadata, embedded notices and asset references, checks the source fingerprint and enforces bundle limits. Run npm run soak. With CHROME set to the local Chromium executable, run npm run qualify. Set URL to the built HTML file URL or a loopback static server. Run npm run smoke and npm run visual with GPU=0 and GPU=1. Inspect rendered results and errors. The latter test is a short diagnostic and is unsuitable as a performance qualification.

Use npm run readiness to cross-check the register. The command npm run readiness -- --release must fail until all 30 are verified. These consistency checks cannot certify a device test or visual review. Attach a reproducible report with phase, build, checks, outcomes and limitations to each verified entry. Reopen on relevant regressions. Do not copy forward old evidence for changed behavior.

## Working acceptance criteria

These are engineering targets. Keep device names, operating system and browser versions with each report. Review supported hardware scope with the owner before release.

| Phase | Acceptance before checking the phase |
|---|---|
| 01 | Pinned dependencies with integrity metadata, documented module ownership and repeatable local builds. Two independent installs/builds yield identical offline bytes. Embedded notices, no external assets, HTML below 4 MiB and gzip below 2.75 MiB. |
| 02 | WebGPU and WebGL 2 visible scenes, unsupported startup and device loss recovery. Repeat resize, tab suspension and restore 20 times without a black scene or duplicate render loop on real desktop and mobile. |
| 03 | Deterministic replay, jump buffering, ledge timing, slope and stair contact, corner and ceiling collision, reset and fall recovery. Replay the route at 30, 60 and 120 Hz. No escapes, tunneling or persistent penetration. |
| 04 | Achieve frame budgets below on real hardware. Confirm automatic recovery, manual presets, no recurring resize or shader stalls and bounded memory over a 20-minute session. |
| 05 | Verify keyboard, focus order, touch, simultaneous move/look/jump, pointer denial and lock, persistence and reset, safe areas, pause/resume, portrait and landscape on the device matrix. No hidden or unreachable controls. |
| 06 | Compare shadow and AO on/off under all time presets. Inspect contact, leaks, grazing-angle acne, night visibility, temporal stability and frame budget. |
| 07 | Record measured GPU allocations on target hardware and visually compare compressed and fallback maps. Verify tiling, detail at distance, wet response, licensing and texture budget. |
| 08 | Review shoreline from each accessible edge, reflection alignment, horizon, animation and low preset. No gaps, floating geometry or unstable highlights. |
| 09 | Observe complete transitions on each renderer, including pause and restore, with no jumps in lighting or weather, rain through cover, loss of visibility or accumulating resources. |
| 10 | Review a finished human character, clothing and animation in close-up and in motion. Check sprint, strafe, reverse, takeoff, landing, slope contact, camera occlusion and all outfits. Replace remaining placeholder geometry and check clipping and skating. |

For phases 11–30, keep all original roadmap scope. Before implementing each phase, document measurable checks, affected devices or server conditions, and functional, visual, performance or security expectations as applicable. Require evidence before counting it. Final release also needs free CI, permission to publish and verified rollback.

## Device protocol

Test Safari on iPhone, Chrome on a lower-end Android and desktop Chromium on a GPU-backed machine. Include WebGL fallback. Use Device test to run the timed clear, rain and fog passes. Save the combined report. Run Endurance separately and monitor thermal and memory behavior externally. Label results with device, OS, browser, build, preset and viewport. The ordinary pause report summarizes up to 18,000 intervals from the current uninterrupted segment and the final effective graphics settings. It excludes paused time. The device test summarizes up to 36,000 intervals per timed stage or 360,000 in Endurance. Check the measured duration and discard truncated or interrupted runs. Measure sustained memory separately with developer tools.

Target at least 30 FPS with p95 at most 40 ms on lower-end mobile and 60 FPS class (at least 58 FPS, p95 at most 20 ms) on capable hardware. Investigate any repeated frames over 100 ms. Inspect images beside timing data. Software rendering does not satisfy these thresholds.

## District gates before phase 16

- 11. Use documented redistributable elevation sources, reversible geographic transforms, equal shared tile edges and terrain collision. Compare against the 3,088 m summit (within 35 m at sample resolution) and sea level. Check every district for voids, finite geometry and a safe spawn.
- 12. Import actual OSM lines and road classes with attribution and an accessible ODbL database. Check node alignment within 0.1 m of projected coordinates, shared junctions, separate grades and connected paths. Preserve disconnected edge fragments without inventing roads. Include motorways.
- 13. Generate regional variants, balconies, roof access, railings and roof props. Keep occupied lots clear of roads. Require a reachable roof in every district.
- 14. Replay entry, shop, apartment and return via stairs, including closed and opened doors, interaction range, reset, camera collision, overhead and wall clearance. Check both keyboard and touch controls.
- 15. Cover each named location from ROADMAP.md with a selectable district. Compare at least two Beirut landmark positions with OSM. Render Arabic signs, street furniture and vegetation. Inspect both renderer paths and return to training. Document procedural simplifications. Seamless connections belong to 16. Defer physical tests and hosted CI to the final phases.

## Phases 16–20 · offline gates

- 16. Keep district-local metre coordinates with a fixed origin per entry, unique cells and a common frame for a continuous Downtown–Hamra route. Use actual elevation and roads for the connector. Bound live terrain to 24 cells, change detail with distance, release inactive geometry and colliders and retain player and door state. Traverse seams with vehicles and on foot. Check edge elevations, reverse trips and resource counts after repeated travel. Target the 3.5 MiB raw and 1.5 MiB gzip limits. Keep other distant locations in the selector.
- 17. Test stance clearance, crouch speed, blocked standing, successful and rejected vaults, first/third view, wall occlusion, fall and pause/reset. Retain the deterministic motion tests.
- 18. Test line of sight and nearest hits with obstruction, recoil recovery, magazine capacity, fire intervals, reload timing, attachments, pause and restart. Use original training targets until the bot phase.
- 19. Account for pickups, transfers, drops, ammunition, healing, armor absorption, elimination, reset and capacity. Check invalid and repeated actions and browser controls.
- 20. Exercise car, motorcycle and truck entry, seat limits, driver controls, braking, reverse, impacts, blocked exits, damage and safe recovery. Check keyboard and touch controls in the built game. Physical testing remains deferred.

## Phases 21–25

- 21. Playable rooftop arena with three skill levels, pathfinding around all solid cover, blocked sight, teammate support and no friendly damage. Complete at least 100 deterministic offline rounds across solo and squads of 2–5. Inspect movement and combat on both renderer paths.
- 22. Verify free fall, steerable parachute, safe landing, zone contraction and damage, last-team result, player elimination and clean rematch. Check pause and touch input in the bundled browser game. Keep the existing bundle limits.
- 23. Server owns movement, hits, scores and clock. Reject stale and invalid input. Exercise actual clients at 8, 16, 32, 50 and 100, with latency, loss, reconnect and isolation. Require a sustained 20 Hz server tick with p95 interval under 60 ms and measured bandwidth. Distinguish local load from internet qualification.
- 24. Check private and public joining, party integrity, friend consent, capacity, leadership changes and full rounds of solo, 2–5 squads, team deathmatch and free for all with multiple browser clients.
- 25. Voice, text and pings off initially. Test mutual opt-in, permission refusal, track shutdown, message limits, mute, block, report review and enforcement across reconnects. Check audio delivery between consenting endpoints and isolation before sign-off. Keep hardware and hosted CI last.

## Progression and arena budgets

- 26. Require authenticated, permission-tested profiles, statistics, progression and ranking with server-owned match credits, replay resistance and restart persistence. Keep local practice history separate from competitive scores. Check rematches, losses, ties, invalid data, storage failure, reset and reload. A local practice record on its own leaves this phase open.
- Arena rendering. Limit the overhead skin to 4,000 triangles and the canopy to two draw objects with suspension lines. Keep the full training rig and outfits. Inspect descent, aiming and damage cues on WebGL 2 and WebGPU. Keep the original phase 23 timing limit during mixed-load testing.

## Match audio

- 27. Require original or licensed effects and Lebanese voice lines, direction and distance checks, access to separate volume and mute, no capture permission for game sound, no sounds while paused or after leaving and actual listening review. Verify shots, movement, surface changes, environment and combat cues across supported modes. A browser signal test alone leaves the phase open.

## Remaining local gates

- 28. Bound request size, session creation, commands and signaling. Enforce room and profile ownership, replay protection, opt-out and durable account blocks and reports. Check invalid and expired credentials, cross-profile isolation, duplicate sessions, chat limits, stale inputs and server failures. Require independent review before public use.
- 29. Use the device protocol and unchanged thresholds above. Validate paired weather and 20-minute exports for the same build and rig, resource coverage, stalls and timing consistency. Keep software checks separate. Require real visual, memory and thermal observations for each device and server load evidence.
- 30. Check an offline release candidate against its fingerprint, package size and notices. Verify content hashes, backup integrity, restore and rollback against a different build, reject damaged archives and preserve the previous installation on failure. Require all prior gates, final free CI, owner approval for publication, live monitoring and a verified recovery drill before release.

## Independent front-screen gate

The new web root must load without the game engine, physics, national map, or an external runtime asset. Its first HTML response must be below 12 KiB gzip; the original standalone limits remain unchanged. With the true room server unavailable, mobile and desktop menus must remain navigable and offline practice accessible. No synthetic or idle-session player counts. A healthy local room host must show its aggregate active members/queue and keep room actions explicit after map loading. Verify profiles, mission/pass state, private invitations and mode/area settings across front-to-game navigation in actual desktop and mobile browser contexts. Verify mutual signed friendships after DB restart, guest separation, removal/block, and no public account/search exposure. The browser checks supplement, not replace, the physical matrix, independent security review and Internet timing.

## District aircraft acceptance

Keep the existing Phase 21–23 and standalone budgets. For each of 27 district, 12 South and 27 national starts, check a deterministic bounded 12-second flight, safe exit cells, consistent squad/bot departure, manual jump and independent chute control, forced departure under silence, no loot/fire while aboard, and a complete round and rematch. Verify the camera, route radar, touch/keyboard jump, pause and resume, multiple clients, private invites, reconnect after forced exit, both renderers and visual resource disposal. Re-run the unchanged authority load/latency gates with flight-capable clients. Record actual physical-device and visual evidence, not just the shared simulation tests.


## Deployment planner and control refinement

Retain all Phase 04–05, 21–24, 26 and 29 gates. The planner web module must remain under 4 KiB gzip, the lobby below 12 KiB gzip, and both standalone game pages under 4 MiB raw / 2.75 MiB gzip. The owner raised the gzip limit from the original 1.2 MiB to 1.5 MiB on 2026-12-31 for the combat expansion, and both limits from 3.5 MiB raw / 1.5 MiB gzip on 2027-01-01 for the realistic characters embedded in each page. The map must accurately represent 512 m district and 2,048 m connected-map views, public circles, disclosed squad markers, the flight route, and private waypoints. No hidden-opponent data, authority action or automatic jump is allowed. Verify click/touch and keyboard navigation, pause without stuck input, clearing on restart/exit, reconnect, and the online deadline while the map is open. Offline single-file builds may not require the web add-on; the separate hosted module must be served without broadening static file access. Check both control systems for small radial input, outer sprint transitions, two-pointer cancellation, normal device pause, browser reload, and the existing full layout matrix. Physical controller feel, visual approval, safe areas and timing require the named hardware evidence.

## Trusted-device, mutual presence and Relay acceptance

- Device links must use single-use, expiring server-issued codes and fresh browser-key possession proof; no private-key or account-merge path. Verify restart persistence, explicit revocation/room eviction, revoked-key re-link, both active and lifetime caps, isolation from other profiles, and the unrecoverable all-keys-lost case. Review threat model and credential handling independently before any public use.
- Mutual-friend lobby presence defaults off. Confirm visibility only with mutual consent and no blocked or suspended profiles, explicit private-room invitations from the current signed host, expiry, recipient-specific acceptance, no premature invite-code disclosure, and admission re-check at actual join. Review lifecycle, session expiry, UI accessibility and privacy on the physical-device matrix.
- Relay: verify exclusive 80-tick captures, five points, immediate next station, contested/empty reset, no kill points, 30-point and two-minute endings, seeded bots, offline and online mode selection, rematch, safe unranked live joining and no cross-mode queue or score mixing. Review HUD readability and actual physical performance with existing limits.
- Aircraft descent: inspect harness animation and non-grounded HUD suppression, then verify the landing transition restores actual field controls, collision and combat without changing authority. The software screenshot does not replace physical review.
