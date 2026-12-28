# Touch controls and startup intro

2026-12-28 · Build fff3925cceb0304d · Parent 8dadfa7f3408c964c3d5b996db5d61efdd04a965 · Node 24.24.0 · Chrome Headless Shell 155.0.8059.79 on Linux.

- Phase 05: Reproduced the original packaged touch-layout failure at all 12 sizes. The inline startup script was omitted by the CSS fixture, leaving the intro above every button. The overlay now starts hidden, and the script activates it after installing its skip, Escape, animation-end and timeout handlers. With the fix, 12 touch layouts, 28 arena layouts, 16 district layouts and 1,296 field layouts passed with zero issues. The latter suites include simulated cutouts and both viewport orientations.
- INTRO_ONLY=1 node tests/brand-intro.js exercises the packaged ident without 3D. Click, Escape, timeout, seen-session suppression and reduced motion passed. The first full intro test timed out delivering the synthetic click while the renderer was starting. The isolated suite keeps the real timeout case and holds the fallback timer for input cases, so the synthetic click cannot falsely fail merely because initialization was slow.
- node tests/field-input.js passed actual offline Sidon gameplay under software WebGL with emulated touch. Confirmed simultaneous movement and Fire aiming, neutral stick, shot consumption, touch cancel, viewport change and independent look-pointer ownership. Reviewed the compact landscape render. Radar, Pause, vitals, movement, action row, Fire and Jump were visible and separated. [Reviewed capture](touch-sidon-fff3925c.jpg). This screenshot is one gameplay sample.
- Phase 02: The lifecycle test entered play and reached the resize/pause loop before Chromium reported a target crash. The tactical planner browser suite reached navigation but exceeded the local 55-second run limit before entering a match. Keep both checks open. Full Chrome launch was rejected by the sandbox for its process singleton socket. The cached Headless Shell executable enabled the suites above.
- 46 selected Node regressions passed. Reproduce with node --test tests/{markup,stick,drop-planner,lobby,device,motion,visuals,arena-motion}.test.js. Browser layouts use CHROME pointing at the Headless Shell executable and tests/{touch-layout,arena-layout,district-layout,field-layout}.js after npm run preview:offline. Set OUT to a writable directory for gameplay captures.
- Real MacBook, iPhone Safari and lower-end Android checks are still due, including lifecycle, safe areas, sustained graphics, allocations and listening. Software layout and gameplay results qualify only this test environment.

## Packaging

The working build and one independent offline npm ci installation matched all seven artifacts byte for byte. Both passed production-package.js. Training was 1,895,147 bytes raw and 869,352 gzip. South was 1,707,178 bytes raw and 1,258,167 gzip, leaving 124 bytes under the existing integer cap. The second independent installation completed, but its Vite build process was killed on repeated attempts. The runner config loader also failed in the existing physics plugin. Retain Phase 01 evidence on its previously qualified build until a second clean rebuild passes for this candidate.

SHA-256
ff1a9c0967910bc9d7a6f3784f066a31465118c983a94c73de175b19403ff97b  dist/index.html
1279831f83b3fc5dcc5fabee31f922c9d05dbf8e168f61768810bf0652c26a22  dist/game.html
a0e12c451b0aa14c0be775f49c7844513b43a5bd7ee49094bb7c1ebc3e3e9e8a  dist/Lebanon-Training.html
e8c49f804dd7dd602abf9d678a398ea865060f40f6d2d359ab950478e12b0985  dist/Lebanon-South.html
f481295874eb8fd4b584c68ff73af772b2e82caf55ca2bc9ace4559f78bf39fb  dist/south.bin
3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107  dist/lebanon.bin
57c848f4522ee7eaff0908c535417b7bc845a7e6c791b4ca9127ba9b33766804  dist/drop-planner.js
