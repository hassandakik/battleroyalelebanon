# Field movement with focused controls

2026-12-29. Phase 05 candidate `fc90586fd7a3b582` starts from `da2424e3f47f27828b0aac354e796fd8072815f9`, with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry.

Sidon now accepts movement keys while an action button has visible keyboard focus. Space still activates the focused button and queues a field jump when gameplay owns the key. The control gate still blocks movement while the bag is open or play is inactive.

The new input test failed on the parent because the sampled movement and sprint were both zero with a focused button. The exact parent offline package also failed to move with D while Fire held visible focus. The packaged browser test observes displacement through the north-up minimap and checks that focus stays visible. It also moves back with A while Jump has focus and checks that movement spends zero rounds.

## Reproduction

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
node tests/keyboard-fire.js
node tests/keyboard-fire.js --rooftop
JUMP_KEY=Enter node tests/flight-browser.js
node tests/field-input.js
GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/keyboard-fire.js
ALL_SIZES=1 node tests/field-layout.js
node tests/touch-layout.js
node tests/packed-browser.js
```

To reproduce the parent failure, build `da2424e` in a separate checkout and run the candidate `tests/keyboard-fire.js` while that checkout is the working directory.

## Software browser review

Both Sidon and Rooftop passed native Fire activation, including exact ammunition checks for Enter, Space, pointerless click and touch. The tests also checked repeat suppression, browser shortcuts and secondary pointer presses. Rooftop opened the chute with Enter at 26 m. Reviewed the 720 × 430 software WebGL 2 captures in Chromium 143.0.7499.0. Both Fire focus outlines are visible and both HUDs report 22 rounds after the two keyboard activations. `keyboard-fire-field-false.jpg` SHA-256 is `4b1feafec47fc78c433e16ad82b7a117375c736e93f13bbfce83514f1591a06f`. `keyboard-fire-rooftop-false.jpg` SHA-256 is `7835b942402f6fcba595c24c6dff6c2854958a190f0c37023101fdd707e32424`.

The Sidon transport check opened the chute with Enter at 131 m and passed touch orbit and pause. The separate two-thumb Sidon test passed aim, pointer cancellation, rotation and independent look. Reviewed its 360 × 640 portrait capture after rotation. Fire, Jump and the action row remain accessible with the movement pad centered. `field-rotation-false.jpg` SHA-256 is `86d5e66471b317a7aefacdcfd6066b12b0a99bc5785aa1af4ed5d91d816abd99`.

Software WebGPU also passed Sidon movement and native Fire activation. Its reviewed capture shows the same visible Fire focus and ammunition count. `keyboard-fire-field-true.jpg` SHA-256 is `91d030998e7514a97f5486065b1740fc56df76cc24205b1d88703af6de74f71e`. All 3,888 simulated field layouts and 36 touch layout variants passed, including the simulated cutouts and all three control sizes. Training and South both opened offline with native and fallback decoding. All four cases reported the pinned browser physics digest and issued zero external requests.

## Phase 01 package checks

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,891,658 | 863,429 |
| South | 1,694,732 | 1,247,949 |
| Web lobby | 30,551 | 11,790 |

The release inspector and standalone budget checks passed on Node 24.24.0. A second checkout with a clean pinned install produced an identical `dist` tree. South retained 10,342 bytes of gzip headroom. The Training SHA-256 is `f7ca1795913960d681524b9cb95387a77eb2e533d4ab3c645a0cde077e4b1dd8`. The South SHA-256 is `b76281bb8750d18883999a7de449e418c1a49e90ab6eee85e84aaaa38408a94e`.

## Local suite and remaining acceptance

The first serial suite reported 342 passes and one failed file after an intermittent V8 `(location_) != nullptr` crash in `tests/worker-recovery.test.js`. The exact parent's isolated run reproduced the same native crash. All three checks in that file passed when isolated on the candidate. All 343 tests passed on the full serial retry after the browser jobs ended. The readiness register reported 16 verified phases and rejected the release gate.

Phase 05 remains implemented with acceptance open. Check keyboard and assistive activation, physical touch, safe areas, rotation, pointer denial and focus order on the iPhone Safari, Android Chrome and desktop GPU matrix in PRODUCTION.md. Local Chromium results use a software graphics adapter and emulated touch.
