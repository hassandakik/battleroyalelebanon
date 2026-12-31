# Clear district overlays when graphics fail

Phase 02 supplement for build `ef6d5ba4a20d83f5`. Parent `1251e6d42c862ff98a20250c15e19d50ac846da5` includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Chromium software WebGL 2 reproduced both failures on the parent. Losing the context in a Sidon room left both the lobby and Play online visible after the room client shut down. Losing the context with the Tactical Map open in an offline Sidon round left that modal visible over Reload. The new recovery path hides the district room controls and resume button and closes the Tactical Map before focusing Reload. M cannot reopen the map from the recovery menu.

In the software WebGL 2 checks, both Sidon recovery screens were reviewed with Reload unobstructed. The room microphone test used a synthetic stream and verified that its existing audio track stopped on loss. Enter on Reload restored a single playable WebGL 2 canvas, with the microphone off.

The software WebGPU district and Tactical Map cases automatically reloaded into one WebGL 2 canvas. The existing rooftop context-loss case also passed on both renderers. The normal planner regression exercised touch and keyboard waypoints, pause, resume and clearing in Downtown, connected South and a local online national round.

## Package limits

Two separate lockfile installs reproduced identical `dist` bytes. Both offline packages meet 3.5 MiB raw and 1.2 MiB gzip. South retains 8,346 gzip bytes. The separate web planner remains 3,320 gzip bytes.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,033 | 866,280 | `cce6c3125a28046f09282e485be8d6910573c6b42b584822a4d48f8454e89d12` |
| South | 1,701,106 | 1,249,945 | `fe69e220cd20e715c6ecfb4c8794b62ac34cb21e2c0e5d26f559a83f9f3c9e1e` |

All 349 Node tests and both 72,000-tick physics soak passes succeeded. The release gate remains closed at 16 verified phases.

## Reproduce

Use Node 24 and Chromium 143.0.7499.0 with SwiftShader. Set CHROME to the executable and VK_ICD_FILENAMES to the software Vulkan manifest. Set OUT to an existing screenshot directory. The browser tests start a local in-memory room server. To reproduce the parent failures, run the two WebGL 2 district cases with TRAINING_PAGE set to the parent's packaged Training HTML.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  node tests/device-loss.js --district
  node tests/device-loss.js --planner
  node tests/device-loss.js
done
node tests/drop-planner-browser.js
npm run readiness
```

Tab suspension, graphics recovery and display changes still need the documented physical desktop and mobile matrix. Include the district room, active HUD and open Tactical Map, as well as the offline menu.
