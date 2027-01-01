# Touch editor input isolation

Build `8d3966e6e38aac4d` started from `e1c7c491d97eafaa414c55f689a0aa3aa0305f09` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In the packaged parent, holding D while editing translated the Sidon radar background by 4.05 canvas pixels, corresponding to about 8.1 metres of player travel. The editor now opens as a named modal with keyboard focus on Done. Tab and Shift+Tab cycle through the toolbar. Done restores focus to Bag and Escape retains the game's pause behavior.

Keyboard movement and door interaction share the editor's input gate. Assisted aim and automatic fire also stop while editing. The match simulation continues to advance. Controller polling stays suspended during editing and resumes from neutral. A key first pressed during editing must be released and pressed again before it can move the player.

The first modal build exposed a separate input ordering issue. A controller sample that opened the Field Pack moved the player about 1.2 metres. Checking only after the pack action still left about 1.07 metres of movement in the earlier catch-up steps. The final build reserves a fresh pack press for the last step and suppresses movement and firing on that sample, including its catch-up steps.

## Local verification

The packaged Sidon route passed on software Chromium WebGL 2 and WebGPU with a simulated standard controller. The radar origin and ammunition stayed fixed while movement and fire were pressed, including when a controller press and a keyboard movement arrived together as the pack opened. A held key and held controller remained quiet after Done. Fresh controls worked after release or neutral, including firing through the controller fixture. The route also checked the named modal, Tab wrap, Space activation, focus return to Bag, and Escape to the pause menu.

Reviewed the Done focus ring at 680 × 430 and the editor at 320 × 568 portrait and 844 × 390 landscape on both renderers. The 320-pixel toolbar occupies 304 × 79 CSS pixels with an 8-pixel gutter on either side. All four toolbar buttons are at least 44 × 44 CSS pixels.

The emulated touch route passed on both renderers. It exercised drag ownership, cancellation, rotation, lost pointer capture, blur and resume, resizing, edge clamping, firing after Done and reset. It checked that an edited layout reached local storage and seeded that stored record at the next file-page load to verify that it reapplied.

Both physics soaks completed 72,000 ticks. The release check reports 16 of 30 phases and blocks release.

The full serial Node suite passed all 465 tests against the completed build. The connected-match worker finished in 8.94 seconds within its 30-second limit. Earlier overlapping test runs hit that timeout and one tried to read the package while it was being rebuilt. The isolated worker, session limit and layout checks also passed.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,978,582 | 895,906 | `7a0eb96cff6bf0edfba0904ba43556a42c44665b4ad2fb64e34e1eca70d07b94` |
| South | 1,738,825 | 1,275,013 | `58e4d6f9fe04d574c4687cc1ef89bca4fe1adb57295ebaf19d8ea75adeda6273` |

An independently installed build reproduced the complete `dist` tree byte for byte. Both packages passed integrity and the checked-in 3.5 MiB raw and 1.5 MiB gzip budgets. South exceeded the historical 1.2 MiB ceiling by 16,722 bytes. The web planner is 3,320 bytes gzip against its 4 KiB budget.

## Reproduce

Use Node 24.24.0 and Chromium 143.0.7499.0. Set `CHROME` to the Chromium executable. For software WebGPU on Linux set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest. Run the new browser script against the packaged parent to reproduce the movement leak.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
npm run soak
export REVIEW_DIR=/tmp/last961-editor-input
GPU=0 node tests/touch-editor-input.js
GPU=1 node tests/touch-editor-input.js
GPU=0 node tests/touch-arrange.js
GPU=1 node tests/touch-arrange.js
npm run readiness
```

Phase 05 remains open for physical keyboard, mouse, pen, touch, controller, safe-area and assistive-technology validation.
