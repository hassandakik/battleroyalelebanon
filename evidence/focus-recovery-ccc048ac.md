# Focus and graphics recovery
2026-12-28 · Build ccc048ac0e383cb5 · Node 24.24.0 · Chromium Headless Shell 155.0.8059.79

Development started from 26855370a007e58a8e91382cbdb1ab6ffdace253. Main advanced through 597db4f9b2e3f657f4c6ea189ca308d6d69c1bb0 and f72bb8d05828f6ad06aa8c26e7d2a8c1952e0886 during testing. Reconstructed and matched its exact tree before integrating, preserving the shader warmup, lobby design, voice lifecycle, session limits, static lobby prefetch and hardware report. The merged quality-switch test keeps the upstream wait for settled scenery and adds captured comparisons. The live branch included Windows integration 2b98a322ec24a8b213b3e9b1acf1e61f70517647. The M2 report in PROGRESS.md stays with the earlier work. It records 51.7 FPS and p95 33.4 ms on battery in Low Power Mode, with physical iPhone and Android still outstanding.

## Phase 01 · Build verification

- Two independent clean offline builds match seven artifacts and all assets byte for byte.
- Both standalone pages pass original production budgets.
- Pinned dependency and exact payload reconstruction checks passed.

Exported the staged source twice with `git checkout-index --all --prefix=/absolute/clean-directory/`. In each export, ran `npm ci --offline --no-audit --no-fund`, `NODE_OPTIONS=--max-old-space-size=768 npm run preview:offline`, and `node tests/production-package.js`. Compared each complete `dist` directory with the working build using `diff -qr`. The first attempt at the second clean build of intermediate build 814f2117894ec64b was killed during a concurrent test run. Both final builds passed sequentially. The prior Relay report remains available under its original build. Its reference in the acceptance register caused readiness to fail because the report did not contain the required Phase 01 heading and literal check statements. This report satisfies the existing checker.

| Artifact | Raw bytes | Gzip bytes |
|---|---:|---:|
| Training | 1,899,383 | 870,613 |
| South | 1,707,888 | 1,257,904 |
| Independent lobby | 29,658 | 11,384 |
| Web planner | 7,385 | 3,280 |

South retained 387 bytes below the original 1,258,291-byte limit. Map binaries matched their previous release hashes.

```
69170f932dc906a4036380376af4e5d8a23dc97fbfe3adff79b680149ee3d842  dist/index.html
dfe94b2ffce17798f6620060fd9bb4dee911ce5cd89fc0f76af2b19c36e4aad3  dist/game.html
7bd239b9c6a767e6e30433975560b56e597a98ebca3eea6fb9afeb2cadaa38ff  dist/Lebanon-Training.html
77b32a77fcb247ed74ae97e558c5040d911090e70162d1db0588e66693829e21  dist/Lebanon-South.html
f481295874eb8fd4b584c68ff73af772b2e82caf55ca2bc9ace4559f78bf39fb  dist/south.bin
3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107  dist/lebanon.bin
57c848f4522ee7eaff0908c535417b7bc845a7e6c791b4ca9127ba9b33766804  dist/drop-planner.js
```

## Phases 02–05 · Play and recovery checks

- Reproduced a rooftop focus-loss bug using build 87ff50cccba14240 and the updated arena input test. Losing focus stopped the held controls but left the match and audio running. Field and rooftop play now share a suspension handler. Rooftop pause exposes and focuses the correct resume control. Online room simulation keeps running on the server, including when a new round arrives while the tab is hidden. Repeated keydown events cannot reacquire movement, fire or deployment after a suspension. Unreleased taps are dropped when pointer capture is canceled.
- Graphics recovery only offers the alternate backend if WebGPU is available and the failed scene was not already on WebGL 2. The WebGL loss fixture used the browser's `WEBGL_lose_context` extension, reached Reload, rebuilt one playable scene, retained selected keyboard controls and paused again.
- The local browser exercised simultaneous touch inputs, real event delivery and software WebGL drawing. Twenty resize and suspend/resume event cycles per renderer returned to a visible scene with one frame loop and silenced audio. A denied WebGPU adapter fell back to one working WebGL canvas. Unavailable graphics returned to Reload. The loopback room test destroyed its own WebGPU device or WebGL context, restarted a playable rooftop battle and confirmed voice was off. The standalone qualify check exercised denied pointer lock, settings reset, export, actual context loss and reload. The Chrome downloader canceled with a noncanonical temporary directory containing a parent segment. A minimal Blob download reproduced it. The same game and tests passed with the canonical absolute temporary path. Build 1ed95e49657a96a1’s qualifying export reported 5.7 FPS and p95 699.9 ms over 1.75 seconds with software WebGL during the local test run. The sample checks report generation. It cannot satisfy the physical performance gate.
- FFA browser test passed the actual reload, two-finger move/fire, touch cancellation, blur-driven pause, keyboard focus and explicit resume. A synthetic stale key repeat during resumed play did not fire. A fresh keypress fired normally. The field input and trigger recovery scripts also passed. Reviewed the packaged 568×320 rooftop frame during reload. The map, round info, movement pad, fire button and reload state were distinct and readable in that software capture.
- All 329 sequential Node tests and 13 browser runs passed on build 1ed95e49657a96a1 before the second integration. The combined ccc048ac0e383cb5 build has byte-identical gameplay JavaScript and CSS. The second integration updated the lobby and package fingerprint. The loopback lobby and arena HTTP tests passed. The browser checks included Relay and live joining in two contexts, the independent lobby at three viewport sizes, and the four packaged Training/South native and legacy offline boots with the original reduced Rapier digest. The normal simulation and cached browser physics facade each passed two deterministic 72,000-tick soaks. This supplements Phase 03's earlier evidence. The change does not alter authority physics, national map data or game rules.

