# Release the movement stick during mouse and pen chords

Reference commit `d4f0a9044b01d3e290bbd7ea9a9ca68a97bfc010` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. On its packaged Training build `41ca7ac390533538`, releasing an emulated pen tip while its barrel button stayed held left the Sidon joystick deflected at `translate(-0.17449px, -32.5715px)`.

Both gameplay joysticks now center on the owning pointer's primary release, which can arrive as a pointer move when the secondary button stays held. Another button cannot keep the character moving or start a drag on its own. Pressing the primary button or tip again on the stick can steer. The field stick also clears its sprint latch on release. Existing cancellation, pause and rotation still clear the stick. The game handles secondary presses over the active stick without opening the native context menu.

## Software browser results

Chromium 143.0.7499.0 using SwiftShader passed the chord regression on WebGL 2 and WebGPU in Sidon and the rooftop arena. The test uses Playwright's mouse and Chromium protocol pen emulation. It confirms centering on primary release, neutral behavior during secondary-only movement, fresh primary movement in both chord orders, and continued steering when only the secondary button releases. Reviewed the deflected and centered joystick captures in both modes and renderers at 560 × 380. The Sidon two-thumb check passed on both renderers, and the pen Fire drag check passed on WebGPU.

The rooftop WebGL 2 regression passed simultaneous touch movement and Fire, touch cancellation, orientation changes and pause or freeze recovery. All 347 Node tests and both 72,000-tick physics soak passes succeeded. The acceptance register stays at 16 verified phases. The release check still blocks.

## Offline packages

Build `6265c37fb0ce4d9a` passed the original 3.5 MiB raw and 1.2 MiB gzip caps, embedded notices and exact payload reconstruction. A separate export with a lockfile-matched dependency tree from a prior install rebuilt the full `dist` directory byte for byte. Training is 1,898,911 raw and 865,493 gzip bytes. South is 1,700,359 raw and 1,249,521 gzip bytes, leaving 8,770 bytes below the gzip cap.

| Offline page | SHA-256 |
| --- | --- |
| Training | `a18277fd89956ae68dad2c9d9a46825b13149306d05ac85e985e68277137144f` |
| South | `41ba921ec42d41f5912061abc2716691fac44f88da66d7bf9bb17db395c541dd` |

## Reproduce

```sh
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME and VK_ICD_FILENAMES for the local software renderers.
# Set OUT to an existing directory to save the browser captures.
GPU=0 node tests/stick-chords.js
GPU=1 node tests/stick-chords.js
GPU=0 node tests/field-input.js
GPU=1 node tests/field-input.js
GPU=0 node tests/arena-input.js
GPU=1 node tests/pen-input.js
# Set TRAINING_PAGE to the exact parent Training HTML and POINTER=pen for the red case.
npm run readiness
npm run readiness -- --release
```

Phase 05 remains open. Repeat on physical devices, including external mouse and active pen where supported, and check multi-input handoff, cancellation and rotation.
