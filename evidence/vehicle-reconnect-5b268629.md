# Vehicle recovery on the connected Lebanon map

2026-12-29. Build `5b268629c4ae2e0e` from live main `42efaa5b80476d5e165506477d8a5621a2dd919a`, with Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

## Phase 05 and 23 · Recovering a driver

The old prediction could keep a speed of 6 m/s and a steering value of 0.35 after receiving a stopped car with the same position and heading. Run `node --test --test-name-pattern='vehicle reconnect' tests/online.test.js` with the test applied to the parent to reproduce it. The new path treats the first room snapshot after interruption as the prediction baseline, restores speed, steering, seat and vehicle health, and keeps command sequence numbers. Prediction between ordinary updates still uses the existing reconciliation.

After `npm run preview:offline`, run `CHROME=/path/to/chromium node tests/vehicle-reconnect.js`. The fixture serves the packaged client over loopback with the actual room hub and connected national simulation at area 208. It places the player beside a parked car before the first published snapshot. The browser uses the normal ride, throttle and touch brake controls. During the outage, the authority stops the silent car and the fixture sets its health to 67%. After reconnect, every eleventh poll is dropped and replies are delayed 20–210 ms. The test inspects the first recovered vehicle HUD and neutral commands, then verifies fresh throttle and brake with the same seat, room and active match. This measures a software-rendered, emulated-touch case with a single browser, not the internet timing and load gate.

Chromium 143.0.7499.0 with software WebGL 2 passed. The test observed 63 impaired poll attempts and dropped five. It recorded 294 distinct neutral commands before a fresh press. This short fixture clock measured 139 intervals at p95 53.64 ms. The reviewed 720×420 capture shows 0 km/h, 67% condition, Driver, and visible movement, brake, seat and exit controls. All 332 Node tests passed, along with the packaged rooftop and Downtown reconnect regressions and all four Training/South native and fallback physics boots. The readiness register reports 16 verified, 13 implemented with acceptance open and one prototype. The release gate remains closed.

## Phase 01 · Packaging

- Two independent clean offline builds match byte for byte. Both standalone pages pass original production budgets. With Node 24.24.0 in each export, run `npm ci --prefer-offline --no-audit --no-fund`, `npm run preview:offline`, and `node tests/production-package.js`, then compare both dist trees with `diff -qr`.
- South is 1,708,252 raw and 1,258,199 gzip bytes. The 1,258,291-byte cap leaves 92 bytes. Training is 1,901,430 raw and 871,030 gzip bytes. The web planner is 3,320 gzip bytes.
- Pinned dependency metadata and exact payload reconstruction checks passed. South SHA-256 `1f4d27255e7ac79c2333a44cad8bab87431b7bd9d7bd72fa75d7215456934396`. Training SHA-256 `e6f3395bae8b2e135f3fd033e8cb5f83b2a59c899fd2f7f66021e6d9b8a5138d`.

## Remaining qualification

Physical input and the internet network and concurrency gates stay open. The test uses a short controlled loopback outage and jitter with a simplified local fixture clock. It cannot stand in for the full server timing or real-device run.
