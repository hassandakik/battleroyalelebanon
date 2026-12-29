# National worker order forwarding

2026-12-29. Tested from live main `747a2d553694e7c70101191f759aa757478aa261` with Windows ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. The change is confined to the room host and qualification drivers. The client build continues to identify as `57bc7ef6bd4e1c42`.

## Phase 23 · Overlapping command batches

The national room host now trims the acknowledged prefix of a validated browser movement batch before sending it to the worker. The worker's last published acknowledgement identifies commands it has already consumed. New commands keep their order, and the original view and known loot version are delivered even if all movement commands were acknowledged. Full input validation precedes trimming. The worker's ordinary validation, queue and simulation remain in place.

Run `node --test tests/worker-recovery.test.js`. The receipt test on the parent forwarded sequences 9 and 12 even though the worker had acknowledged 12. The updated host forwards only 13 and 14, keeps an all-acknowledged packet's metadata and still rejects malformed acknowledged commands. The adjacent real worker termination and recovery case also passes.

## Local load commands

Build with Node 24.24.0, `npm ci --prefer-offline --no-audit --no-fund` and `npm run preview:offline`.

- `AREA=208 DURATION=45 node tests/national-room-load.js` measures the normal host and actual worker with 16 scripted HTTP clients and 24 bots. The established p95, drift, contiguity and landing gates apply.
- `CHROME=/path/to/chromium AREA=208 DURATION=30 node tests/national-browser-load.js` mixes two packaged Chromium contexts, six scripted HTTP clients and 32 bots in the same worker. Scripted clients deliberately resend overlapping batches. The browser driver uses software WebGL 2 and a small touch viewport. The same local tick and drift gates apply without discarding any sampled interval.

The 45.059-second 16-client run passed. It had 7,424 replies and 901 contiguous worker intervals. Hub p95 was 50.731 ms and worker p95 was 52.537 ms. Worker drift was +0.602 ms, the maximum interval was 67.343 ms, sampled debt peaked at one tick and all 16 clients landed. Mean scripted response payload was 29.108 kB/s per client. These figures describe this run without a paired control, so they do not establish a wall-clock speedup.

The 30.075-second mixed run also passed. Hub p95 was 51.666 ms, worker p95 was 52.559 ms, worker drift −0.366 ms, and all 601 worker intervals were contiguous. The six scripted clients received 1,842 replies averaging 32.643 kB/s per client. The two browsers sent movement batches in 197 and 192 polls, respectively, and both were observed alive on the ground in the server's own snapshots. Reviewed the 480×320 Chromium 143.0.7499.0 capture after landing for the team, radar, weapon status and touch controls. An initial browser driver timed out waiting for Fire to remain visible at the end. The final driver observes each landing during the run and asserts active command delivery from both browsers, with the original tick and drift gates unchanged.

The mixed run measures loopback load with software browsers sharing the worker's machine. Internet jitter, distributed clients, larger room targets and physical device acceptance remain open.

All 335 Node tests and the production package check passed. This server-only change leaves the client dist tree byte-identical to the earlier independently reproduced build. South remains 1,257,828 gzip bytes, 463 below its cap. The register still counts 16 verified, 13 implemented with open acceptance and one prototype. The release gate remains closed.
