# Procedural pitched roof contact

2026-12-28 · Linux · Node 24.24.0 · fresh main 3dca9206baa6c0ae90aa2dc0f26115449b820870 · build 413121b817cb9466

Supplemental verification for phases 09, 13, 16, 17, 22 and 23. Earlier scope-specific evidence is retained. Neither the old nor new captures measure physical-device FPS, GPU allocations or thermal behaviour.

## Reproduction and fix

The previous rifle-render run saw an intermittently obscured national landing. Using the same actual packed game at Rain Baalbek (area 212, initial clock seed 326), the baseline 39f644cd31dd41a3 landed with full health but its camera showed mostly the red roof, hiding the operator. Initial regression tests against actual district and streamed countryside geometry measured a 2.7 m difference between a vertical collision ray and the visible roof apex. The original test selected an outer district lot; the final district regression uses an interior playable lot. No gameplay seed option was added: the browser fixture alone pins the initial clock, then restores it before normal controls.

The new collision uses the existing roof triangles including the bottom, sharing a static mesh per 96 m group. Streamed physics geometry is relative to its group so it moves correctly at an origin shift. The authoritative countryside builds the same collision. The parachute uses an upright-capsule sweep with a .03 m target gap; the previous flat-foot gap is retained. Box-based ground navigation and AO/sole helpers exclude roof group bounds, and vehicle collision checks each roof's own conservative bounds rather than the whole group. Rain cover samples a conservative upper slope envelope at cell resolution. Existing rendered roof geometry, terrain and asset data remain unchanged.

The first per-house collider implementation exceeded the existing district maximum of 700 (717), so it was rejected and replaced by grouped meshes. Final cross-district test measured 5,696 lots, maximum 97,762 triangles, maximum 551 solid descriptors. A focused test confirms two separated roofs in one group create one actual Rapier collider (plus the capsule) and neither a wall nor rain cover between houses.

## Commands and results

- `node --test tests/roof.test.js`: 3/3 passed. Five independent offsets on each generated house: visible surface and collision within .002 m; no capsule overlap during descent and stable grounded position after 30 additional ticks; settled centre .87–1.05 m above the surface; camera clearance > .16 m. National authoritative and streamed client agreement, rebase ray agreement, unchanged sampled navigation grid, separate roof vehicle and shelter queries.
- `npm test`: 229/229 passed on full Rapier, including all 27 districts, match lifecycle, national stream/rebase, networking and physics.
- `node tests/physics-size.js --suite`: 169,200 matched ticks (72,000 Training plus 3,600 at each of 27 districts); 229/229 tests passed on reduced Rapier. Reduced WASM gzip 447,967 bytes, under unchanged 450,000-byte budget. Digest unchanged. Both full/reduced `npm run soak` runs completed two 72,000-tick passes each (288,000 ticks combined).
- `node --expose-gc tests/national-route.js`: pass, 16,587 steps, 115 shifts, 794,210 sampled world-distance metres. Sampled maxima of 24 resident terrain tiles, 16 chunks, six doors, 1,741 solid descriptors, four models. Peak sampled Node heap 26,606,168 bytes, array buffers 130,985,027 and RSS 451,383,296; host-process diagnostics, not GPU memory or gameplay FPS. Sampling follows a connected terrain route, not actual road travel.
- Both `WEATHER=Rain SEED=326 GPU=0/1 node tests/national-browser.js` passed actual built HTTP game flow, 40-player match touchdown with HP 100, Tripoli exploration and corrupt map recovery. Both renderer assertions and shader-error checks passed. Both `AREA=12 GPU=0/1 node tests/district-battle.js` passed the real packaged 20-player Baalbek district battle flows. Regular two-client online district and `AREAS=208,212 node tests/district-online.js` passed invitation, squad drop, shooting, ping, pause and leave.
- Two independent clean package rebuilds, eight packed-browser startup cases and both standalone smoke runs passed; see [foundation evidence](foundation.md) for exact hashes and sizes.

## Visual review

Chromium 143.0.7499.0, SwiftShader, matching 720×440 viewport. Follow the README pitched roof comparison instructions, using separate OUT directories. Compare national-battle-212-landed.jpg from the baseline and both candidate renderers. At the observed seeded house (approximately x=15.679, z=-389.923), the baseline image shows the camera inside the red roof; the avatar is not visible. On both corrected backends the character stands visibly on the roof, with the landscape in view. As a diagnostic only, reddish pixels satisfying R > 1.65G, R > 1.6B, R >= 70 and 20 <= G < 125 occupied 51.73% of the baseline versus 19.09% (WebGL 2) and 19.07% (WebGPU) of the candidate JPEGs. This is not a universal image quality gate or a proof of identical later frames. Also inspected both district landing captures and the regular online landing capture: characters and ground were visible.

The tested change covers procedural pitched roofs, not all rooftop decoration geometry or every possible camera pose. Vehicle overlap remains conservative at individual roof bounds. Physical desktop/mobile graphics, sustained budgets and independent review remain open; no acceptance threshold was lowered, no previously open phase was closed, no hosted CI or publication.
