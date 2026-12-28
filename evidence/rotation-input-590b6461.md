# Pointer input after viewport rotation

2026-12-28. Candidate build `590b6461d973367f` based on live main `4dc0ee8c5db920318d46be71bab6786d849bad9b`, preserving Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

## Phase 05 · Rotating during two-thumb input

On a portrait/landscape change, field controls clear the movement stick and old drag-to-aim and jump gestures. The field action layer clears the HUD trigger's touch ownership, fire and brake. Rooftop clears its previous pointer aim, fire, reload and chute actions. Keyboard state remains independent and the match continues. An existing pointer must lift and press again at its new position before it regains control. Same-orientation resizing retains its prior behavior.

Use Chrome Headless Shell 155.0.8059.79, set `CHROME` and an existing `OUT`, and build with `npm run preview:offline`. For software WebGPU set `VK_ICD_FILENAMES` to the bundled SwiftShader ICD.

- Apply the test edits to the parent's packaged build to reproduce the defect: `GPU=0 node tests/field-input.js` reports `translate(0px, -21.4783px)` after rotation, and `GPU=0 node tests/arena-input.js` reports `translate(0px, -24.0917px)`. The control must return to center while the old fingers remain down.
- The candidate passed `node tests/field-input.js` on both software backends and `GPU=0 node tests/arena-input.js`. Each held two inputs across the viewport change, then checked stale movement and fire. Field also checked stale aim and a fresh second look pointer; arena checked a fresh Fire tap. Existing two-thumb movement, aiming, modifier isolation and cancel/recovery paths passed.
- Reviewed the emulated-phone portrait captures at 360×640 in Sidon and 320×568 in rooftop play. The movement sticks returned to center and the control group, fire button and HUD were visible. This compares rendered viewports and synthetic touches. A physical rotation, actual Safari/Chrome device input events and device safe areas remain separate evidence.

The first full Node run failed four synthetic-DOM tests because no media-query API was installed. The final code skips listener registration when the API or its event listener method is unavailable. The 20 focused look and visual tests immediately passed after that compatibility fix.

## Phase 01 · Packaging

- Two independent clean offline builds match seven artifacts and all assets byte for byte. Export the same runtime source twice, install with `npm ci --prefer-offline --no-audit --no-fund`, run `npm run preview:offline` and compare output with `diff -qr`. Node 24.24.0.
- Both standalone pages pass original production budgets. South is 1,708,071 raw and 1,258,041 gzip bytes, 250 below the 1,258,291 cap. Training is 1,901,081 raw and 870,886 gzip bytes. Planner is 3,320 gzip bytes.
- Pinned dependency and exact payload reconstruction checks passed. `node tests/production-package.js` passed on both outputs. South SHA-256 `815069b915c887c5350755ca4f4d134f7aab3a12c3b931a750542f8242120fe6`; Training `4f476f34dd38c6def09f7aa7bb819d73196296d1ffdb5261f4dfd2506b1735ce`.

## Local regression results

- The full Node suite passed all 330 tests. Packaged browser boots passed for Training and South on the native and fallback physics paths, with the same physics digest in all four runs.
- All three planner browser runs passed, including an online national match against the local room server. The trigger recovery browser check passed after blur, visibility changes, page hide and freeze, followed by pause and restart.
- The readiness register still reports 16 verified, 13 implemented with acceptance open and one prototype. The release gate blocks launch.

## Remaining qualification

Phase 05 still needs the physical input matrix, including active touch rotation, safe areas, focus traversal, and desktop shortcut behavior. No additional phase was signed off.
