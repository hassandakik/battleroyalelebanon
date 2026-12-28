# Browser shortcut isolation

2026-12-28. Build `7d3b9f33d8b67b2a` based on live main `43287587a6f0d07c915c2bba9346712bdd49b78b`. The Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647` is preserved.

## Phase 05 · Input behavior

Alt, Ctrl and Command combinations bypass field and rooftop keyboard controls. A modifier press clears queued and held keyboard input so a missed release cannot leave movement, braking or fire active. Plain Shift and the existing gameplay bindings remain available. Touch and mouse action state are separate from the keyboard queue. Door, room ping and tactical map handlers ignore the browser modifiers. A player still holding an interrupted key must release and press it again.

Set `CHROME` to Chrome Headless Shell 155.0.8059.79 and `OUT` to an existing directory. Build with `npm run preview:offline`. For software WebGPU also set `VK_ICD_FILENAMES` to the bundled SwiftShader ICD.

- Run `node tests/field-input.js` with `GPU=0` and `GPU=1`. Test Alt/Ctrl/Command plus fire and bag shortcuts, then verify ordinary keyboard fire, held-key interruption, two-thumb movement/fire/aim while Alt is held, pointer cancel, portrait rotation and independent look. The final browser fixture waits for each HUD control to be visible before reading its bounding box. An initial WebGPU attempt read it before it was visible and was rerun with that wait.
- `GPU=0 node tests/arena-input.js` verifies no shortcut fire, touch fire and movement while Alt is held, interruption without automatic firing after modifier release, fresh keyboard fire, manual reload, blur/focus, key-repeat suppression and freeze recovery.
- Applied the extended browser tests to the parent's packaged application first. Each mode consumed two rounds during the browser shortcut sequence, 24 to 22. The candidate consumed zero in the same sequence.
- `GPU=0 node tests/drop-planner-browser.js` checks district and South bot matches plus a loopback national room. Plain M opened the map, Alt+M left it closed, and touch waypoint placement, keyboard nudging, radar display and clearing passed.
- Reviewed the software-rendered compact Sidon control layout after a cancelled touch gesture and the rooftop reload overlay. The control groups were readable in the sampled viewports. Desktop browser input and synthetic touch are not physical-device input evidence.

## Phase 01 · Packaging

- Two independent clean offline builds match seven artifacts and all assets byte for byte. Export the same runtime source into two fresh directories, install with `npm ci --prefer-offline --no-audit --no-fund`, run `npm run preview:offline`, and compare both `dist` directories with `diff -qr`. Built with Node 24.24.0.
- Both standalone pages pass original production budgets. South 1,708,016 raw and 1,257,983 gzip bytes, 308 below the 1,258,291 cap. Training 1,900,881 raw and 870,761 gzip bytes. Planner 3,320 gzip bytes.
- Pinned dependency and exact payload reconstruction checks passed. `node tests/production-package.js` passed on both outputs. South SHA-256 `5bd03cc43450e22ce9c06d2a6e9296d929d7459c2b350cdc20bf2844f27e1626`; Training `e9c405a03e650bedb3d189d31c9addee9693c0ea637fb14ec19a8abd5cb524ed`.

## Regression checks

All 330 tests passed with `node --test --test-concurrency=1 tests/*.test.js`. `GPU=0 node tests/packed-browser.js` passed all four native and fallback startup cases across Training and South and verified the pinned physics digest. The readiness register still reports 16/30 and its explicit release check rejects the unfinished build.

## Remaining qualification

Phase 05 still needs the physical device matrix, including phone input, safe areas, focus traversal and rotation, with real desktop browser shortcut behavior. The earlier MacBook and Windows evidence retains its recorded scope. No additional phase was signed off.
