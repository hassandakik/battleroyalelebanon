# Deployment UI, personal planner and touch input
2026-12-28 · Linux Node 24.24.0 · build 2fcbd3ce71feda1f · parent 95fddc0acc93ad360696c814a31f142d61d0798a. Windows integration ancestry checked. National map, previous aircraft and Claude M2 qualification evidence retained.

## Implemented
- The independent lobby now offers four scope shortcuts, preserves arena mode while switching maps, restores validated area/difficulty/squad/arena choices locally, shows actual selected mode objectives, and launches FFA as solo. Presence remains genuine server membership; offline remains available with no engine download on the first page. No imported assets or dependencies.
- The optional local web planner reuses public map projections, roads, zone, flight and existing squad markers; personal waypoints remain local, not sent as server commands. Web and room HTTP pages serve the single module; downloadable standalone pages intentionally have no external dependency. Map snapshots are not live: the offline menu pauses simulation, online time keeps advancing. No automatic flight jump or undisclosed opponent information.
- Both arena and field thumb sticks share a continuous radial dead zone and unit-circle saturation. Field sprint has hysteresis (enter >0.94, release <=0.82); pointer-up/cancel neutralizes the correct input, inactive movement and jump input ignored. Shared authoritative walk, hit, gear, ring, vehicle and physics behavior unchanged. No physical smoothness or FPS claim.

## Reproduction and measured limits
- `node --test tests/drop-planner.test.js tests/stick.test.js tests/lobby.test.js tests/markup.test.js`: 11 passed. Pure axis/diagonal projection and control tests, valid scope persistence, first-page budget, unique ids.
- `node tests/lobby-http.js`: real loopback host status, room creation/start/leave, planner delivery to both pages, origin rejection, hosted South budget; passed. Lobby 20,418 raw, 8,169 gzip (under 12 KiB); planner 7,385 raw, 3,280 gzip (under 4 KiB). Static web game also has addon. The existing standalone caps 3.5 MiB raw, 1.2 MiB gzip remain unchanged.
- Two clean independent copies: `npm ci --offline --no-audit --no-fund`, `npm run preview:offline`, `node tests/production-package.js`. Seven artifact comparisons with cmp all exact. Working Vite build initially killed, retried isolated successfully. Final build Training raw 1,895,141 / gzip 869,350; South raw 1,707,172 / gzip 1,258,166 (125 bytes headroom).
- Serial full regression on this build: 307 tests passed; one insertion.test.js process stopped with only “test failed”, no proven cause (198.47 s total). Isolated exact-file retry: all six insertion tests passed, 7.70 s, including all 66 starts. 313 distinct test passes across those two runs, not an uninterrupted all-green run. Final production-package check including independent planner cap and hosted South HTTP check passed.
- Browser attempt: `CHROME=/usr/bin/chromium node tests/drop-planner-browser.js` failed before startup; wrapper cannot execute /usr/lib/chromium/chromium. No screenshots, rendered review or hardware result from this run. New actual browser scripts remain pending. Existing touch-layout failure on Claude's M2 is not resolved by these numerical input checks. See CLAUDE_HANDOFF.md for implementation and qualification tasks.
- Standalone data and dependencies unchanged. Artifact SHA-256:
3382aeeedcf1c937ad97ecc47e11cbd73ca9a94a63c01fe05ffad5d0ce997d8d  dist/index.html
b128d303b8a9a4655eccf3fd4a24646ea0d4ea9a2001940b81af1725ca3e26be  dist/game.html
cde461ef25d4420385f09d5045da8325613975a8f69d3b47bc1465349a18ca8e  dist/Lebanon-Training.html
6763d7db9dde1ee0ddd9afba54c68d9c1619ca8778b99a02ae80f333da0d8a1e  dist/Lebanon-South.html
f481295874eb8fd4b584c68ff73af772b2e82caf55ca2bc9ace4559f78bf39fb  dist/south.bin
3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107  dist/lebanon.bin
57c848f4522ee7eaff0908c535417b7bc845a7e6c791b4ca9127ba9b33766804  dist/drop-planner.js
