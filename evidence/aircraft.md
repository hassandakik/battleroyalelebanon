# Transport insertion · software candidate
Date 2026-12-28; parent 1216b11aebe9ece0db6401ab0057c72864391478; Linux Node 24.24.0; build 0d14d5ddcd9a7ef8. Required Windows ancestry checked. The connected national map, qualification work and M2 hardware evidence in PROGRESS.md were preserved.

## Behavior and regression evidence
- A deterministic seeded route stays in the match square and over land, samples elevations, and supplies a safe exit. Flight lasts 240 authority ticks (12 seconds at 20 Hz). Player can leave early or is forced to leave at end. Separate chute input; no ground actions aboard. All 66 starts tested (27 districts, 12 South, 27 national), with bounded land routes; complete seeded bot round and human-led bot following. The aircraft is original Three.js geometry; automated construction, animation, disposal, <3,000 triangles and <=12 meshes checked, not reviewed visually.
- Online capability ejection is server-owned; old clients cannot join a transport room. Legacy freefall rooms remain compatible; public matchmaking separates capabilities. Arena modes unchanged. Actual two-client national loopback demonstrates one early manual departure and independent silent deadline ejection, plus legacy invite rejection.
- Earlier serial regression: 306 tests passed, 0 failed (193.05 s). A parallel run while compression experiments ran had 246 pass/8 failures; fixed featured payload expectation and reran serially. This was followed by final targeted suites, not a claim that the entire final tree was rerun.
- Reproduction: `node --test --test-concurrency=1 tests/*.test.js`; final `node --test tests/insertion.test.js tests/rooms.test.js tests/featured-client.test.js` (18 passed); earlier targeted insertion/markup/token suite (13 passed); `node tests/transport-http.js` (passed).
- Browser attempt: `CHROME=/usr/bin/chromium node tests/district-battle.js` exited 1 before opening a scene, wrapper reports missing /usr/lib/chromium/chromium. No emulation or physical hardware result on this aircraft build. Existing hardware evidence is for earlier builds. Still require flight readability, handheld/desktop controls, jump/chute, roof contact, full round, squad, rematch, disconnect, actual mixed-browser performance, and visual approval.

## Packaging
Two independent clean offline installs, `npm ci --offline --no-audit --no-fund`, `npm run preview:offline`, `node tests/production-package.js`. Compared each of the six outputs with cmp to working build. Initial clean attempt ran out of /tmp space, relocated to workspace; second clean Vite transformation killed, retry succeeded. All successful builds same fingerprint, full SHA-256 below. No thresholds weakened. Strict raw 3.5 MiB and gzip 1.2 MiB; South 1,707,020 raw / 1,258,058 gzip (233 bytes below integer maximum); Training 1,894,914 raw / 869,263 gzip. Lossless extended token dictionary avoids original over-budget regression (1,259,536 gzip). Old formats decode; new Unicode and corruption roundtrip tests passed. No dependency or map data changed.

a827382da166e04bfee5b6d1428422d7c757212fafb723733ec4790ef9778fda  dist/index.html
1bd3a57c9640ac4aa54e2f04bf18023e8d3cf38b5c17f42ea85c43f830d0d534  dist/game.html
ad34fbec52f0030540afd37d609576d3aa4fdc68d5ddbeff62c56fdd83e85c9d  dist/Lebanon-Training.html
8f3423cb504a3646d9c1e2f1c7746a2846c343e3dbd40b83afa062036c7098aa  dist/Lebanon-South.html
f481295874eb8fd4b584c68ff73af772b2e82caf55ca2bc9ace4559f78bf39fb  dist/south.bin
3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107  dist/lebanon.bin
