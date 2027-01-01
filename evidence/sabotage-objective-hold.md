# Sabotage objective controls

Build `e1dd10432e450339` starts from `dc6be82c4ee950d3ff6dd8fc03e41d266b4dbe30` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The parent advanced a Rooftops plant from five to seven ticks after the primary mouse button was released while the secondary button remained held. A primary release now resets progress on the next simulation tick. A fresh primary press can resume the action while the secondary button is still held. This works for mouse and emulated pen. Touch cancellation also ends the hold.

With Plant or Defuse focused, Space and Enter now hold the action until key release or focus loss. Completing the action moves focus to the round status before its button disappears. The existing E key and controller A binding keep their previous behavior. The offline controller route in the packaged test now starts with a neutral sample to match the game's controller initialization.

## Browser verification

Chromium 143.0.7499.0 passed the objective regression on software WebGL 2 and WebGPU. The test stages the player at the site, disables bot steering in the fixture, and steps the real round simulation. Both runs passed chord release and recontact, focused Space and Enter, blur, touch cancellation, a 60-tick plant, a 100-tick defuse and focus return after each completion. Both 568 × 320 captures were reviewed for the focus ring and the legibility of the objective progress and fuse timer.

The packaged offline match passed the controller route, interrupted touch hold, keyboard plant, fuse, side swap and first-to-four result. It finished 1–4. The test captures the initial planting frame before resuming so screenshot latency cannot finish the hold. Two browsers in a loopback room showed opposite roles, the server's round result and the start of round two. The browser test records the brief result transition before taking captures. A separate loopback HTTP test confirmed player A's plant, a 499-tick remaining fuse, player B's defuse and the next round on the authority.

The parallel Node suite passed 464 tests. Its connected-worker completion case exceeded the 30-second limit under concurrent load. All four worker recovery tests passed in isolation with the original limits, including connected-worker completion in 17.9 seconds.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,976,069 | 895,170 | `3fc8dfd244d13dbbc8311ddc412412dcf26d65b31f6d418d6d6d331a617783ef` |
| South | 1,737,352 | 1,274,303 | `2d95434ae38138d1d76dd2f2e324c494736ffccc199b01462fa629bc4c5fa22b` |

An independent pinned install and build matched the entire `dist` tree byte for byte. Package integrity and the checked-in 3.5 MiB raw and 1.5 MiB gzip budgets passed. South exceeds the original 1.2 MiB ceiling by 16,012 bytes. Both physics soaks completed 72,000 ticks.

## Reproduce

Use Node 24.24.0 and Chromium. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU. Copy `tests/sabotage-hold-browser.js` into a checkout of `dc6be82` and run it on WebGL 2 to reproduce the release failure.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
node --test tests/worker-recovery.test.js
npm run soak
export OUT=/tmp/last961-sabotage-hold
mkdir -p "$OUT"
GPU=0 node tests/sabotage-hold-browser.js
GPU=1 node tests/sabotage-hold-browser.js
node tests/sabotage-browser.js
node tests/sabotage-browser.js --rooms
node tests/sabotage-http.js
npm run readiness
```

Phase 05 remains open for physical input evidence. Exercise objective holds with a physical mouse and pen, touch cancellation on phones, and focus return with assistive technology.
