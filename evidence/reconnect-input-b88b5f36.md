# Input recovery in live rooms

2026-12-29. Build `b88b5f36c64f3a0e` starts from `50170b0a5abfa09a5dbf70fe604d41f8f5cf7a81`, with Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

## Phase 05 · Controls during an outage

A connection interruption releases held inputs and leaves the player's room and round running. The district client drops unsent movement and pending actions, waits for the server to reply and reconciles against authority before issuing new input. A keyboard auto-repeat or move from an old finger does not restore its hold.

Build with `npm run preview:offline`, then set `CHROME` to a local Chromium executable and run `node tests/reconnect-input.js`. Set `OUT` to an existing directory to capture the HUD. The test uses a local room server and Chromium 143.0.7499.0 with software WebGL 2 and emulated touch. Run the first case against the parent package to reproduce the rooftop stick getting stranded at `translate(0px, -26.5008px)`. The candidate requires the stick to center, observes outbound game commands across the outage, and checks that new movement and fire work in the same room after reconnect.

## Phase 01 · Packaging

- Two independent clean offline builds match byte for byte. Both standalone pages pass original production budgets. Install with Node 24.24.0 and `npm ci --prefer-offline --no-audit --no-fund`, run `npm run preview:offline` then `node tests/production-package.js` in each source tree, and compare `dist` with `diff -qr`.
- South is 1,708,240 raw and 1,258,177 gzip bytes, 114 bytes below the 1,258,291 gzip cap. Training is 1,901,397 raw and 871,010 gzip bytes. The web planner is 3,320 gzip bytes.
- Pinned dependency metadata and exact payload reconstruction checks passed. South SHA-256 `35852ca80144ae6308704f3ac9027c2a7f59e1285bfab50e8d8d0b3f0d4cb967`. Training SHA-256 `19647195d7e0a02528a3228b1fad7360dffd70b82652866a73a43602680c6f95`.

## Local regression results

- The packaged rooftop and Downtown clients passed the loopback interruption and reconnect test. Both centered the movement stick, preserved room identity and sent no stale movement or fire in subsequent polls. Fresh touches sent movement and fire again. Escape opened the rooftop pause menu during a second interruption.
- Reviewed the two 620×380 recovered HUD captures, including the center position of the movement stick, continuing round status and visible touch controls. The captures and injected network outage are software evidence.
- All 331 Node tests passed, including release filtering and simulator regressions. Four packed native and fallback physics boots produced the same pinned physics digest. The rooftop touch and field blur, concealment, freeze, pause and restart browser checks passed.
- The readiness register reports 16 verified phases, 13 implemented with acceptance open and one prototype. The final release check is blocked.

## Remaining qualification

Phase 05 still needs the physical input and safe-area matrix. The local outage test does not satisfy Phase 23 internet latency, load and reconnect acceptance. Release remains gated on all phases.
