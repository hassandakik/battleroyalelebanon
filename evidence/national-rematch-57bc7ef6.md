# Connected-map rematch under packet jitter

2026-12-29. Build `57bc7ef6bd4e1c42` from live main `830b6fabc9073208c04b4d0b1aa72a879d5c1ae9`, with Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

## Phase 23 · Round transitions

A district result that arrived after a newer loading reply could move the lobby back to its previous result and expose Launch again. The client now tracks the latest tick for all accepted district replies, including loading. During startup it rejects prior-round state even when the result and launch share a server tick. A loading reply from the active round cannot roll back a received game snapshot. A delayed current-round message can still be delivered once.

- Run `node --test --test-name-pattern='delayed district result' tests/resume.test.js`. With the test applied to the parent, the older result changed the heading from “Preparing the district…” to “Match continues”. The candidate keeps the loading state across delayed earlier-tick and same-tick results, keeps Launch hidden, preserves the one-use ping and enters the new round when its first game snapshot arrives. A subsequent stale loading reply is ignored.
- After `npm run preview:offline`, run `CHROME=/path/to/chromium node tests/national-rematch.js`. This uses two separate Chromium 143.0.7499.0 software WebGL 2 contexts, the real room hub and connected national area 208. The fixture eliminates the guest to end round one, briefly gates the second round's reports to model worker startup, and releases a held round-one result after the guest sees the second loading screen. The guest's polls have 20–210 ms reply delays and every eleventh attempt is dropped.
- Both clients boarded the second transport. The guest remained in the same room and paused and resumed. This run recorded 47 impaired poll attempts, four drops and 40 attempts from the rematch handoff onward. The reviewed 540×360 screenshot shows the new transport, two alive, the countdown, jump and pause controls and the national radar.
- This is a short loopback functional scenario with a controlled result and simulated network impairments. The real network, server p95 timing and 8–100 client scale matrix remain open.

## Phase 01 · Packaging

- Two independent clean offline builds match byte for byte. With Node 24.24.0, run `npm ci --prefer-offline --no-audit --no-fund`, `npm run preview:offline` and `node tests/production-package.js` in two copies, then compare `dist` with `diff -qr`.
- Both standalone pages pass original production budgets. South is 1,707,786 raw and 1,257,828 gzip bytes, 463 below the existing compressed cap. Training is 1,901,465 raw and 871,129 gzip bytes. The planner is 3,320 gzip bytes.
- Pinned dependency metadata and exact payload reconstruction checks passed. South SHA-256 `5d0f526f7c712606a5f08b90730763dc5796bc32bbdf73752f6579b2cd4b8146`. Training SHA-256 `5768706c177bef4c2e5145312300c88ec346ec2a6761e175de2092240aaa7193`.

All 334 Node tests passed. The rooftop and Downtown reconnect regressions and the four packaged WebGL 2 native/fallback boots passed. The readiness register still reports 16 verified, 13 implemented with acceptance open and one prototype. The release gate remains closed.
