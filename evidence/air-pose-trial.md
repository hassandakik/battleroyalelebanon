# Rejected authoritative air/pose-cache experiment · Phases 03, 04, 22, 23

2026-12-28 · Linux / Node 24.24.0 · build 60daa77926086a82 · fresh parent eccbf2afa03631b49cbeff8518a6198c2800ae42 (Windows integration 2b98a32 verified in ancestry).

**Rejected trial, not released or retained in the server.** Reproduce only in a separate disposable export of the exact parent using the [compressed source patch](rejected-air-pose.patch.gz.base64) (decode with base64 -d then gzip -dc, apply to that exact parent using git apply, never to live main). The final browser-only facade is described in [pose-cache-runtime.md](pose-cache-runtime.md); an intermediate shared-source opt-in is recorded in [shared-pose-trial.md](shared-pose-trial.md). The evidence below belongs to the rejected build, not the selected build.

## Experimental authoritative descent and player pose reuse

The trial computed a conservative high-water envelope over all terrain vertices, translated tiles, pitched solids, grouped roof pieces, doors and each human world's dynamic vehicle colliders. It retains previous high vehicle positions to cover stale Rapier queries. Above this envelope plus a margin for the standing capsule, contact distance, a descent step and Float32 rounding, the trial could skip two overlap queries and a landing sweep that cannot hit. It could also skip the downward ray only beyond the chute-opening range and when the analytic terrain is equally far below. No world step, contact semantics, chute threshold, inside-map check or fallback touchdown rule is removed. Mutating/rebasing browser geometry never takes this optimized authority path.

Trial player translation was read from WASM once per world step (when needed). Every mutation ends in the same world step and invalidates that cached value. Public callers received independent Rapier Vector3 instances; internal read-only consumers used the cached center, while stance and ray probe mutation use a fresh copy. The existing fixed 60 Hz control, vault, jump and crouch rules are unchanged.

Red-first pose and air-clearance regressions cover high and low moving vehicle colliders, roof top, pitch, translated terrain, door, analytic fallback and independent mutable return values after walking, stance, reset, nudge and shifts. `node --test tests/air-clearance.test.js tests/pose-cache.test.js tests/worker-workload.test.js` includes a paired actual Rapier 3D descent to contact and the worker measurement parity test.

## Repeatable CPU-side query and pose diagnostics

Run `node tests/pose-read-cost.js` in the parent and candidate (copy the diagnostic only onto the exact parent). Three alternating matched runs per tree; 24,000 fixed simulation ticks, eight independent position reads per tick (192,000 per sample). All six returned the same digest: 1b4e36a1f0f778eaf5df9f339a4d2a697e396d0aa9392673ec837136af4c4906. Total measured translation API calls, including simulation: 240,114 → 24,113 (89.96% fewer). Median elapsed **inside repeated external reads**, excluding stepping and hashing: 135.551 → 17.711 ms (86.93% less). Parent elapsed 186.930/135.551/98.375 ms; candidate 17.711/22.078/10.238 ms. This synthetic repeated-read diagnostic measures CPU-side work, not game FPS.

Run `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 QUERIES=1 node tests/roof-room-cost.js` in both trees, also areas 0, 1, 100, 200 and 208. Copy only the query-counting diagnostic to the parent. Six area pairs with two additional repetitions each of 208 and 212. All ten matched process pairs (96,000 paired human snapshots across 16 humans and 24 bots) match the complete reports, world step/air-step counts, alive count, air ticks and shared roof buffers exactly. The first six paired digests match the prior [supply/routing samples](supply-routing-runtime.md). Repeated same-area counts also match. Raw outputs for all paired processes, elapsed, thread CPU, digests, counts and repeated pose samples in [air-pose-samples.json](air-pose-samples.json).

| Area | All castRay parent → candidate | All castShape | IntersectionWithShape | Body translation |
|---|---:|---:|---:|---:|
| 0 | 22,363 → 16,302 | 22,363 → 10,130 | 44,710 → 20,244 | 92,837 → 28,973 |
| 1 | 22,371 → 11,400 | 22,299 → 5,158 | 44,582 → 10,300 | 92,973 → 28,980 |
| 100 | 23,232 → 21,032 | 23,191 → 14,815 | 46,366 → 29,614 | 92,050 → 28,978 |
| 200 | 22,461 → 20,479 | 22,389 → 14,293 | 44,762 → 28,570 | 92,883 → 28,973 |
| 208 | 22,074 → 18,524 | 22,074 → 12,355 | 44,132 → 24,694 | 93,126 → 28,980 |
| 212 | 22,206 → 18,957 | 22,206 → 12,786 | 44,396 → 25,556 | 92,994 → 28,981 |

Counts are all calls to these real Rapier APIs in the sample, not solely queries made during descent. Shape queries fell 36–77%, body translations 68–69%, and ray calls 9–49%. Whole-room sample times are variable: the three Tripoli CPU samples have a higher candidate median (2,693.978 vs 2,443.524 ms), while Baalbek has a lower candidate median (2,121.716 vs 2,889.212 ms); no consistent room-wide speedup or GPU improvement established. Query and snapshot parity is deterministic, elapsed is not. No acceptance thresholds changed.

## Local regression qualification

