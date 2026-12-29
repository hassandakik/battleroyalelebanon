# Reuse district HTTP snapshot encoding

2026-12-29. Started from main `1dc92f3d457d99437e696b92aacb14cf6c4e5a47` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Phase 23 stays open.

With `BRL_ENCODE_DUTY=1`, the local host reuses the encoded JSON for repeat polls that return the same published viewer snapshot. The experiment stays off by default while the mixed browser clock gate is open. The worker host returns a stable full snapshot and, when needed, a stable variant that omits already-known loot. The cache key is the report object, which changes with a new worker frame. Fresh metadata, commands, room changes, and per-viewer visibility still run through the normal request path. The hub reads each duty report once. The HTTP server also derives its two accepted local Host values when each listener binds, avoiding a socket address lookup on every request. The trusted-origin check uses the same values as before.

The new report regression failed on the parent because identical polls returned different compact objects. With the change it verifies reuse, newer frames, different viewers and preserved loot visibility. The loopback transport test exercises both loot variants together before the players jump, then verifies manual and automatic aircraft departure.

## Control CPU profile

With Node 24.24.0, run the following in the parent checkout with a built package and an existing output directory.

```sh
BRL_PROFILE=1 AREA=212 DURATION=30 BRL_TRACE_FILE=/tmp/district-parent.json \
  NODE_OPTIONS="--cpu-prof --cpu-prof-dir=/tmp/district-profile" node tests/national-room-load.js
```

The default sixteen-client control passed at 56.37 ms worker p95 and +3.96 ms worker drift, with all sixteen clients landing. In the host V8 profile, the HTTP handler and UTF-8 output accounted for roughly 331 ms and 219 ms of sampled self time across the process lifetime. Socket address lookup accounted for 79 ms. The prior long pre-dispatch pause did not recur in this control, so these samples identify routine work and cannot attribute the earlier stall.

## Build checks

All 341 Node tests passed on build `b264128171261c69`. Both original standalone limits passed. Training was 871,142 gzip bytes and South was 1,257,797 gzip bytes, 494 below its cap.

The rebuilt browser artifacts matched the parent byte for byte. The loopback transport test passed.

## Repeat-poll encoding count

On each checkout, start the loopback server in the same Node process as the driver. Enable `BRL_ENCODE_DUTY=1` for the candidate trial. Open a two-client Baalbek room (area 212, squad size 1, capacity 16) and wait for the first duty reply before measuring. Issue four simultaneous ordinary polls, two from each client, repeat this burst 40 times with a 65 ms delay between bursts, and check viewer ID, round, and the 40-player duty payload in every reply. Count the duty encodes by wrapping `JSON.stringify` during this window and incrementing on either `value?.duty?.me` (parent response) or `value?.me && value?.lootVersion !== undefined` (separate duty encoding). Send requests with the saved, unwrapped stringifier. Count the distinct `viewer ID : duty tick` pairs in the replies.

Both checkouts returned all 160 replies and covered 80 distinct viewer frames. The parent encoded duty 160 times. The candidate encoded it 79 times during measurement. Its first viewer frame was already warm from the readiness poll. On the final guarded build, each mode again returned 160 replies. The default encoded all 160, and the opt-in encoded 79. This measures duplicate encoding removed during short bursts. It does not establish a typical room latency improvement.

## Sixteen-client timing

With encoding reuse enabled, the 45-second profiled candidate with sixteen scripted clients landed all sixteen and recorded 58.11 ms worker p95. It missed the existing clock gate at +300.55 ms drift and ended seven worker ticks behind. Its longest interval, 476.41 ms, included 433.73 ms in worker execution and 0.23 ms of worker queue time. The simulation accounted for 226.64 ms in human updates and 201.40 ms in bot updates in that sample. This was a different timing profile from the prior long pre-dispatch pause.

A subsequent unprofiled pair used `AREA=212 DURATION=30 node tests/national-room-load.js` sequentially on the parent and candidate. The candidate had encoding reuse enabled. Both passed every original check, landed all sixteen clients and ended one tick behind. The parent recorded 54.85 ms p95, −0.27 ms drift and 600 worker intervals. The candidate recorded 56.02 ms p95, +2.26 ms drift and 601 worker intervals. Per-client response bodies averaged 29.05 and 28.41 kB/s respectively. The profile and unprofiled runs together show variable timing. No overall tick-speed or bandwidth gain is claimed.

## Mixed software-browser timing

Run `AREA=212 DURATION=30 JITTER=1 CHROME=/path/to/chromium node tests/national-browser-load.js`. Both Chromium 143.0.7499.0 users landed and sent input in each run. The scripted clients and 32 bots shared the same national match. The unchanged worker drift limit is 50 ms. Candidate trials in this table ran with encoding reuse enabled unless noted.

| Trial | Worker p95 | Worker drift | Deliberate drops | Outcome |
| --- | ---: | ---: | ---: | --- |
| Candidate first | 59.69 ms | +51.32 ms | 14 | Drift gate missed |
| Candidate second | 58.75 ms | +50.65 ms | 18 | Drift gate missed |
| Exact parent control | 56.88 ms | +51.94 ms | 17 | Drift gate missed |
| Candidate third | 58.24 ms | +101.06 ms | 15 | Drift gate missed |
| Final build, encoding reuse off | 58.93 ms | +46.61 ms | 14 | Passed |

I reviewed the first 480×320 candidate landing capture. The operator, radar, status readout and touch controls were visible. The software browser and local jitter checks leave physical-device and internet-scale acceptance open.
