# Automatic graphics respond to recurring slow frames

2026-12-30. Phase 04 software checks and Phase 01 package checks for build `519b45333b5eef01`. Started from live main `a186e03a6f58d540844166850875e6649c0b87ce` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Auto now responds when the frame-interval p95 exceeds 40 ms, even if average FPS stays high. Each 1.5-second window just counts intervals over 20 ms and 40 ms. It keeps no history to sort. An isolated stall in a typical full window does not lower quality. Restoration takes three consecutive windows with average FPS of at least 55 and p95 of at most 20 ms. The existing 30 FPS downgrade, scale floor and tier ceiling remain in force. The 55 FPS feedback rule is separate from the physical-device acceptance thresholds.

The field starts a new measurement window on entry and on graphics reconfiguration. Rooftop starts a new window on play or resume and excludes static screens and replays. Manual presets bypass the adaptation.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/captures
node tests/adaptive-browser.js
node tests/adaptive-browser.js --arena
node tests/adaptive-browser.js --manual
node tests/lifecycle.js
node tests/packed-browser.js
VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json GPU=1 node tests/adaptive-browser.js
```

Use a writable capture directory and the SwiftShader ICD that accompanies the Chromium binary. The fixture opens the packaged game in Chromium 143 with software rendering and injects only the timestamps. One 54 ms frame for each nine 12 ms frames produces a 60 FPS reading at the first gate. The exact parent held canvas width at 360 px, failing the 324 px assertion. To reproduce that failure, run the unchanged fixture with the parent's independently built offline artifact. A 10% reduction on each dimension corresponds to a nominal 19% reduction in rendering pixels. The fixture measures resize behavior with simulated timing. Actual FPS gains still need measurement.

## Software browser results

| Scenario | Starting width | After recurring stalls | After sustained smooth intervals |
| --- | ---: | ---: | ---: |
| Sidon Auto on WebGL 2 | 360 px | 324 px | 360 px |
| Sidon Auto on WebGPU | 360 px | 324 px | 360 px |
| Rooftop FFA Auto on WebGL 2 | 360 px | 324 px | — |
| Sidon manual Low on WebGL 2 | 360 px | 360 px | — |

An earlier 90-second wait for restoration expired under concurrent rendering and builds. Both paths passed with the longer fixture timeout. The simulation steps, frame-pacing rules and measured widths are the same. The packaged smoke test also reached gameplay through the native and fallback offline decoder paths for both Training and South.

## Software visual and lifecycle checks

Reviewed the decreased-scale Sidon frames from Chromium WebGL 2 and WebGPU. The street, shopfront, operator, radar and touch controls stayed visible without black or missing surfaces in either capture. The aim mark overlaps part of the ammo text in this very short viewport, so it does not qualify compact HUD layout. WebGL 2 also passed 20 scripted resize and suspend cycles with three touch inputs, no duplicate render callback, a partial evidence export, and unsupported startup handling.

| Renderer | Sidon lowered-scale frame SHA-256 |
| --- | --- |
| Software WebGL 2 | `70a1de4024104b52f89ddf6be0cfd9d3e9fe4b1836a34ce6ac4e17773f70a4c7` |
| Software WebGPU | `8dd495418ca2b8e923aabf548d06e4d46ebfafb97db168e64e33d178ad60d728` |

## Local suite

All 346 serial Node tests passed on the final code, including all 13 targeted runtime and lobby checks. The first run exposed a compatibility regression in the controller's numeric FPS input. The final code retains that input and passes the optional stall data separately. The release readiness command still blocks release as expected.

## Package checks

The working tree and a separate checkout with an independent clean install produced identical output across the entire `dist` directory using Node 24.24.0. The production package inspector passed the original 3.5 MiB raw and 1.2 MiB gzip limits.

| Standalone page | Bytes raw | Bytes gzip | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,892,273 | 863,683 | `0ca987325eb0935a98d990e771234c28d0e5bfc1613dfa4e6bef3378a65c6004` |
| South | 1,694,954 | 1,248,130 | `46c005f4374abce6ed8af8480be4c942c35bcc8add98a76756e290237989a3f1` |

South has 10,161 gzip bytes of headroom. The acceptance register remains at 16 verified phases. Phase 04 still requires physical iPhone Safari, lower-end Android Chrome and GPU-backed desktop measurements for sustained graphics budgets, recovery, thermal behavior, memory and resize or shader stalls. Use the recorded production thresholds and the 20-minute Endurance route.

Next software work is to separate the compact touch HUD aim mark and ammo text in short landscape viewports, then compare the adjusted layout during aim, firing and reload.
