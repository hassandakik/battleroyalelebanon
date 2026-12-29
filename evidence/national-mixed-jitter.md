# Mixed-client jitter on the national map

2026-12-29. Tested from live main `d5782a922f7a46c4c237c7e84a912b2e0933bcea`, with Windows ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Room hosting and test files changed. The packaged client still identifies as `57bc7ef6bd4e1c42`.

## Phase 23 · Worker messages under retries

The host validates the whole public packet and removes its acknowledged command prefix. If the remainder is empty and both view and loot values match what was last forwarded for that player, the packet no longer wakes the worker. The first packet, changed metadata and every unacknowledged command still reach the worker in their original order. Per-player tracking is removed on departure.

Run `node --test tests/worker-recovery.test.js`. The parent produced a third worker message when a retry contained only acknowledged commands and repeated view and loot values. The candidate suppresses that message and verifies delivery of a fresh loot version and a new movement order. A malformed acknowledged command is still rejected before filtering. The real worker termination and recovery check passes too.

## Reproduction

Use Node 24.24.0, `npm ci`, `npm run preview:offline` and Chromium 143.0.7499.0. Run `AREA=212 DURATION=30 JITTER=1 CHROME=/path/to/chromium node tests/national-browser-load.js` for two packaged software WebGL 2 browser clients and six scripted clients in a 40-participant national match, including 32 bots. One browser has deterministic 20–210 ms delays before poll delivery and drops every eleventh attempt. The original hub and worker clock assertions still apply. Run `AREA=212 DURATION=45 node tests/national-room-load.js` separately for 16 scripted clients and 24 bots.

## Results

| Local run in area 212 | Duration | HTTP replies sampled | Hub p95 | Worker p95 | Worker intervals and drift |
| --- | ---: | ---: | ---: | ---: | --- |
| Two software Chromium contexts, six scripted clients, 32 bots, one impaired browser | 30.01 s | 1,851 scripted | 51.55 ms | 52.25 ms | 600 contiguous, +0.91 ms |
| 16 scripted clients, 24 bots | 45.05 s | 7,453 scripted | 50.80 ms | 51.52 ms | 901 contiguous, +3.12 ms |

The mixed run recorded 296 impaired poll attempts with 26 deliberate drops. Both browsers landed and sent active commands in 293 and 290 polls. The scripted clients averaged 31.76 kB/s of response bodies per client in the mixed run and 28.84 kB/s in the 16-client run. All 16 scripted players landed. The longest worker interval in that run was 99.39 ms, with approximately 50.72 ms spent ticking human participants. The existing 60 ms p95 and 50 ms absolute drift limits passed in both runs.

Reviewed the 480×320 mixed-run software render after landing. The operator and horizon were visible, the ring and squad HUD fit at the top, and the touch controls fit across the bottom. Only this captured scene was reviewed.

All 335 Node tests and both package size checks passed. Training was 871,129 gzip bytes. South was 1,257,828 gzip bytes, 463 below the existing cap. The client output matches the previous package byte for byte.

These are local tests under injected impairments. Physical-device, internet and larger-capacity gates remain open. The timing samples do not establish a paired before-and-after speedup.
