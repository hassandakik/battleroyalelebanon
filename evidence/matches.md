# Rooftop match verification

26 December 2026 · browser build edb853b3bf44be8c · Node 24.24.0 · Chromium 143.0.7499.0 · SwiftShader

Use npm ci, npm run check:local and npm run soak. Set CHROME to the Chromium binary and URL to the absolute file URL of dist/Lebanon-Training.html. Repeat npm run smoke, npm run battle and npm run battle -- --rooms with GPU=0 and GPU=1. For the two-context round tests run npm run matches and npm run matches -- --squads. The room tests bind temporary loopback ports and use no external services. The browser fingerprint covers src and the packaging inputs. To identify the corresponding server, compare sha256sum server/hub.js server/local.js.

- server/hub.js 45f3df264dc9d3a22c975e19b5ffa60c336d72dc91863e9612f7d1f706f9f624
- server/local.js a43ee6d3d6718be2641350ffa53ee3400610a82ac61fa07ef3c58b2c11e04ac9

All 78 tests passed with no skipped tests. The clean install passed 77 checks, then node --test --test-concurrency=1 tests/*.test.js passed all 78 after adding the interruption and moderation case. The packaged fingerprint stayed unchanged. Two independent builds produced identical standalone files at 3,266,596 bytes and 1,150,095 gzip. Both 72,000-step movement runs passed. Both startup checks and WebGL loss recovery passed after fixing a startup regression from mixing indexed road geometry and unindexed tree geometry. The geometry test now instantiates the merged street mesh. The short concurrent WebGL software sample reported p95 of 766.6 ms over ten frames. It cannot qualify a device. Hosted CI, real-device measurements and publishing remain deferred.

## Phase 21

Bot rounds passed. tests/round.test.js ran 150 seeded Royale matches with three skills, solo and squads of two through five. All finished with a sole surviving team in 11.5–54.5 simulation seconds and 1,136 combat kills in aggregate. The visibility graph uses the same cover layout as the training roof. An initial route check found a zero-length waypoint. A second test using bot decisions found six corner stalls. The controller now stops at intermediate corners and recalculates. All 24 cover and skill combinations reacquired sight. Tests also cover occluded fire and friendly fire. Bots follow the first living squad member when separated. The arena has a single walkable floor. District stairs and vehicle AI are outside this offline rooftop mode.

## Phase 22

Round lifecycle passed. Tests cover steering, early and automatic canopy opening, safe landing, a moving radius, zone damage, elimination, spectator state, winner and clean reset. Both browser paths launched a veteran duo round, observed gliding, paused and resumed, fired, reached a result, rematched with ten alive and zero kills, and returned to training. The WebGL touch viewport finished with three kills and WebGPU desktop with two. These runs use J for sustained fire. The touch run taps Chute. Inspected the aerial view, the narrowed ring, streets, teammate and enemy markers, tracer and ammo display. These overhead rounds use the original rooftop, with separate controls and equipment from exploration.

## Phase 23

Node tests cover server ownership of position, health, fire and scores. Inputs carry sequence numbers and expire after five ticks without refresh. A disconnected player stays in the round for 600 ticks, then becomes a bot. Reloading the page starts a different guest. Full snapshots are quantized to millimetres and reused across recipients. The browser interpolates motion between updates.

Run node tests/network.js after building. The local application-level fault test sent 100 scheduled inputs with 40 ms delays each way and 280 ms outbound delay for selected stale commands. It skipped ten requests, discarded nine responses, observed 18 stale arrivals and consumed 81 responses. Stale movement stopped and a new request acknowledged sequence 101 with matching position and health. This checks application behavior over HTTP. It does not emulate actual radio or packet-layer conditions.

### Measured local load

Run npm run load:rooms. Each size uses a separate loopback Node server process. The sim runs at 20 Hz. HTTP clients stagger movement, aiming and firing with 80–119 ms waits, skip every tenth input and interrupt one stream for 1.2 seconds. Timings are server step completion intervals. The throughput column measures average JSON response payload per client and excludes request and transport overhead. Some trials overlapped browser software rendering. The acceptance script rejects p95 at or above 60 ms. The mixed-load sweep failed its p95 gate with 16 and 50 clients. Run npm run load:rooms -- --endurance to repeat the longer 100-session trial. That run completed 2,409 ticks including the final request tail. Peak intervals still exceeded 100 ms.

| HTTP sessions | Duration | Updates/s | p95 ms | Maximum ms | Responses | Skipped inputs | kB/s each |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 | 30 s | 20 | 57.19 | 113 | 2278 | 253 | 12 |
| 16 | 30 s | 20.01 | 61.84 | 233 | 4189 | 464 | 19 |
| 32 | 30 s | 20 | 55.06 | 145 | 8397 | 932 | 35 |
| 50 | 30 s | 19.99 | 62 | 130 | 12055 | 1339 | 48 |
| 100 | 30 s | 20.02 | 52.5 | 327 | 25571 | 2838 | 95 |
| 100 | 120 s | 20 | 58.25 | 143 | 98828 | 10989 | 89 |

Separate reruns without concurrent browser rendering passed. Use npm run load:rooms -- --clients=16 and repeat with --clients=50. The 16-session run gave 20.01 Hz, p95 52.59 ms, maximum 143 ms. The 50-session run gave 20.03 Hz, p95 52.60 ms, maximum 142 ms. These do not erase the mixed-load failures. Phase 23 remains open. Reproduce by running the full load sweep while running both multi-context suites. Profile server event-loop delay and host scheduling under competing work before repeating the unchanged gate.

Before the deadline correction, a two-minute run with 100 sessions averaged 19.84 Hz and p95 of 58.73 ms. A 277 ms stall exposed clock drift. The initial scheduler discarded missed time on each overrun. The corrected server preserves elapsed time through short stalls and bounds the recovery backlog after suspension. Run node tests/clock.js to inject a 277 ms pause. The replay completed 70 steps in 3.5 seconds with maximum interval 328.97 ms and absolute residual drift under 0.1 ms at the final step. A stall still interrupts frame delivery while the process is stopped.

Earlier 100-session trials in the same process missed the timing target at 61.96 and 68.40 ms. The final implementation uses deadline-based scheduling, compact snapshots and a per-tick cache. Isolating the server process also removes contention with the load generator on one event loop. The load harness drives real HTTP requests with simulated players. These measurements cannot certify one hundred rendered browsers, internet latency or hosting costs.

## Phase 24

Room rules passed. tests/rooms.test.js exercises invitations, room isolation, full capacity, session-only mutual friendships, party queueing, host promotion, team assignment across sizes one to five, all three modes and host rematches. The browser menu offers ten slots. The separate scale harness uses larger server limits. Friends are session relationships. Signing in and cross-session friend lists depend on account work.

Seven two-context matches passed on the built page over loopback. Each used two independent Chromium contexts with WebGL 2. For three through five players per squad, the host opened the invited party to the public queue and started with bots filling the remaining slots. The duo case interrupted the second browser for 3.8 seconds, checked reconnection on the running page and launched a new round after the result.

| Mode | Squad | First client | Second client |
|---|---:|---|---|
| Free for all | 1 | Victory, 1 kill | Defeat, 0 |
| Team deathmatch | 2 | Victory, 12 | Victory, 0 |
| Royale | 1 | Victory, 1 | Defeat, 0 |
| Royale | 2 | Victory, 2 | Victory, 0 |
| Royale | 3 | Victory, 2 | Victory, 0 |
| Royale | 4 | Victory, 1 | Victory, 0 |
| Royale | 5 | Victory, 1 | Victory, 0 |

## Phase 25

Privacy and audio checks passed. Both two-context Chromium runs started with all channels disabled and no captured tracks. The clients opted into room chat and squad pings, exchanged a message and ping, opened local peer connections using synthetic microphones and received audio packets in both directions. Opting out ended the track and closed the remote connection. Rejection of a subsequent permission request restored the off state. Both tests exercised a report and host removal. Unit tests cover chat limits, unconsented signaling, muting, blocking, clearing queued offers, team ping isolation, unauthorized moderation and rejoin rejection with a removed session.

After an 80-tick interruption, the same guest retained mute and block settings. The server cleared queued signaling and disabled voice. Host reports and removal survived another interruption.

Local guests only. Voice has no relay, recording or external discovery service. Real microphone quality, cross-network connectivity and physical device behavior are untested. Reports are reviewed by the host and stored in memory. The room host has no independent moderator, and a new guest identity can bypass a session removal. Public abuse controls and longer-lived identity need phases 26 and 28.
