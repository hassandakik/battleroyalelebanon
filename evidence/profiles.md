# Rooftop progression, rendering and local qualification

26 December 2026 · 2952657af6e1c8f0 · Node 24.24.0 · Chromium 143.0.7499.0 · Linux SwiftShader. All servers used loopback. All browser graphics and media tests used software. No external provider, hosted CI or deployment was used.

After npm ci use npm run check:local, npm run soak, then set CHROME to a Chromium executable and URL to the file URL of dist/Lebanon-Training.html. Use GPU=0 then GPU=1 for npm run smoke, npm run battle, npm run battle -- --rooms and npm run visual. Run npm run qualify for WebGL recovery. The main HTML fingerprint covers src and packaging, with server hashes recorded separately.

| File | SHA-256 |
|---|---|
| dist/Lebanon-Training.html | 6d2b03c811060b9d16836581ad142e8e49d48b6b05e86b57a33549e972e17f6a |
| server/accounts.js | 538baf25a705979551597b7fc84dec8845dc0cc1020a63a6ef9671ef72a6708e |
| server/hub.js | 97e07101afb3dfa8e5a6c77cd3c63827db24d7d94a6c84685b6be0fe33799d94 |
| server/local.js | 3187c5c770d2677d0fd835c24d61e3ccb8b2f58af0e627e7d34114e25d60e0fa |

The last CLI-only changes moved the default database under the user's home and waited for the listening event. The isolated host restart checks used these changes. Room, load and browser tests call the exported server on ephemeral ports, with the same request and simulation code.

## Phase 21 and Phase 22

Bot rounds passed. All 150 seeded matches finished in 11.5–54.5 simulation seconds, with 1,136 kills in total. tests/round.test.js covers all three difficulty levels, solo through five, every cover corner, friendly fire, occlusion, controls, ring damage and rematches. The new segment intersection clips tracers and the guide to the first tall wall. Tests hit either face, a boundary, parallel movement and low cover.

Round lifecycle passed. Both browsers observed descent and Arabic captions, paused, resumed, fired, reached defeat, restarted with ten alive, abandoned a round and returned to training. Inspected desktop WebGPU and emulated touch WebGL captures of the roof, team markers, spectator HUD, weapon tracer, ammo, controls, practice XP and reset. The WebGPU descent image shows the canopy and a readable caption. On WebGL the screenshot arrived after landing, although both gliding and the caption were observed by the DOM test. A separate WebGL capture during development showed the canopy at 5 m. The lighter articulated rig uses 3,468 triangles against the 4,000 budget, with the training rig still at 16,308. Each canopy uses one striped mesh and one line object with 12 cords. The renderer culls grounded actors outside the camera and preserves traces from off-screen shooters.

## Phase 23 · open

Run node tests/network.js and node tests/clock.js. 18 stale arrivals, 10 skipped inputs and 9 discarded responses yielded 81 consumed responses and recovery at sequence 101. A delayed command arrived after six due ticks without changing earlier positions, ammo or yaw. The clock completed 70 steps with an injected 277 ms block, max interval 334.62 ms and residual drift 27.19 ms. Tests enforce clean load-host exit following a double-close failure caught during development.

Run node tests/load.js alongside node tests/multiround.js and node tests/multiround.js --squads. This run also overlapped other local software browser checks and a rollback drill. CPU contention varies. The HTTP client workload, 20 Hz target and strict p95 below 60 ms are unchanged. Simulation and scheduling delay are measured separately. Bandwidth excludes HTTP framing and request bytes.

| Clients | Ticks | Hz | p95 interval ms | p95 simulation ms | p95 late start ms | Max ms | Replies | Skips | kB/s each |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 | 600 | 19.97 | 60.49 | 0.57 | 15.32 | 152 | 2102 | 234 | 10 |
| 16 | 602 | 20.01 | 66.06 | 1.04 | 18.85 | 107 | 4201 | 467 | 18 |
| 32 | 603 | 20.03 | 57.30 | 0.44 | 9.54 | 127 | 7948 | 885 | 31 |
| 50 | 602 | 20.01 | 64.31 | 1.50 | 17.55 | 148 | 11635 | 1289 | 42 |
| 100 | 602 | 20.00 | 56.80 | 2.09 | 8.37 | 115 | 23426 | 2604 | 81 |

Three sizes failed. The 120-second node tests/load.js --endurance run overlapped browser work and also failed at 100 clients. It measured 2,403 ticks at 20 Hz, 60.48 ms p95, 237 ms maximum, 2.87 ms p95 simulation, 13.73 ms p95 scheduling delay, 87,315 replies, 9,700 skips and 77 kB/s each. For comparison, node tests/load.js --clients=100 in isolation completed 604 ticks at 20.06 Hz with 50.96 ms p95 and 94 ms maximum over the shorter trial. The isolated test measured 91 kB/s each, 26,670 responses and 2,962 skips. The server now drains overdue steps before new controls, staggers background roster refresh and avoids repeated line-of-sight searches. The remaining lateness is concentrated before the step begins. Repeat with controlled CPU contention and process scheduling measurements. A faster isolated result cannot close this gate.

