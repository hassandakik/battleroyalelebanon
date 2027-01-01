# Keep Rooftops click aim until the next command

Build `f6872885c119d379` starts from `1723c89db9c55441fad34f162b97ee7c6155b37c` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

A quick canvas click can begin and end between simulation ticks or room polls. If the cursor then moves, the queued shot now uses the click position. Hover aim resumes on the following command. A quick Fire-button activation preserves its auto-aim. Holds still use live aim, and cancellation or a control reset clears a pending shot.

The deterministic fixture uses the actual arena camera and aim routine. After a left click followed by hover on the right, the parent aimed at `1.5646998822877325` radians. The corrected command aims at `-1.5646998822877325` radians and the next command uses the new hover position. The fixture also exercises pointer and keyboard activation of Fire, held tracking, the J shortcut, cancellation and clearing.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,493 | 866,881 | `24eba7e5280253f0f51428debc84546214751e81bbd50992cdee763b9f76c223` |
| South | 1,701,785 | 1,250,320 | `098c3d1a4a0a902588e6387c802141eaef4600fcbc5178ef9202f46b9ff2a66c` |

Both packages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and integrity checks. South has 7,971 gzip bytes of headroom. An independent installation with the pinned lockfile produced an identical `dist` directory with `diff -qr`.

All 352 local tests passed. The two deterministic physics soak passes completed 72,000 ticks each.

The packaged Rooftops input check passed in Chromium 143.0.7499.0 on SwiftShader WebGL 2 and WebGPU. It exercised canvas taps, reload, two fingers, cancellation, freeze and resume, orientation changes and mouse chords. The portrait and landscape captures show the rendered arena, shot traces, ammunition and touch controls. The deterministic fixture verifies the click angle. The browser checks use software graphics and simulated touch.

## Reproduction

Use Node 24.24.0. Set `CHROME` to Chromium. For software WebGPU set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-rooftops-click
mkdir -p "$OUT"
GPU=0 node tests/arena-input.js
GPU=1 node tests/arena-input.js
npm run readiness
```

Copy the candidate `tests/practice.test.js` into a checkout of the parent. Run `node --test --test-name-pattern='Rooftops buffered shots' tests/practice.test.js` to reproduce the yaw mismatch.

Phase 05 remains open for physical keyboard, mouse, touch and safe-area acceptance.