- `npm run check:local` and `node tests/production-package.js` passed 268 tests and unchanged packaging gates. `node tests/physics-size.js --suite` passed the same 268 tests using reduced Rapier, plus 169,200 paired movement ticks and 360 paired roof contact ticks. Four 72,000-tick soaks passed (two per implementation, `npm run soak` for full Rapier).
- Two independent offline rebuilds and the working build matched each other byte for byte; see [foundation](foundation.md). No changed dependencies, map or acceptance limits. Both pages fit budgets. Packed Chromium was attempted but lacked its executable and AF_UNIX is denied, so there is no new visual review or physical-device qualification.
- `node --expose-gc tests/national-route.js` completed the 794.210 km sampled national return circuit, 16,587 ground probes, 115 origin shifts; maxima 24 live terrain tiles, 16 chunks, six doors, 1,776 collision descriptors and four fleet roots. This is a sampled software streaming check, not a real drive or device benchmark.

## Worker completion attribution and unchanged timing gate

The existing opt-in district worker profile now adds human command-attempt sum and peak per human, thread CPU in human, bot and packing phases, and optional hub interval spikes. CPU time is reported as null if unavailable (not replaced with wall or process-wide time). The original credits, 30-command catch-up cap and three silent-client autopilot steps are retained. The count includes attempts even when a command is rejected by gameplay; it is not success or a changed simulation rate. A paired profiled/unprofiled match test verifies identical authoritative outputs and exact 30/3 command work counts. All records stay on the internal diagnostic channel, never in client payloads. Test driver now reports premature host exit rather than waiting forever.

Run sequentially with no other test processes: `BRL_PROFILE=1 AREA=208 node tests/national-room-load.js`, then area 212, then 200, then `BRL_PROFILE=1 AREA=212 DURATION=60 node tests/national-room-load.js`. Parent comparison uses only the profiler changes to district-game.js, district-worker.js, soldier.js, thread-time.js and both load scripts (no pose cache, air guard or clearance initialization), with the candidate's static dist files linked only to initialize the local protocol host. No page is loaded in these HTTP samples. Exact same 16 humans, 24 bots, unchanged p95 below 60 ms / absolute drift below 50 ms, trace contiguity, progress, debt, landing requirements. In the optional hub trace, main CPU, idle, worker CPU and wall time describe different threads and intervals; do not add them as a single exclusive partition.

The arena 100-client local fault test, `BRL_PROFILE=1 BRL_FAULTS=1 node tests/load.js --clients=100`, passed with 602 ticks, 20.00 Hz, p95 51.52 ms, drift −0.36 ms, max 145 ms and 69 kB/s/client; one reconnect, seven reordered submissions and seven cross-room isolation checks passed, 2,902 intentionally skipped polls. [Raw arena output](air-pose-arena-100.txt). It is not the entire 8–100-client sweep, a mixed-browser run or Internet qualification.

The combined candidate and instrumented parent were also compared in an additional 60-second pair. Then we tried only the universal pose cache (restore original drill.js, remove server/air-clearance.js and its test, revert the terrain/air-clearance setup and player-simulation wrapping in district-game.js while retaining its profiler edits; keep everything else from the trial patch). The pose-only protocol trial was not separately packed; neither it nor the parent requested the linked static files. The two pose-only samples also failed. All raw HTTP results in [air-pose-trial-room-traces.json](air-pose-trial-room-traces.json). All 16 landed in every run.

| Run | Seconds | Hub p95 ms | Worker p95 ms | Worker max ms | Worker drift ms | Final debt max | Gate |
|---|---:|---:|---:|---:|---:|---:|---|
| candidate-208-30 | 30.089 | 51.154 | 58.517 | 109.173 | 0.979 | 1 | pass |
| candidate-212-30 | 30.061 | 52.544 | 63.134 | 236.263 | -1.116 | 0 | worker clock gate |
| candidate-200-30 | 30.087 | 51.179 | 57.308 | 152.178 | -2.628 | 1 | pass |
| candidate-212-60 | 60.074 | 54.855 | 67.304 | 339.551 | 999.413 | 21 | incomplete worker trace |
| parent-212-30 | 30.077 | 51.208 | 56.576 | 139.705 | -0.549 | 1 | pass |
| parent-212-60 | 60.075 | 51.481 | 59.978 | 159.054 | 1.981 | 1 | pass |
| candidate-212-60-repeat | 60.084 | 71.441 | 79.406 | 716.653 | 3199.864 | 64 | existing clock gate |
| poseonly-212-60 | 60.048 | 62.414 | 88.416 | 439.836 | 1947.168 | 39 | existing clock gate |
| poseonly-212-30 | 30.085 | 52.049 | 62.218 | 148.826 | -4.644 | 1 | worker clock gate |

The first combined 60-second Baalbek run fell behind by 21 worker ticks, its repeat by 64; the pose-only 60-second run fell behind by 39. Repeated parent worker p95 56.576 and 59.978 passed (the longer one narrowly). The combined repeat recorded a 716.653 ms interval, including 674.078 ms human wall, 457.766 ms thread CPU, 409.639 ms recorded GC overlap, 84 total command attempts and peak six, not a 30-command catch-up burst. In the first combined 60-second run the slowest interval also involved 92.679 ms bot and 63.084 ms packing time. These are variable, correlated phase measurements, not exclusive or causal attribution; small CPU windows can be noisier than wall time. Earlier parent already had intermittent timing failures, but these repeated candidate outcomes were too adverse to keep either server optimization. No new acceptance; the selected candidate keeps direct server reads/full collision.
