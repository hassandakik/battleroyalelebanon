# Native Fire and rooftop Chute controls

2026-12-29. Based on live main `09868bd757e047a71e1f341be10d3a51f87979e7`, with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Candidate build `14e9d0e9beeda5fd`.

The visible Fire buttons in the field and rooftop modes now accept native Enter, Space and pointerless activation. Rooftop Chute uses the same activation path while airborne. Pointer and touch controls still queue on press. The subsequent click does not queue another action. The shared button handler suppresses Enter auto-repeat on Fire, Chute and the existing field Jump control. Field Fire requires an active player outside a vehicle, aircraft or parachute descent, with the inventory closed. The vehicle Brake keeps its existing held touch and Space behavior.

## Reproduce the packaged checks

```sh
npm run preview:offline
node tests/release.js
node tests/production-package.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
node tests/keyboard-fire.js
node tests/keyboard-fire.js --rooftop
node tests/field-input.js
node tests/arena-input.js
JUMP_KEY=Enter node tests/flight-browser.js
node --test --test-concurrency=1 tests/*.test.js
```

The exact parent packages both showed 24 rounds after activating the keyboard-focused Fire button with Enter. On the candidate, Sidon and rooftop Fire passed exact round counts for Enter, Space, pointerless click and touch. A repeated Enter and a browser chord spent zero rounds. The pointerless click simulates the activation path used by assistive tools.

The rooftop Royale check observed Enter opening the chute at 26 m with 24 rounds still available. The first test attempt observed gliding too late to distinguish manual deployment. The final test observes the first displayed gliding frame, keeping the above-11-m requirement. The existing Sidon transport regression opened the field chute using Enter at 127 m and passed pause.

The rooftop input suite passed reload, simultaneous touch, pointer cancellation, orientation, freeze recovery and mouse chords. The first concurrent field run depleted its magazine during the held input setup. The rotation assertion saw it refill from zero to 24 and treated that as a shot. The revised field check counts magazine and reserve rounds together, requiring zero rounds spent during the same cancellation, interruption and rotation checks. One concurrent retry timed out during startup. With the other Chromium cases finished, the revised Sidon test passed two-thumb aim, cancellation, rotation and independent look under WebGL 2.

Reviewed both 720 × 430 software WebGL 2 captures in Chromium 143.0.7499.0. Sidon and the rooftop both show the Fire focus ring with 22 rounds after the two key presses. The rings remain visible beside Jump and Reload respectively. The captures were `keyboard-fire-field-false.jpg` (SHA-256 `d298092036fed9a7416781eb5cfcd1f0c96f87a7867a8f0599e95322ea28180f`) and `keyboard-fire-rooftop-false.jpg` (SHA-256 `ae59b7f49552c3b84bec71e9966f0bf1c529b2dde30612698e1acd027cc70393`).

The same Sidon Fire test passed software WebGPU when given the 120-second local startup allowance already used by the flight browser test. Both runs using Playwright's 30-second default timed out waiting for Start. Reproduce with `GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/keyboard-fire.js`. The renderer assertion verified WebGPU. Reviewed the focused control in `keyboard-fire-field-true.jpg` (SHA-256 `308fc570722887a198ff2010ea0703c677de84a6a4fe0d6b2c0859ed88a6f859`).

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,903,011 | 871,805 |
| South | 1,708,244 | 1,258,180 |
| Web lobby | 30,551 | 11,788 |

The release inspector and package checks passed using Node 24.24.0. South has 111 bytes of headroom at the original gzip cap. Training SHA-256 is `dc0baabddf440c539523c72096d09b1b6793344def637bf9d7dab7c60c65a250`. South SHA-256 is `54ad96380a6830c1d1938d71c3087faed2af08df27c2fcc8e8a14d01efd441de`.

All 342 serial Node tests passed. The readiness check reported 16 verified entries and the release gate rejected the candidate as expected.

Phase 05 remains open. Verify Tab order, keyboard and assistive activation, pointer capture, safe areas, rotation and pause recovery on the physical device matrix in PRODUCTION.md. The browser ran on a software adapter with emulated touch. No FPS or mobile hardware qualification was attempted.
