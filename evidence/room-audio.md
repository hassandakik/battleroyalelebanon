# Room timing, audio and moderation

26 December 2026 · Build 416ab087fb1383a2 · Node 24.24.0 · Chromium 143 with SwiftShader on Linux. HTTP traffic and profile tests used loopback only. No physical hardware tests, hosted CI or external publication.

From a clean checkout run npm ci, npm run check:local and npm run soak. Set CHROME to the Chromium binary and URL to the file URL of dist/Lebanon-Training.html. Repeat npm run battle, npm run battle -- --rooms, npm run play, npm run smoke and npm run visual with GPU=0 and GPU=1. Use npm run qualify for WebGL recovery. All 99 Node tests passed, with no skips. Independent builds produced identical HTML, 3,285,995 bytes raw and 1,157,283 bytes gzip. Two 72,000-step movement passes completed.

| File | SHA-256 |
|---|---|
| dist/Lebanon-Training.html | cb21a46fc272527f00b4cfd228351e57a8681e76113e4b36d5c426aac35d244d |
| server/accounts.js | 70e1dd09ab87fd5ef365f6cb40b9cd3d8245389865df22b01bc378d4b2fb9cc3 |
| server/hub.js | 466a18b20dc5b98f5bb57afa7ee24dae775ffba51674202aea79a06dbcae3cbe |
| server/local.js | 205b231c553791f2e0ec5ca11d18c6162755fcc06b86ac84e8eb1d94e0dc2cde |
| server/moderation.js | cbba955b43738165bf9016b3e1a442bc6a75ca1ce35a48d0a72ad1036f3a17fa |
| server/scheduling.js | b28c34695ce0c664b2eca3552e4010dd0787f30e9211381f289f008a03897c40 |

## Phase 21 and Phase 22

Bot rounds passed. 150 seeded matches ended in 11.5–54.5 simulation seconds with 1,136 kills. Round lifecycle passed on both software paths. Captures show the deployment cue on WebGPU, white and team rings, combat HUD, visible traces and the touch spectator view. WebGL observed gliding and captions in the DOM before its capture. Bot rounds ended with zero and three kills, carried into practice history and reset correctly.

The 100-player scene fixture in tests/practice.test.js kept exactly two articulated rigs at peak when two players were on screen. It rotated 98 different actors through the second spot and confirmed an offscreen shot appeared and expired. Each airborne or grounded visible actor still has the same rig. A full group of 100 markers and 25 grounded shadows used two instanced meshes. Active shot segments share one geometry. The overhead rifle uses one mesh instead of three. The close-up rifle retains attachments. These are geometry counts, not device FPS measurements.

## Phase 23 · open

The browser tags inputs with the server round ID. An old packet cannot consume the rematch sequence. Snapshots still repair dropped packets independently and now encode shot endpoints as integer millimetres. Run node tests/network.js and node tests/clock.js. The fault test observed 18 delayed arrivals, ten skipped inputs, nine discarded replies and 81 responses. It recovered at 101 and drained five prior ticks before applying the next command. The artificial 277 ms stall run completed 70 steps, maximum 330.78 ms and 4.17 ms residual drift.

For Linux run BRL_SERVER_CPU=0 BRL_CLIENT_CPUS=1-2 BRL_RENDER_CPUS=3-6 bash tests/mixed.sh after building. On this nine-logical-CPU runner additional browser tests ran on 7–8. The 100-session endurance run overlapped other validation processes. Affinity was read back from /proc, which does not guarantee resources at the host level. Measured timing is the interval between completed authoritative steps. Payload kB/s excludes requests and HTTP headers.

| Clients | Duration | Hz | p95 interval ms | p95 simulation ms | p95 late start ms | Max ms | kB/s each |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 | 30 s | 19.99 | 58.21 | 0.63 | 11.55 | 159 | 9 |
| 16 | 30 s | 20.01 | 60.64 | 0.41 | 15.22 | 213 | 14 |
| 32 | 30 s | 20.00 | 67.19 | 1.85 | 22.97 | 130 | 21 |
| 50 | 30 s rerun | 20.03 | 76.34 | 10.94 | 43.99 | 301 | 29 |
| 100 | 120 s | 19.99 | 65.82 | 1.40 | 29.22 | 326 | 54 |

The sweep stopped at 50 on the new whole-tick drift assertion before emitting its row. The 50-client row comes from a separate pinned --clients=50 run. The test now records failures and finishes the sweep without relaxing either limit. Endurance had 2,405 ticks, 76.23 ms drift and 77,829 replies with 8,648 skipped inputs. It failed both timing requirements. In an earlier development sweep on a8358505a6f17975, 32, 50 and 100 missed the interval limit as well. The limiting delay often occurs before simulation starts. Next capture OS scheduling and event-loop delay on an isolated server under equivalent load. Keep the 60 ms threshold. Internet latency and public capacity remain unqualified.