```sh
node --test --test-concurrency=1 tests/*.test.js
npm run soak
POSE_CACHE=1 npm run soak
# CHROME must point to the browser executable. Use a canonical absolute TMPDIR.
node tests/qualify.js
node tests/lifecycle.js
node tests/device-loss.js
# Point VK_ICD_FILENAMES to the local SwiftShader ICD manifest for software WebGPU.
GPU=1 node tests/lifecycle.js
GPU=1 node tests/device-loss.js
node tests/arena-input.js
node tests/field-input.js
node tests/trigger-recovery.js
node tests/lobby-http.js
node tests/arena-features-http.js
MODE=Relay node tests/arena-features-browser.js
LOBBY_ONLY=1 node tests/lobby-browser.js
node tests/packed-browser.js
```

## Final candidate retests · ccc048ac0e383cb5

The final browser package checks exercised browser graphics-loss and focus paths under software rendering. The WebGL loss/export check produced 6.99 FPS and p95 633.3 ms in a 1.57-second software sample. All 25 targeted Node tests passed. The final build also passed seven browser runs (static prefetch, WebGL qualification, lifecycle on both renderers, rooftop input, four offline boots within one run, and the independent lobby) plus loopback lobby HTTP. The plain static `npm run build` lobby was 11,437 bytes gzip and passed the slow loopback `tests/lobby-prefetch.js` check. The preserved background download was reused once and the Data Saver case did not prefetch. Navigation took 2,983 ms with the warmed engine versus 6,271 ms without it in that test fixture. These are loopback timings.

Reproduce the final check with:
```sh
node --test --test-concurrency=1 tests/lobby.test.js tests/runtime.test.js tests/arena-features.test.js tests/session-limits.test.js tests/voice-close.test.js
# After the offline checks above, use a separate clean export for the static prefetch check.
npm run build
node tests/lobby-prefetch.js
```

## Phase 06 · Software-rendered quality comparison

On build 1ed95e49657a96a1 in the standalone Downtown scene, the Linux Chromium software runs on both backends switched from Low to High and Medium, then restored the original Low pixels exactly after each change. The visible palm shadow appears at High and Medium and disappears on Low. Reviewed the crop for stable building edges, palm contact and readability. The sample does not cover all time presets, separate AO settings or hardware timing.

Run `OUT=/absolute/capture-directory node tests/quality-switch.js`, then repeat with `GPU=1` and the software Vulkan ICD setting from above. The capture directory must exist. SHA-256 of the High and initial/restored Low crops:

| Software path | High | Low, before and after both switches |
|---|---|---|
| WebGL 2 | `b5edeef6920937fd9f241362092d546d98aefe606e0fdbd70cb1922f2f2d02ee` | `2424aecb0acd1b5d6838ae1a696c28165e57a21ca852a3e59c621ce5335ebcf6` |
| WebGPU | `55a385c00fd78d80c0533759c507475bc667ed06782837ba489f12c78596aa88` | `c35aca8f2dece7051b7315b013dd6299ae1f8d855b8f01f4e4dd6fa50883dd7b` |

The software environment has no physical iPhone, Android or GPU-backed desktop. Hardware lifecycle, frame timing, texture allocation and human review remain open. Physical gate thresholds and the release gate are unchanged.
