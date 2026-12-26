# Phase 23 · Local multiplayer timing and correctness

2026-12-26 · Node 24.24.0 · Linux · game build 363e8b1ad81a134c at 676765a · Chromium 143 SwiftShader

The HTTP drivers used independent player sessions on loopback. Two Playwright suites ran in parallel against separate loopback hosts, with two browser contexts per match. These tests do not establish WAN latency, public service capacity or physical GPU performance. CPU affinity constrains placement without guaranteeing exclusive use.

## Reproduction

Use npm ci, npm run check:local, node tests/network.js and node tests/clock.js. Set CHROME to a Chromium executable and select allowed Linux CPUs. The measured runs used the following settings.

```sh
export BRL_SERVER_CPU=3 BRL_CLIENT_CPUS=4-5 BRL_RENDER_CPUS=6-8
bash tests/mixed.sh
BRL_FAULTS=1 bash tests/mixed.sh
```

The first run used the original load driver from 3682d8e. The new default driver also checks the room and round on every reply. BRL_FAULTS additionally closes the connection before a pause, verifies all identities on resumption, sends late commands and checks a separate room with an unrelated round ID. The second run used the new driver. The game server and simulation were identical across runs. The two browser suites loaded the above build at startup. Later recovery work changed the client only.

## Measured results

Both workloads skip every tenth input. Each row covers 30 seconds except the two 120-second endurance rows. Rates use elapsed client time including the last pending requests. The server schedules a step every 50 ms. Required p95 is strictly under 60 ms and absolute accumulated drift strictly under 50 ms. Bandwidth is aggregate poll response payload divided by elapsed seconds and primary player count, including the extra room probes in the fault run. It excludes transport headers and uploads.

| Run | Clients | Hz | p95 ms | Max ms | Drift ms | kB/s each | Polls | Skipped |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Standard | 8 | 20.01 | 51.75 | 78 | 0.23 | 10 | 2419 | 268 |
| Standard | 16 | 19.98 | 53.4 | 83 | -0.59 | 15 | 4636 | 514 |
| Standard | 32 | 20 | 52.89 | 125 | -5.12 | 26 | 8650 | 962 |
| Standard | 50 | 19.99 | 52.37 | 68 | 0.76 | 38 | 13429 | 1495 |
| Standard | 100 | 19.99 | 53.04 | 90 | 0.77 | 70 | 26337 | 2931 |
| Standard 120 s | 100 | 20 | 54.55 | 163 | -6.85 | 66 | 97921 | 10887 |
| Faults | 8 | 20.02 | 52.99 | 69 | -0.97 | 10 | 2377 | 260 |
| Faults | 16 | 19.98 | 54.13 | 100 | -3.73 | 15 | 4597 | 507 |
| Faults | 32 | 20 | 51.98 | 102 | -5.36 | 26 | 8806 | 975 |
| Faults | 50 | 19.99 | 51.3 | 103 | 0.56 | 38 | 13791 | 1534 |
| Faults | 100 | 19.99 | 54.26 | 89 | -16.19 | 69 | 25830 | 2871 |
| Faults 120 s | 100 | 20 | 54.18 | 162 | -7.83 | 67 | 100188 | 11129 |

- Timing checks passed across both complete sweeps. The maximum interval column still shows individual stalls. Retain earlier failures in ROADMAP.md and reopen on any budget miss.
- Authority and recovery checks passed. Unit tests cover forged state, expired movement, stale sequences and rounds, invalid input, hits, respawn, scoring and session isolation. The network test skipped 10 commands, lost 9 replies, observed 18 delayed requests and recovered at sequence 101. No new input applied to six prior ticks. A separate injected host stall produced a 326.53 ms maximum and 1.37 ms accumulated drift over 70 steps.
- Seven two-context matches passed in each run across solo, squads of 2–5, TDM and FFA. The duo match recovered its identity after disconnection, reached a result and started a rematch. Standings persisted across sign-out and reload. Each fault row rechecked every primary identity after one client resumed and rejected late input and cross-room commands.
