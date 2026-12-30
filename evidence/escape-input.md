# Keep Escape actions isolated in menus and play

The reference is `35631b6cc585af139294d56666cf62af5b945f53`. It contains the Windows map integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The parent's packaged Training page dismissed Settings on Ctrl+Escape. In a second parent check, plain Escape closed the Field Pack and the first auto-repeat paused the course. Native Chromium dialog cancellation can also close the Field Pack on a modifier chord, even when the game's own input handler declines that chord. The new Escape handling distinguishes a fresh plain press from a chord or auto-repeat. The Field Pack handles its own Escape dismissal so a modifier chord does not fall through to the dialog default. A press that closes the pack cannot progress to pause as it repeats. A plain release with no preceding press still triggers the existing field pause fallback for browsers that intercept the press during pointer lock.

## Software browser results

Chromium 143.0.7499.0 using SwiftShader passed the packaged regression on WebGL 2 and WebGPU. Ctrl, Alt, Meta and Shift chords left Settings, the atlas, the device test menu, the Field Pack and active play visible. The regression also released Ctrl before Escape to check the tracked press, then injected modified and plain release-only cases separately. Plain Escape still returned focus to the menu opener, closed the pack with focus on Bag, and paused the course and the bot arena. Repeating the held key neither paused after closing the pack nor re-paused a resumed arena. Reviewed both field and arena captures on each renderer at 560 × 380.

The portrait Field Pack focus regression passed on both software renderers. The full 347-test Node run overlapped the final modal cancellation edit. All 39 affected input, visuals and online tests were rerun successfully on the final source. Both 72,000-tick physics soaks passed. Release mode stayed blocked at 16 verified phases.

## Offline package

Build `fe565b4a2c59b824` passed the original 3.5 MiB raw and 1.2 MiB gzip limits, embedded notices and payload reconstruction checks. Training is 1,898,839 raw and 865,481 gzip bytes. South is 1,700,279 raw and 1,249,454 gzip bytes, leaving 8,837 gzip bytes of headroom. The second build matched byte for byte using a fresh source export and a separate lockfile-matched dependency tree copied from a prior clean install.

## Reproduce locally

```sh
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
for renderer in 0 1; do
  GPU=$renderer node tests/escape-input.js
  GPU=$renderer node tests/bag.js Touch
done
# Point TRAINING_PAGE to the exact parent's packaged Training page to reproduce the failure.
npm run readiness
npm run readiness -- --release
```

Phase 05 remains open for physical-device input. Include held Escape, mixed input, and platform shortcut handling on the real desktop and external-keyboard mobile matrix. Verify the plain release fallback in Safari while pointer lock is active.
