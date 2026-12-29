# Keyboard braking in district vehicles

2026-12-30. Candidate `cb164e95c5c247a6` starts from live `830e6a7f2691d8b1fed4d99282662594e3089f3e` and retains the required Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In the touch layout, holding Enter or Space on Brake engages the brake while throttle remains held. Releasing the key restores throttle. Space still activates another focused HUD button, such as Seat, without braking. The visible Fire and Brake text supplies the accessible name in each mode. Pointer braking remains a hold. A pointerless activation queues a brake step, and clearing input discards any queued step.

The exact parent failed the new browser fixture. The speed rose from 17 to 22 km/h in the first visible update after Enter while holding W. The regression observes that first HUD transition, so reaching zero later from a collision cannot satisfy the braking check. The fixture also requires both keys to hold the car at zero with throttle still engaged, a return to acceleration on release, and continued acceleration when Space is pressed on Seat. The test uses actual keyboard input in software Chromium and emulates touch capability to expose the HUD.

Both WebGL 2 and WebGPU passed in software Chromium 143.0.7499.0. Reviewed the two 720 × 430 captures. Both show a keyboard focus ring around Brake with the driver at 0 km/h and the vehicle at 100% health. The WebGL 2 capture SHA-256 is `d3217e3e4801d441614f0419ec800c18eea7489747d5b942f50bb797c9951381`. The WebGPU capture SHA-256 is `acc4ae893c76ad94ece046457cfd508111d325e0ffc34020660a4d31eaa9b12c`.

Sidon and Rooftop Fire, rooftop chute activation, Downtown touch braking, desktop Space braking, vehicle entry, seat changes, exit and both offline decoders also passed. The first concurrent Rooftop run sampled a missing ammo count before checking the secondary click. The complete Rooftop check passed on rerun.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
node tests/vehicle-brake.js
GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/vehicle-brake.js
node tests/keyboard-fire.js
node tests/keyboard-fire.js --rooftop
node tests/play.js
GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/play.js
node tests/packed-browser.js
```

To repeat the red test, run the candidate `tests/vehicle-brake.js` from the working directory of a separately built parent checkout. To reproduce the package build, run a clean install and build in a second candidate checkout and compare both `dist` directories.

## Package measurements

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,892,069 | 863,560 |
| South | 1,694,786 | 1,247,995 |
| Web lobby | 30,551 | 11,789 |

Both standalone pages passed the original caps and a clean install rebuilt the full `dist` directory byte-for-byte. South retains 10,296 gzip bytes of headroom. Training SHA-256 is `0668166827df7c6df84dba7c62cadfbcaf5763f06e0d44605ed880bc14c57a75`. South SHA-256 is `0bf57ab66a45e450ff99cb37f772dbf939d649d70cb983321b0e7e2a34136b49`.

Phase 05 remains implemented with physical input, focus order, touch, orientation and safe-area checks open. Phase 01 retains package verification.

The serial Node suite passed all 343 checks on retry. The initial run hit the previously recorded V8 worker-recovery crash. All three checks in that file passed in isolation. The readiness register reports 16 verified phases and the release gate remains blocked.
