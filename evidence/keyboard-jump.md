# Keyboard and assistive Jump activation

2026-12-29. Based on live main `f88db3240432ed0266a8c764c5ce9a417d0b35a8` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry.

The field Jump button now accepts a native keyboard or assistive activation. Pointer input continues to queue on press. Its subsequent click does not queue a second jump. Activations still require active controls. The same input also opens the parachute during free fall.

Run `node --test tests/drop-look.test.js` on Node 24.24.0. The focused Jump test failed on the parent because a keyboard-style activation queued no command. It also verifies the one-command latch, movement disabled state and the absence of a second command after pointer press and click on the candidate.

## Browser and package reproduction

```sh
npm run preview:offline
node tests/release.js
node tests/production-package.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
JUMP_KEY=Enter node tests/flight-browser.js
JUMP_KEY=Space node tests/flight-browser.js
node tests/flight-browser.js
```

The offline browser test clicks Jump from aircraft, tabs from Pause to the focusable Jump button, and opens the parachute with the chosen key. The touch run taps Jump. Requiring over 100 m at the transition distinguishes the manual action from opening near the landing surface. These runs use software rendering and emulated touch.

On Chromium 143.0.7499.0 with software WebGL 2, the exact parent timed out after Tab focused Jump and Enter activated it. The candidate passed the complete flight and pause sequence with Enter at 131 m, Space at 125 m and a touch tap at 119 m. I reviewed the Enter capture, including the canopy, surrounding scene, minimap, and visible focus ring on the Jump button.

The software WebGPU field regression passed on a separate retry using the bundled SwiftShader Vulkan ICD. The first concurrent run timed out at graphics startup. The repeat passed simultaneous aim and movement, rotation, cancellation and independent look in the packaged Sidon scene.

| Build `947b5bee3b346e25` | Raw bytes | gzip bytes |
| --- | ---: | ---: |
| Training | 1,902,763 | 871,608 |
| South | 1,708,069 | 1,258,040 |

Both packages passed the release inspector and size gates. South is 251 gzip bytes under its existing cap. Training SHA-256 is `2f32befa5e78b67607441c25bc2039e60415edcb22bc0df6abe55be6909c4db9`. South SHA-256 is `f4557c41822af891856938c6c0baef37031c9f863a7e09e7cde68bdc4a2d9d76`.

All 342 tests passed in `node --test --test-concurrency=1 tests/*.test.js`.

Phase 05 remains open for physical keyboard, assistive input, touch and focus on target devices.
