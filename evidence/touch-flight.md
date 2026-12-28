# Touch, transport, live FFA and mission progress

2026-12-28 · Build 2441f99ab4ee5ba4 · Linux Node 24.24.0, Chrome Headless Shell 155.0.8059.79 with software WebGL 2, not physical hardware.

Source base 04756ffc5ec05d904c16d457abde8e679ab58746. During testing main advanced one commit to 8a0fe9cdc93ac790d0cf618138ba260a13b4f1ee (deployment-only, GitHub compare: zero changed files, ahead 1 behind 0). Required Windows integration 2b98a322ec24a8b213b3e9b1acf1e61f70517647 remains in history.

## Implementation and software checks
- Touch layout: persistent Compact/Standard/Large sizing and Standard/Strong contrast. Large uses ordinary sizes on smaller screens. Old preferences fall back to Standard. No change to input ownership or safety insets. Final packaged CSS tests passed 36 touch, 84 arena and 3,888 field layouts (all three sizes, simulated cutouts, orientations and HUD combinations), zero failures.
- Actual offline Sidon: two simultaneous thumbs, Fire drag, cancellation, viewport rotation, independent look, ammunition change and saved Compact/Strong settings passed. [Reviewed compact frame](touch-2441f99a.jpg). Visible controls are distinct and usable in this sample; not evidence of physical ergonomics.
- Transport: two batched original window/stripe groups within the existing mesh/triangle caps; aircraft orbit via input yaw, manual/forced departure unchanged. New propeller/wind/chute sounds stop on pause/mute; no replay on resume/unmute. Gunfire attenuation includes vertical separation. Unit tests check exact orbit radius, disposal, cue ownership, and retraction.
- Actual offline Sidon packaged flight: touch orbit, manual jump, chute, loop start/stop and pause all passed. Initial visual review caught the canopy obstructing the camera. Extended the third-person chase arm at altitude and limited downward pitch while the deployed chute is above the player. The arm eases back at touchdown and retains obstruction sweep. Rebuilt and retested; [reviewed aircraft orbit](aircraft-orbit-2441f99a.jpg) and [reviewed parachute](chute-2441f99a.jpg) show the aircraft, canopy, operator and town. The ammunition HUD partly overlays the canopy, not the landing approach. Scenery and aircraft still use stylized low-poly geometry; not a complete graphics polish or human listening review.
- Public unranked rooftop FFA now admits only a zero-score bot seat; never transfers another score, never joins ranked/private or at the existing time gate, and closes admission when any player reaches ten of twelve. Arena feature unit tests, loopback HTTP same-round admission and real local two-browser FFA admission passed. Existing Control HTTP score and isolation checks also passed.
- Authenticated daily missions and cosmetic meters show server-owned XP/win/count progress and completed/unlocked labels. Independent lobby at 1280x720, 390x844 and 844x390 passed authentic guest sign-in, profile meters, scrolling/overflow and no eager graphics/physics downloads. LOBBY_ONLY=1 tests the front screen only; room navigation not requalified by that suite.
- Full sequential Node suite: 315 passed, zero failures. The last camera/audio adjustments landed while the suite was running; reran the affected drop-look, visuals and flight-audio tests (21 passed), then the new camera geometry regression (flight-audio file: two passed). No false claim of a fresh 316-test all-suite run. Shared flight HTTP manual exit, national route and forced deadline also passed on the unchanged authority source.
- Packaged Training and South boot and enter play in four browser scenarios (native and legacy decompression fallbacks); exact reduced WASM fingerprint 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc observed, no page errors/network requests, South progress monotonic (50 updates each). Software WebGL path only.

## Packaging
The first candidate builds were killed by memory pressure; moved Binaryen into a short-lived child and substituted digest-bearing payload markers after minification. Both exact embedded payloads and the pinned reduced-WASM digest are verified by the existing release checker. A concurrent trial was still killed; isolated retry and both independent clean offline installs/builds passed, with byte-exact comparison of both HTML pages, the standalone pair, South/national map, planner and all bundled assets.

BRL8 uses five shared adaptive symbol priors and a raw checksummed entropy payload, avoiding redundant gzip wrapping. BRL7 encoded 593,234 bytes; BRL8 592,085; both decoded the complete 1,136,977-byte original South map exactly (the full old codec read from parent). Legacy BRL3–7 and raw/wrapped dispatch remain supported. Damage/truncation tests remain in place. The South physics pack uses a longer LZMA nice length, exact same bytes after decode. No map data, authority movement rules, dependencies or thresholds changed.

- Training 1,897,914 raw / 870,122 gzip; South 1,707,297 raw / 1,257,510 gzip (781 bytes under original 1,258,291 integer cap), lobby 21,771 raw / 8,572 gzip, web planner 7,385 raw / 3,280 gzip. All original limits pass; South headroom still small.
- Both clean installs used npm ci --offline --no-audit --no-fund; sequential npm run preview:offline with NODE_OPTIONS=--max-old-space-size=768; node tests/production-package.js checked age-pinned dependencies, exact reconstruction, map integrity, notices and size. Compared all paths with cmp and diff -qr dist/assets.

SHA-256:
b81bbdd402ef0cb9088f1885a74820161bcce8e0ee6eaf00af30553fc59bddc8  dist/index.html
0f0c9221ec49b55179eb5ca97fcffbeed494e11ded6b1cbae566145627771596  dist/game.html
d8e5376137d7b5fd6363bb233d7a2a81ec871308110eff9b814809f51f11b493  dist/Lebanon-Training.html
f5fa7f1e65097edfef3c12a423e383ba59f3c8acb5f0ac2c9bdacf97454c25b7  dist/Lebanon-South.html
f481295874eb8fd4b584c68ff73af772b2e82caf55ca2bc9ace4559f78bf39fb  dist/south.bin
3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107  dist/lebanon.bin
57c848f4522ee7eaff0908c535417b7bc845a7e6c791b4ca9127ba9b33766804  dist/drop-planner.js

Reproduce locally with a valid CHROME executable, writable TMPDIR and OUT:
```sh
npm ci --offline
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
node tests/flight-browser.js
node tests/transport-http.js
node tests/packed-browser.js
node tests/arena-features-http.js
MODE=FFA node tests/arena-features-browser.js
node tests/field-input.js
LOBBY_ONLY=1 node tests/lobby-browser.js
node tests/touch-layout.js
node tests/arena-layout.js
ALL_SIZES=1 node tests/field-layout.js
```

## Open work and limits
This pass touches all seven requested development batches but does not finish them. Still implement slide/sprint animation and shared authority; cabin/exit animation and fuller landing transitions; original higher-detail landmarks, interiors, rigs, materials and performance improvements; inventory weapon variety and combat effects; district/national final-elimination replay, fair squad knock/revive, additional objective mode; cross-device account recovery and richer friend presence/invitations. Continue full screen-to-match/recovery and mixed-load tests, physical device input/lifecycle, graphics memory/FPS/thermal budgets, listening and security review. No host CI, new deployment, paid resources, external assets or physical claims from this run. No phase count change: 16 original phases retain documented scoped verification; 13 implemented/open, 30 prototype.