## Phase 24 and Phase 25

Seven two-context matches passed. Run both multiround commands above. FFA had a 1-kill winner, TDM a 12-kill winner and duos a 2-kill winner. The separate squad run exercised solo, threes, fours and fives. Checked a 3.8-second interruption, rejoin, party queue, same-team results, private invites and restart.

Privacy and audio checks passed within the local scope. Both room smoke runs confirmed default-off channels, two-way synthetic audio packets, opt-out, peer shutdown, permission denial, text, friendship, reporting, ping and host removal. A WebGL report timeout during development prompted preserving controls when only voice status changes. Both final runs passed. No claim about physical microphones, NAT traversal or internet moderation.

## Phase 26 · local device profiles

Account tests passed for the loopback game. Run node --test tests/accounts.test.js tests/practice.test.js and node tests/host.js with 8080 available. The login proof uses a session-bound, one-use challenge with 400 ticks of validity, a non-exportable browser signing key and a server-held public key. Tests reject an expired nonce, replay, wrong key, another session, concurrent play by one profile, forged stats and profile access after logout. The CLI test uses a temporary home and two actual processes, verifies a fresh sign-in, checks a stale session, and exercises origin and byte limits. SQLite reopen tests retain stats and account blocks. A completed draw awarded 20 XP once even after duplicate settlement. A separate server fixture verified XP ordering at 200 and 40 and excluded an abandoned seat.

The real FFA round in tests/multiround.js showed Cedar 1 with one win, one kill and 70 XP and Cedar 2 with 20 XP in the standings. Reviewed the account panel. Switching to guest removed profile details, signing back in after reload restored the stats and neither match touched practice XP. The server calculates points for profiles on opposing teams, stores one credit per match and profile, and returns at most ten ranked rows. Profile recovery depends on the same browser origin and local key. This scope excludes public accounts, cross-device sync and independent anti-abuse review.

Practice persistence passed. Run node tests/practice-browser.js and both battle tests. Two tabs submitted 20 unique results twice each and earned 1,700 XP with five recent rows. Cross-tab reset succeeded. An aborted write preserved the session award without changing persistent state. Browser rounds saved 20 and 50 XP, ignored an abandoned rematch, verified reload and exercised both reset steps. Mode isolation, loss, draw, win, invalid data and denied storage have Node tests.

## Phase 27 · implemented, open

Match sounds start muted and use synthesized samples. The browser test enabled effects, detected playback without microphone use, checked pause, resume and mute, and saw a Lebanese Arabic canopy caption. The isolated Web Audio render in node tests/practice-browser.js measured channel RMS 0.01230 and 0.00176 for a shot on the left, mirrored for the right. At eight metres a wall reduced the dominant channel from 0.00756 to 0.00320. Pausing yielded zero on both. The rain value selects wet footsteps. Automated tests cover dry and wet sample bounds. A local ar-LB voice is optional. The remote-only fixture fell back to captions. Actual Lebanese voice playback, listening review and coverage beyond the rooftop remain open.

## Phase 28 · implemented, open

The host caps requests at 16,000 bytes, 384 connections, 256 sessions, 128 joins to the session service per second, 40 commands and 12 voice signals per session per one-second window. Room tests check input ownership and chat permissions. Signed-in blocks and references to reports persist in SQLite outside the game directory. The browser never receives public keys of peers. Public moderation operations, review of retention and evasion through new identities, and an independent security review remain open.

## Phase 29 · implemented tooling, open

Run node --test tests/review.test.js for synthetic positive and negative cases. The review tool screens paired device exports and always leaves hardware review pending. With both renderer paths, inspected clear sunset high and low, rainy noon and first-person night fog. Both showed the target rings, operator when in third person and HUD. The rifle silhouette is dark against fog, requiring phone review. Eight-interval software means in that order were 1572.9, 431.2, 1243.7, 372.9 ms on WebGL and 893.7, 785.4, 797.9, 408.3 ms on WebGPU under concurrent workloads. npm run qualify confirmed the WebGL loss recovery screen and export, including nine intervals over 100 ms in a short ten-frame sample. No physical benchmark, sustained GPU memory, thermal or native touch result is claimed.

## Phase 30 · local drill only

For the previous file, build a6c5c0c1 with npm ci and npm run preview:offline in a separate checkout. With the current build present run node tests/rollback.js /absolute/path/to/previous/dist/Lebanon-Training.html. Chromium opened edb853b3bf44be8c, then 2952657af6e1c8f0, then edb853b3bf44be8c again. A deliberately truncated archive was rejected without replacing the installed copy. A temporary SQLite fixture was backed up and restored with its XP intact. Damaged data and overwriting an existing DB were rejected. This checks local packaging, accidental corruption and recovery. Trust in the recorded hash, production updates, monitoring, free CI, live rollback and publication approval remain external release gates.
