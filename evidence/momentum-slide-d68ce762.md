# Momentum, sprint slides and smoother stances
2026-12-28 · Build d68ce762be08f19e · Node 24.24.0 · Chrome 159 headless on the Apple M2 GPU (Metal), 8 GB, macOS

Supplemental evidence for Phase 01, Phase 03, Phase 10 and Phase 17. It signs off no phase. Based on main 7058771, with Windows ancestor 2b98a32. Main advanced to 0cc057a (lobby downloads only) during testing; that is **not** part of this build and must be merged and retested before main is updated.

## Changes

- Walking and sprinting accelerate by 1 m/s per 60 Hz tick (first response on the first tick, full sprint after 8 ticks) and carry momentum through jumps with weaker steering in the air. Top speeds stay 4.5 and 8 m/s.
- Crouch while really sprinting starts a 48-tick slide from 10 down to 3 m/s. Walls end it, low ceilings keep the person down, a held sprint stands up again and a jump cancels it. Pushing against a wall does not count as sprinting.
- src/drill.js runs the same rules in the browser and on the room server. The server sends velocity and slide timers with each personal snapshot so a corrected browser continues the same motion, and flags slides to other players.
- Original slide pose and sound. Crouching eases over a few frames; it used to drop the hips 29 cm in one frame. The camera eases between stance heights.
- Terser 5.51.4 (BSD-2-Clause, build only) replaces the default minifier.

## Results

- 340 of 340 Node tests. tests/momentum.test.js covers ramp and stopping distance, air control, slide distance, walls, ceilings, exact replay of 3,000 mixed ticks on both simulations, and that repeated slides or slide jumps never cover more ground than sprinting.
- tests/online.test.js: at 200 ms delay, with and without packet loss, at most three corrections above 5 cm per run and a final position within 5 cm of the server.
- 21 of 21 browser runs on WebGL 2 and WebGPU: slide-browser, play, field-input, lifecycle (both backends), district-battle areas 0, 9 and 100 (both backends), district-online, flight, device-loss, touch-layout, brand-intro, lobby and smoke.
- Two clean `npm ci --offline` installs and builds match the working build byte for byte.

| Package | Gzip | Limit | Before (7058771) |
|---|---:|---:|---:|
| Training | 860,652 | 1,258,291 | |
| South | 1,248,126 | 1,258,291 | 1,258,250 |

![Sprint, slide and recovery](slide-poses-d68ce762.png)

Reproduce: `npm run preview:offline`, `node --test tests/momentum.test.js tests/online.test.js`, `GPU=0 node --import ./tests/hardware.js tests/slide-browser.js` and again with GPU=1.

## Limits

Touch input was emulated. No phone, controller, Safari, frame-time or human feel review was done for this build. Bots do not slide and the rooftop arena keeps its own movement. Prone, leaning, shoulder switching and climbing are not implemented.
