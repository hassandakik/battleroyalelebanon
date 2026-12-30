# Close canceled district workers cleanly

2026-12-30. Started from live main `7e1b1ce38d203e5414bfe3e854544390729f681f` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. The browser build remains `3fc87ebc79f80a52`. The server change is tracked by the Git commit containing this report.

Closing a district room sends one shutdown message and immediately stops forwarding controls and accepting new snapshots. The worker disposes its physics worlds and closes its port. The capacity slot remains occupied until the thread exits. A 10-second watchdog terminates an unresponsive worker and is canceled on exit.

The first snapshot is posted on the worker's next event-loop turn after asynchronous module startup, with its message handler installed. Ordinary cancellation now uses the worker protocol. The underlying V8 failure remains under investigation.

The parent exited with code 1 on the first real-worker cancellation test. The candidate requires code 0 on four cases covering immediate cancel during startup and cancel at tick zero across national, South and district starts. The host tests also verify that a late snapshot is ignored, only one shutdown request is sent, and a stuck worker keeps its slot through the watchdog until exit.

## Reproduce

```sh
node --test --test-name-pattern='closing a district' tests/worker-recovery.test.js
node --test --test-concurrency=1 tests/*.test.js
npm run preview:offline
node tests/production-package.js
AREA=208 DURATION=30 node tests/national-room-load.js
CHROME=/path/to/chromium OUT=/path/to/captures AREA=208 DURATION=30 JITTER=1 node tests/national-browser-load.js
```

The offline and web builds matched the exact parent byte for byte and passed their original package and integrity gates. Training is 1,892,051 bytes raw and 863,592 bytes gzip. South is 1,694,846 bytes raw and 1,248,039 bytes gzip.

All 345 serial Node tests passed on the first run. The targeted host test also passed with the late-snapshot assertion. Four additional runs of the real-worker fixture passed all 16 cancellations. The readiness gate reports 16 verified phases and blocks release.

## Loopback measurements

These are 30-second Tripoli-area runs. The limits require p95 below 60 ms and absolute drift below 50 ms. An entry of 2/8 for clients denotes two software Chromium clients among eight total.

| Run | Clients | Hub p95 | Worker p95 | Worker drift | Confirmed landings |
| --- | ---: | ---: | ---: | ---: | --- |
| Exact parent, scripted | 16 | 52.06 ms | 70.20 ms | +2.32 ms | 16/16 |
| Candidate, scripted | 16 | 52.72 ms | 65.46 ms | −2.05 ms | 16/16 |
| Candidate, scripted retry | 16 | 54.42 ms | 73.94 ms | +100.75 ms | 16/16 |
| Exact parent, mixed with jitter | 2/8 | 55.42 ms | 66.69 ms | +298.96 ms | 2/2 browsers |
| Candidate, mixed with jitter | 2/8 | 62.26 ms | 84.03 ms | +363.98 ms | 1/2 browsers |
| Candidate, mixed with jitter retry | 2/8 | 68.44 ms | 88.22 ms | +402.57 ms | 2/2 browsers |

The candidate mixed runs dropped 4 and 3 browser polls, respectively. The retry confirmed both browser landings and enough live orders. Each run missed at least one existing gate, including the exact-parent control. Reviewed the first candidate's landed software viewport with the radar, squad health and touch controls visible. Capture SHA-256 is `9942feddfa7e4b80a9b68fd01d12cd1772fb50e903043e49acf7517b303d8f48`.

The 16-client Baalbek replay capture also missed worker timing at 73.61 ms p95 and +100.98 ms drift. Both revisions independently matched all 605 recorded step digests for 26,736 commands and landed all 16 clients. The final report digest is `c0166035d4f18e2a66adbc760c68659470be7ad29e9a25aefdb5785262ccc5f2`. Regenerate a stream with `AREA=212 DURATION=30 BRL_REPLAY_FILE=/tmp/brl-worker.json node tests/national-room-load.js`, then run `node tests/replay-room.js /tmp/brl-worker.json` from both checkouts.

Phase 23 remains open. Repeat the full timing gates under a controlled local workload, then verify larger and remote-client loads. Physical-device testing remains open for the earlier phases.
