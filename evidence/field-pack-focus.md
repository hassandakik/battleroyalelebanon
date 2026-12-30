# Restore focus when closing the Field Pack

Baseline `71dc30522587325e422b2c5d32b376033b2b5e79` includes Windows map integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Candidate offline build is `1ea8258df4d1a63c`.

The Field Pack now keeps its visible Bag opener focused as the browser opens the modal, including on touch browsers where a tap might never focus the button. The modal can restore focus on close. The Bag declares that it opens a dialog and identifies it for assistive technology. The existing keyboard shortcut still opens the same modal.

In software Chromium 143.0.7499.0, the exact parent's offline Training page lost Bag focus after Escape at 320 × 568. To reproduce the failure, build the parent in a separate checkout and run the candidate's `tests/bag.js Touch` there.

SwiftShader WebGL 2 and WebGPU each passed the 320 × 568 portrait, 568 × 320 landscape, and 800 × 480 desktop cases on the candidate. The touch layouts returned focus after Escape and Done. Shift+Tab reached Vault, Tab returned to the visibly focused Bag, and Enter reopened the modal. The desktop shortcut retained pointer-lock recovery. The tests also covered focus containment, dropping items, and leaving the modal on blur. Reviewed the open Field Pack and the Bag focus ring in the portrait and landscape captures.

The packaged Sidon input regression passed on both renderers, including two-thumb aim, pointer cancellation, rotation and independent look. The full Node suite passed 347 tests, and both 72,000-tick physics soaks passed. The readiness register records 16 of 30 verified phases, and release mode reports the remaining acceptance gates.

## Offline package

Both pages stay below 3.5 MiB raw and 1.2 MiB gzip.

| Page | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,897,635 | 864,866 |
| South | 1,699,662 | 1,249,079 |

South has 9,212 gzip bytes of headroom. The full output of a second source export using a separate lockfile-matched dependency tree from a prior clean install matched byte for byte.

## Reproduce locally

```sh
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Point CHROME at Chromium and VK_ICD_FILENAMES at the SwiftShader ICD.
for renderer in 0 1; do
  GPU=$renderer node tests/bag.js Touch Landscape Keyboard
  GPU=$renderer node tests/field-input.js
done
npm run readiness
npm run readiness -- --release
```

Phase 05 stays open for focus order and real touch, orientation, and safe areas on the physical-device matrix. Include switch or external keyboard navigation on the phone-sized layout, and close and reopen the Field Pack by touch and keyboard during the same session.
