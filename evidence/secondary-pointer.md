# Primary and secondary pointer controls

2026-12-29. Based on live `main` at `d6eb40952693857b4b3e3fc49d60027a121a2a02`, with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Candidate build `5ef4e87dbe202b88`.

The district Fire and Brake button, field Jump, and both movement pads reject non-primary buttons. Each individual touch still counts as a primary press for that pointer. The district Fire and Brake button can start or release its primary press while the secondary button remains held. It checks the button state on pointer movement during a chord, when the browser can suppress a compatibility mouseup. The shared action paths retain native button activation and pointer cancellation.

## Local reproduction

```sh
npm run preview:offline
node tests/production-package.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
node tests/keyboard-fire.js
node tests/keyboard-fire.js --rooftop
GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/keyboard-fire.js
node tests/field-input.js
JUMP_KEY=Enter node tests/flight-browser.js
node tests/arena-input.js
node tests/packed-browser.js
node --test --test-concurrency=1 tests/*.test.js
```

Run the candidate browser test against the exact parent's packaged build from the parent checkout. In the initial Fire-first version of the regression, the Sidon handler spent seven rounds with only the secondary button down (20 to 13). With the pad check first, the parent rooftop knob moved 21.6825 px from a secondary click. Both press orders are covered on the candidate. The Node Jump regression asserts that secondary press queues no jump, primary press queues one command and the ensuing pointer click adds none.

An intermediate candidate that relied on compatibility mouseup still spent rounds after releasing the primary button first. The final Sidon fixture passed both orders on software WebGL 2 and WebGPU, including releasing primary with secondary held, re-pressing primary without releasing secondary, and releasing secondary while primary continued to fire.

Chromium 143.0.7499.0 also passed the rooftop secondary Fire and stick checks, plus native Fire and Chute activation. Chute opened at 26 m with no ammunition spent. Sidon passed two-thumb aim, cancellation and rotation, and the field flight check opened its chute with Enter at 130 m. Reviewed the focused Fire rings and ammunition readouts in the Sidon WebGPU and rooftop WebGL 2 screenshots. Training and South launched offline with the native and fallback decoders in software WebGL 2.

An extended rooftop HUD chord probe crossed a respawn and could not compare the magazine counts. The exact-parent probe demonstrated the same chord with a live player. The unchanged arena input regression timed out on its first chord re-press and passed on retry, including mouse chords, two fingers, reload and freeze recovery.

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,903,359 | 872,065 |
| South | 1,708,259 | 1,258,188 |

Node 24.24.0 passed the unchanged offline package checks. South has 103 gzip bytes of headroom. Training SHA-256 is `cc7b569b46bd7d390967d99e14a04d428a34007f16106aefbc7eef939f159989`. South SHA-256 is `e587c0f65dfced1168078155017a13a0e9fb9530820fbaf676caa3648b2cfd10`.

All 342 serial Node tests passed on the final tree. The readiness check counted 16 documented verifications and the release gate rejected the candidate.

Phase 05 remains open for physical mouse, touch, keyboard and assistive input. Recheck mixed-button handling and focus on desktop and safe areas, rotation and multi-touch on actual mobile devices.
