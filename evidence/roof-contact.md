# Flat-roof fixtures and visibility

2026-12-28 · Linux · Node 24.24.0 · fresh main 954c454f14ac8472dc08a60f8a38f3c0c48cc7bc · build e42c3092507f75d2

Supplemental verification for phases 09, 13, 16, 17, 21–23. Earlier pitched-roof evidence below applies to its recorded build. No physical-device frame, memory or thermal claims.

## Defect and implementation

Rain Tripoli (national area 208, initial clock seed 82) reproduced a second rooftop issue: the visible water tank surrounded the operator instead of supporting them. Full health did not detect this defect. Test-first actual rendered raycasts identified a 1.86 m service-room and 1.77 m tank height mismatch. The trim was also missing physical contact at its 0.185 m upper surface. The existing 96 m roof groups now contain closed pyramids, exact boxes and ten-sided tank meshes with the same coordinates as the render geometry. No changes to painted geometry or terrain.

Client and authoritative server share the three unit meshes and physics shape construction. Bot sight queries the convex planes derived from those triangles, using 96 m bins to avoid checking unrelated rooftops. Groups intersecting the field edge are included even when their centres are outside. Ground grid navigation is unchanged; empty space between houses and outside a tank remains clear. Rain cover uses the top of the box or the slope envelope and a conservative cell-level circular tank footprint. Vehicle overlap remains conservative at individual shape AABBs (not the entire group).

## Verified results

- New flat district and national tests initially failed on the measured missing surfaces; a separate sight regression initially failed on a visible pitched roof. All six `node --test tests/roof.test.js` cases passed after the fix. The generated flat district and national house tests use five offsets each; rendered vertical surfaces and physical rays agree within 0.002 m, including authoritative national collision. Capsule descent, 30 post-landing steps, lens clearance, streamed rebase, and unchanged ground grids passed. The mixed primitive test compares rendered ray hits, Rapier and bot sight across seven explicit segment cases and 240 deterministic varied rays, with 20 additional tank side/corner rays; no false shelter at an empty tank corner or between sampled roofs. One collider for the three parts plus the player capsule.
- All 232 `npm test` tests passed on full Rapier, including 27 national 40-bot matches and all district routes. The reduced WASM parity runner initially needed its new relative geometry dependency copied into the temporary module folder; that harness regression is fixed. `node tests/physics-size.js --suite` passed 360 matching roof-contact ticks / six drop probes, 169,200 matching existing movement ticks, 232/232 tests and two 72,000-tick reduced-module soaks. The full-module two 72,000-tick soaks passed. Reduced gzip unchanged at 447,967 bytes (limit 450,000).
- All 27 district mesh and collision checks: 5,696 lots, maximum 97,762 render triangles (unchanged), maximum 565 static solid descriptors (previous 551), still under unchanged 700 maximum. The complete `node --expose-gc tests/national-route.js` streaming route passed 16,587 steps, 115 shifts and sampled high-water marks of 24 tiles, 16 chunks, six doors, 1,776 solids (previous 1,741), four attached car models. Peak sampled host memory: heap 26,743,328 bytes, array buffers 132,002,539 bytes, RSS 416,690,176 bytes. Not a GPU memory or drivable-road benchmark.
- Built HTTP game in Chromium 143.0.7499.0 SwiftShader: both `WEATHER=Rain SEED=82 BATTLE_AREA=208 GPU=0/1 node tests/national-browser.js` and the earlier Rain Baalbek seed 326 / area 212 passed both backends, 40-player touchdown with 100 HP, exploration and corrupt-map recovery. Reviewed the 720×440 seed-matched Tripoli captures: baseline camera shows mostly tank with only a fragment of the operator visible; both corrected captures show the operator clearly standing on the tank. Both corrected Baalbek screenshots still show the operator standing on the pitched roof. Reviewed both 900×540 packed Downtown 20-player district landing images; gameplay checks passed. Regular and national two-client online local tests passed invitation, squad landing, shooting, ping, pause and leave. All eight packed startup cases and both standalone smokes passed. Two independent clean builds and package checks matched; see [foundation evidence](foundation.md).

## Capacity cost diagnostic

Alternating baseline/candidate `AREA=208 node tests/roof-room-cost.js`, two runs each, after the browser suite completed. Each run executed 600 actual authoritative ticks and snapshots with all 16 supported human slots and 24 bots, all commands acknowledged and all 40 alive at the end. Baseline p95 elapsed step-plus-snapshot times 3.326 / 3.427 ms, candidate 4.890 / 5.408 ms; max 22.941 / 19.293 ms baseline versus 73.032 / 50.265 ms candidate. The additional physical geometry and sight work comes with measurable CPU cost and occasional long samples; this is a direct single-room elapsed-work diagnostic, including script assertions, not a timed 20 Hz worker or HTTP gate. Do not treat the below-50 ms p95 as proof of a sustained server interval, or claim a performance improvement. Investigate repeated spikes in a longer mixed-load run.

Actual 16-client loopback HTTP room check, `AREA=208 node tests/national-room-load.js`, 30 seconds per run after worker readiness. Each client sent six movement commands per poll to the real national worker with 24 bots; all 16 landed. Compared the previous build and two candidate runs, including a final run with the finalized runner:

| Sample | Lobby ticks | Lobby interval p95 (ms) | Absolute drift (ms) | Minimum observed worker tick advance | Response KB/s per client |
|---|---:|---:|---:|---:|---:|
| Baseline 954c454 | 601 | 50.767 | 0.407 | 599 | 28.940 |
| Candidate first | 600 | 50.948 | 0.937 | 599 | 29.023 |
| Candidate final | 601 | 50.929 | 4.575 | 599 | 28.911 |

All three passed unchanged lobby p95 <60 ms and absolute drift <50 ms; candidate final observed 20.014 lobby Hz, 4,931 responses, maximum lobby interval 55.847 ms, no accumulated observed worker debt (maximum transient sampled debt one tick; first candidate two ticks). This adds a full-capacity local national human-room check, not a precise worker interval p95, internet load, longer mixed-load or hardware qualification. Retain the existing arena capacity evidence separately.

The verified scope is procedural house rooftop geometry, not every balcony, monument or decorative feature. No phase acceptance threshold relaxed, physical device or independent review performed, hosted CI or publication.

## Previous pitched roof qualification · 413121b817cb9466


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