### Default scheduler comparison

A subsequent node tests/load.js run without affinity completed all five 30-second local sizes. Other browser checks ran concurrently but the seven-match suites were no longer competing for CPU. This is a different workload. Do not infer that pinning helps or harms performance from this comparison.

| Clients | Hz | p95 interval ms | p95 simulation ms | p95 late start ms | Maximum ms | kB/s each |
|---:|---:|---:|---:|---:|---:|---:|
| 8 | 20.01 | 56.44 | 1.04 | 7.95 | 123 | 9 |
| 16 | 20.01 | 59.26 | 3.06 | 21.25 | 230 | 14 |
| 32 | 19.99 | 59.31 | 5.60 | 19.04 | 208 | 23 |
| 50 | 20.03 | 55.42 | 2.41 | 11.41 | 148 | 34 |
| 100 | 20.02 | 57.31 | 7.74 | 14.84 | 249 | 61 |

With default scheduling, `node tests/load.js --endurance` passed for 100 local clients over 120 seconds. Across 2,402 ticks it measured 20 Hz, 58.67 ms p95 interval, 154 ms maximum, 0.01 ms drift, 3.79 ms p95 simulation, 13.53 ms p95 late start and 62 kB/s per client. The mixed workload failures remain open.

## Phases 02 and 04–07 · software checks only

Run `GPU=0 npm run lifecycle` and repeat with GPU=1. Both passed 20 suspend and resize cycles each, three emulated touches, single animation loop, partial export and unsupported startup checks. Saved field volume was 15%. Field audio stayed silent before entry, stopped at each pause and stayed off in device testing. WebGL recovery reached Reload in `npm run qualify`.

Reviewed both software renderers in High sunset clear, Medium noon rain, Low night fog and Low sunset clear order. WebGL 2 measured 731.2, 764.6, 891.6 and 477.1 ms/frame. WebGPU measured 622.9, 437.5, 279.2 and 660.4 ms/frame. Rooftop targets and the supply prompt remained visible across weather changes. The rifle and foreground crate were dark in night fog. Check their contrast on physical screens. These timings cannot qualify a GPU.

## Phase 24 and Phase 25

Seven two-context matches passed. Both multiround scripts ran as part of the mixed command. FFA, TDM and Royale duos produced consistent results. Solo, threes, fours and fives finished, including a shared defeat for the three-person squad. The duo scenario checked the 3.8-second disconnection and rematch. Privacy and audio checks passed for the loopback scope. Both paths delivered synthetic two-way RTP only after opting in and tested permission denial, track shutdown, reporting, host removal and pings. Repeated both runs with the Harassment category and verified its receipt by the host.

## Phase 26

Account tests passed. The full FFA test verified two ranked profiles, guest switch, restored login and practice separation. node tests/host.js preserved profile identity on restart and rejected reused proof, expired session, cross-origin and oversized input. Practice persistence passed under both battle paths and node tests/practice-browser.js, including two concurrent tabs, twenty distinct credits, abort fallback, two-step reset and reload.

## Phase 27 · open

The isolated audio test rendered the real Web Audio graph. Dominant and opposite channel RMS were 0.01230 and 0.00176, mirrored on the other side. Cover lowered the dominant channel from 0.00756 to 0.00320. Field RMS was 0.00132 in calm weather, 0.00771 in rain, 0.01326 with the car, 0.02028 during combat, and zero when muted. The fake speech backend selected only a local Lebanese voice, applied 40% volume, cancelled speech at zero and retained captions. These tests cannot verify pronunciation or listening quality.

Both play paths exercised rain, firing, reload, crouch, pause, driving, engine start/stop, braking, passenger seat and exit. A first-shot wait missed the transient 23-round display despite the logged change. An observer now checks that same display as it changes. A WebGPU run constrained to two logical CPUs during the mixed test timed out at district startup. The normal CPU rerun passed without increasing the timeout. Review boot latency on actual devices. Check the installed ar-LB voice or captions, headphone placement, speaker balance, clipping and environmental transitions by listening before closing this phase.

## Phase 28 · open

Run node --test tests/accounts.test.js tests/rooms.test.js and node tests/host.js. Tests cover old-schema migration, limited report categories, no printed room code, case decisions in a temporary home, cross-connection enforcement, dismissal, restoration, expiry, suspension across restart, removed-profile re-entry, late commands and invalid flag types. An invalid second award forced transaction rollback. Neither account received partial XP and the room surfaced the failure. No real profile was sanctioned. Only a local machine operator can decide cases. Guest or new identities remain a limitation. Independent security and abuse-policy review is required before public use.
