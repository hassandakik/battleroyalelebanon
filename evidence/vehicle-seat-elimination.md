# District vehicle seat cleanup

2026-12-29. Started from main `05b519f6100e58ad87ba676ed2acfa5bf51dcfa4` and verified Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Candidate build `8ca7f4b486cfe72d`. Phase 23 remains implemented with acceptance open.

When a district rider was defeated, the shared crew list cleared but their private room snapshot still exposed a ride index and live vehicle pose. A regression on the exact parent got `[0,0]` instead of a cleared seat after ring elimination. The server now releases the rider's local fleet state before the elimination report, both for damage received through the room rules and for lethal loadout damage recorded during a player's input tick. The normal elimination event and placement still run. The defeated player can no longer drive. The shared seat clears the driver and keeps the other rider. The surviving passenger can select the empty driver seat with normal seat commands.

## Reproduction and reviewed visuals

- Use Node 24.24.0 and the pinned dependencies. Run `node --test --test-name-pattern='elimination clears the private' tests/online.test.js`. Under real district physics, place two landed teammates by a parked car, board them, and check separate lethal ring and injected vehicle-impact damage cases. The regression checks the first defeated player's snapshot, stopped vehicle, exactly one elimination event and the passenger taking the wheel.
- Run `npm run preview:offline` then `CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory node tests/vehicle-reconnect.js`. The national Tripoli fixture runs the actual room request path and match simulation in one local process. Chromium 143.0.7499.0 uses software WebGL 2 with a 720×420 touch viewport. The driving segment survived six deliberately dropped polls and sent 288 distinct neutral commands after reconnect. Fresh throttle and brake still worked. Then the fixture applied lethal loadout damage while seated as driver. The first defeated-player poll cleared the private seat and car, the crew had an empty driver seat, and the browser opened the placement panel.
- Reviewed the two software captures. The recovered vehicle had a visible chase view and a readable speed, condition and Driver label. After elimination, the placement and Start Round button were visible and driving controls were absent. This is a single software viewport review.

## Worker replay and budgets

Run `AREA=212 DURATION=45 BRL_REPLAY_FILE=/tmp/vehicle-seat-replay.json BRL_TRACE_FILE=/tmp/vehicle-seat-clock.json node tests/national-room-load.js` on the parent. Replay that same local generated stream with `node tests/replay-room.js /tmp/vehicle-seat-replay.json` on both revisions. Set `BRL_REPLAY_DETAIL=1` for the separate, intrusive diagnostic. For a fixed checked-in input independent of capture scheduling, use `xz -dc evidence/baalbek-generated-replay.json.xz > /tmp/vehicle-seat-reference.json` and run the same replay tool on it.

| Baalbek local HTTP run, 16 scripted clients and 24 bots | Hub p95 | Worker p95 | Worker maximum | Worker drift | Contiguous worker intervals | Response kB/s per client |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Exact parent, 45.06 s, replay capture enabled | 50.84 ms | 51.92 ms | 73.75 ms | +2.97 ms | 901 | 28.58 |
| Candidate, 45.04 s, ordinary run | 50.88 ms | 52.05 ms | 98.18 ms | −1.47 ms | 901 | 28.49 |

Both passed the unchanged under-60 ms p95 and under-50 ms absolute drift limits. All sixteen players landed in each run. The candidate's 98.18 ms outlier occurred during a tick with 35.88 ms of human simulation and no overlapping reported GC. The ordinary and capture runs use different instrumentation, so the table does not establish a performance change.

All 903 snapshot digests matched in the fresh replay on the parent and candidate (7,440 packets, 44,640 commands, final digest `8af39b1c2c481d715cc7a37bc5ec05652d239e324293917ce7d6351812e47041`). The candidate also matched all 1,206 digests of the checked-in replay. Neither fixture replaces the targeted vehicle regression. Plain runs on the fresh replay had the same three slowest ticks in different orders. Detailed candidate replay attributed 43.61 ms to two residency updates at tick 258 and 21.44 ms to two residency updates at tick 714. The instrumented timing does not classify all live outliers. Next isolate terrain versus building collider changes at these two ticks without changing the collision window or thresholds.

All 336 Node tests and the original standalone package gates passed. Training measured 871,129 gzip bytes, South 1,257,828 gzip bytes (463 under the limit). All nine artifacts matched the prior build after substituting the fingerprint in the four HTML files. The build hash includes every source file under src, including this server-only module. The local build reused the existing pinned dependency installation after an offline cache miss. Physical-device and internet-scale acceptance remain open.
