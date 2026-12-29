# District worker lifetime across matches

2026-12-29. Started from live main `9521abec511feb084e2154cd72b41587574d54a1` and verified Windows ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Phase 23 remains open.

District capacity now counts running and shutting-down threads until their exit event. The parent implementation returned a slot as soon as it requested termination, while the old worker could still own its Rapier worlds. A normal round publishes its final snapshot, releases the player worlds and optional terrain cache, disconnects its timing observer and closes its message port. The host retains the final snapshot through cleanup. Operator cancellation requests termination immediately and releases the slot on exit. Unexpected exits still fail the affected match while other rooms continue running.

Run `BRL_TERRAIN_POOL=1 node --test tests/district-host.test.js tests/rooms.test.js tests/worker-recovery.test.js tests/district-replay.test.js` on Node 24.24.0. The focused checks exercise a full public queue while a canceled worker still occupies the slot. Capacity returns once even if a failure and exit both arrive. Real workers recover from sudden termination in Tripoli and then handle consecutive connected South and Baalbek sessions. A separate real connected round ends naturally with the cache enabled, publishes the final result and exits with code 0 before a fresh Baalbek round begins.

## Cache-enabled Baalbek timing

Run `BRL_TERRAIN_POOL=1 BRL_PROFILE=1 AREA=212 DURATION=45 BRL_TRACE_FILE=/tmp/cache-clock.json node tests/national-room-load.js`. Omit the cache flag for the ordinary room comparison. The enabled trial landed all sixteen scripted clients with 24 bots and measured 59.12 ms worker p95. It failed the contiguous trace and drift gates with 888 worker intervals against 900 hub ticks, +650.21 ms drift and 12 ticks of final worker debt. The longest interval at worker tick 465 was 650.57 ms. Of that interval, 497.17 ms elapsed from the previous completion until dispatch of the next step (`start - queueMs`), 79.90 ms was worker queue time and 73.51 ms was measured work. The measurements locate most of this pause before dispatch. They do not isolate its cause or justify enabling the cache by default.

The ordinary Baalbek room passed the same 45-second, sixteen-client scenario. Worker p95 was 56.65 ms across 901 intervals with −1.20 ms drift and one tick of final debt. All sixteen clients landed. Average response payload rates were 27.80 kB/s per client by default and 26.83 kB/s in the opt-in trial. The cache remains off by default. These loopback results do not establish internet-scale or device acceptance.

## Browser rematch

Run `BRL_TERRAIN_POOL=1 CHROME=/path/to/chromium OUT=/path/to/captures node tests/national-rematch.js`. The loopback browser fixture exercises the room hub and match simulation in process. Both software-Chromium clients completed the delayed-result rematch with 47 impaired poll attempts and four deliberate drops. The second round received 39 impaired polls. Reviewed the 540×360 capture after resume. The aircraft, radar, countdown, pause and jump controls were visible. Dedicated thread lifetime is covered separately by the worker tests.

## Local build

The final local suite passed all 340 Node tests. An earlier run exposed one fixture that attempted an immediate restart after requesting shutdown. The fixture now verifies the occupied slot and waits for exit before starting again.

Build `b264128171261c69` passed the packaged release and standalone limits and matches the parent output byte for byte. Training measures 871,142 gzip bytes. South measures 1,257,797 gzip bytes, 494 below its cap.
