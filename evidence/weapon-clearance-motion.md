# Phase 01 and Phase 10 — Head clearance during armed movement

2027-01-02. Build `5741c690a38caafa`, from live main `03cddcbdf07a2d2ca71cfa118315526a25695e97` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` verified in its ancestry. Local Node 24.24.0. The connected national map, recovery, qualification, physics and game/room authority are unchanged. No imported assets.

## Rendering and reach

The long-gun origin now follows the actual animated upper-body/head position, arm length and aim pitch. The stock moves out of the head line during steep depression and right strafe; elevation lowers the receiver rather than pushing the left palm past its reach. Sidearms retain their separate contact shape. Both realistic and built-in/pooled rigs share this origin and still mount the displayed prop on the right palm.

The two-bone solver now targets the palm directly by extending the forearm by the actual glove offset (including hand roll and a corrective quaternion on realistic rigs). This preserves the original bone lengths and avoids the four-pass wrist refinement when holding a gun. Rider wrist reach retains its existing solver. The camera-relative first-person weapon, shooting ray, projectile/damage and authority rules are unchanged; there is no added draw or weapon geometry.

## Local head/neck diagnostic and regression

Run `node tests/weapon-clearance.js` for the same 168 endpoint samples as the previous report, or `MOTION=1 VERBOSE=0 node tests/weapon-clearance.js` for the expanded comparison. Copy the diagnostic alone into the exact parent checkout and run with the same options. The parent's shared palm anchor already exists, so do **not** set `BASELINE=1` for this comparison (that option reconstructs an older pre-anchor render transform).

The deterministic motion fixture samples eight rig paths (six cast figures, full and pooled built-in), eleven aim pitches spanning ±1.59 radians and seven movement states (stationary, sprint, crouch move, right/left strafe, reverse and airborne), twelve frames per state over 60 simulation steps. It applies the real skin matrices to head/neck-dominant vertices and evaluates their position inside the carbine stock/receiver chamfered solid cross sections. Seam vertices can repeat; the existing interior cutoff is >2 mm. This is a sampled vertex diagnostic, not a complete mesh/mesh collision test.

| Diagnostic | Parent affected poses / vertex hits | Candidate affected poses / vertex hits | Parent / candidate deepest hit |
|---|---:|---:|---:|
| 168 endpoints | 58 / 4,129 | 0 / 0 | 36.423 / 0 mm |
| 7,392 motion samples | 1,267 / 55,671 | 0 / 0 | 32.500 / 0 mm |

In the motion samples the maximum left-palm reference gap falls from 48.698 to 27.589 mm (existing threshold strictly below 45 mm); maximum right gap remains below 0.001 mm (existing 1 µm threshold). Endpoint left gap changes from 19.818 to 22.817 mm. The new Node regression enforces zero sampled interior hits, both contact bounds, and the full sample count. It does not weaken the previous 10,240-sample contact or 30 mm steady-aim checks. Other gun geometry, optical attachments, clothing, slung weapon/backpack, transition poses and human art approval remain open.

## Packaging

Two independent clean offline builds match byte for byte. Both standalone pages pass the current approved production budgets. Pinned dependency metadata and exact payload reconstruction checks passed.

| Page | Raw bytes | Gzip bytes |
|---|---:|---:|
| Training | 3,626,449 | 2,089,775 |
| South | 3,330,533 | 2,460,612 |
| Current approved limit (strictly below) | 4,194,304 | 2,883,584 |

The limits are unchanged; South and Training still exceed the historical 1.5 MiB gzip ceiling and the original 1.2 MiB gzip ceiling. The web planner remains 7,461 raw / 3,320 gzip bytes. Vite continues to warn about the large main chunk; the package acceptance checks passed.

## Local regression tests

The exact independently installed candidate passed all 645 tests in 331.530 s using `node --test --test-concurrency=2 tests/*.test.js`, including the new clearance test, rider checks, the previous arsenal contact/transform checks and connected-map/authority regressions. All 10,240 ready-pose samples pass across every original weapon; the maximum right error remains under 0.001 mm and left error is 25.050 mm.

The two unchanged 72,000-tick physics soak passes completed.

## Reproduction (local only)

```sh
npm ci --prefer-offline --fetch-retries=0
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
node tests/weapon-clearance.js
MOTION=1 VERBOSE=0 node tests/weapon-clearance.js
node tests/weapon-pose-cost.js
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-clearance-weapon-$gpu node tests/figure-weapon.js
  GPU=$gpu OUT=/tmp/brl-clearance-figure-$gpu node tests/figure-browser.js
  GPU=$gpu OUT=/tmp/brl-clearance-rider-$gpu node tests/figure-rider.js
  BASELINE=1 GPU=$gpu OUT=/tmp/brl-clearance-pool-$gpu node tests/operator-pool-browser.js
done
GPU=0 node tests/packed-browser.js
for decoder in native fallback; do
  for area in Training South; do
    GPU=1 PACKED_AREA=$area PACKED_DECODER=$decoder node tests/packed-browser.js
  done
done
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-clearance-play-$gpu node tests/play.js
done
# Same assertions in fresh browser processes if the full software path times out.
for section in training vehicle; do
  GPU=1 PLAY_SECTION=$section OUT=/tmp/brl-clearance-play-$section node tests/play.js
done
GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js
npm run readiness
```

The arena fixture's `BASELINE=1` reports standalone counters without requiring pixel identity to an older animation. For the direct visual comparison, copy the current `tests/figure-weapon.js` into the exact parent and use `BASELINE=1` there (record-only mode, not the pre-anchor geometry transform).

## Close visual and resource review

Chromium 143.0.7499.0, software WebGL 2 and software WebGPU (SwiftShader). All 11 close-weapon views passed on each renderer, including expanded steep sprint/up, right strafe/down and steep crouch/up views with both detailed and fallback rig silhouettes. Parent WebGL 2 record-only fixture also ran. Maximum reference errors in the ten ready views: right below 0.001 mm (both); left 19.967 mm parent, 23.053 mm candidate (both renderers). This measured small increase stays within the unchanged 45 mm bound; the larger sampled dynamic worst gap improved. Prone checks the right contact only because the left arm supports the crawl.

Compared the original and candidate steep depression and strafe/down views at matching camera angles; the stock no longer overlaps the face silhouette in the right-strafe front view. Reviewed elevation while sprinting and crouched, sidearm, remote ready and prone, on both software paths. Some near-vertical elevation views still bring equipment close to the helmet; the magazine, optic and clothing/sling intersections were not certified by the stock/receiver vertex test. The close fixture is agent-reviewed, not human art acceptance.

The same eight full character/rider/arena fixture paths passed (close weapon, full character, rider, arena on each renderer), including damaged/refused/missing character-pack fallback and seated bike/quad/boat. The 40-slot arena fixture matches the prior geometry/material/draw budget: 40 skeletons, three geometry palettes, one shared body material, 675,852 body geometry bytes in WebGL 2 and 810,444 in WebGPU. Both have 80 body calls / 277,440 triangles including shadow and two rifle calls / 22,400 triangles; in the airborne phase there are no rifle calls; 27 visible grounded rigs have 54 body calls / 187,272 triangles and two rifle calls / 15,120 triangles. Those counters return to the 40-slot values after reassignment. The close carbine views stay at 19 calls / 76,255 triangles for the four characters and stage. No geometry or material budget changed.

These render and contact samples do not qualify physical device GPU allocations, frame times, memory, thermal behavior or complete visual clearance.

## Packaged gameplay and map

With the unchanged packaged gameplay harness, software WebGL 2 Low touch passed the exact first-shot count (23/96), reload (24/95), steady progress ring, crouch, rain/firing/reload/pause audio, first-person vehicle throttle/brake, entry, seat switch, exit and engine start/stop. The Training touch third-person view and first-person optic view were inspected; the visible weapon stays attached and the sight aperture remains unobstructed.

National Rain (seed 961, battle area 209, software WebGL 2 Low) passed on-demand map loading, Tripoli exploration, aircraft insertion, free fall, parachute touchdown and corrupt map recovery. Reviewed the Tripoli street and landed battle views. This preserves the tested local national route; it is not public-network or physical device evidence.

## CPU-only pose timing

Four alternating runs of the unchanged `node tests/weapon-pose-cost.js` on parent and candidate: 120 warm-up and 360 measured batches per scenario per run. No rendering in this benchmark. Values are milliseconds, median of the four run medians and median of the four run p95s; range of medians in parentheses.

| Scenario | Parent median (range) | Candidate median (range) | Parent p95 | Candidate p95 |
|---|---:|---:|---:|---:|
| One full built-in | 0.0255 (0.0228–0.0285) | 0.0166 (0.0160–0.0249) | 0.1772 | 0.0633 |
| 40 pooled built-in | 0.4236 (0.3156–0.4558) | 0.1922 (0.1404–0.4753) | 1.8507 | 1.9657 |
| Six realistic | 0.1011 (0.0940–0.1178) | 0.0935 (0.0769–0.1368) | 1.1847 | 1.1260 |

Compared with the four-pass reach, the median built-in pose batch is faster, but individual run results are noisy; the pooled p95 did not consistently improve (one candidate run at 8.022 ms versus parent maximum 4.0527 ms). Do not treat these CPU-only numbers as a passed frame-time or device-performance gate. No performance threshold changed.

## Offline startup timing concern

All four WebGL 2 page/decoder routes and WebGPU Training native/fallback plus South native passed with no HTTP request, page error or physics digest mismatch. WebGPU South fallback timed out twice in fresh browser processes at the unchanged 30-second Start button deadline. A paired run using the previously verified exact parent package (build `4a0b0cdfc4b15185`) reproduced the same failure, as did the candidate again. The test now reports bounded diagnostic context on failure without altering the deadline, renderer or acceptance assertions. Both paired failures had no captured page/request errors but the page did not answer the state query within 3 seconds; the startup cause remains unresolved. Keep the software timing concern open; do not count the failing route on this build unless an unchanged-deadline rerun passes.

For the WebGPU gameplay harness the first candidate run passed firing/reload but timed out waiting for the Crouched HUD; the unchanged retry passed the full Training section through pause/audio and then timed out at the next world's Start button. The exact parent package reproduced the latter consecutive startup failure after passing Training. The optional `PLAY_SECTION` selector preserves all assertions in either section and the default combined path. No game runtime or input code was changed to mask these timing failures.

The isolated Training section passed on the pre-integration candidate, including final console-error assertion. The isolated WebGPU vehicle section still timed out at startup; do not claim that section passed on this build. A final isolated South fallback retry passed at the original 30-second deadline (115 progress updates, exact expected physics digest). Thus all eight packed routes have individual/sequential passing evidence for `5741c690a38caafa`, with the repeated startup failures retained, and the combined WebGPU gameplay run remains open.

## Concurrent phone landscape integration

Before any remote write, GitHub main advanced from `03cddcbdf07a2d2ca71cfa118315526a25695e97` to `fa48eb8e6daa12b93b1fbcd5494609d6a8953327` (phone landscape and Jump/Bag tap fix). Windows ancestry remained intact. Applied the tested weapon change with three-way patching to the new head; all files applied cleanly. The new phone settings, input, orientation controller, tests, documentation and acceptance scope are preserved. All results above are explicitly for the pre-integration candidate `5741c690a38caafa`; the following retest applies to the integrated candidate only.

Integrated build `52709e3b7f1a5842`: two new independent clean dependency installs, builds, package and release-integrity checks passed, and the complete `dist` trees matched byte for byte. Both standalone pages pass the same approved limits, with Training 3,628,623 raw / 2,090,769 gzip bytes and South 3,331,828 raw / 2,461,371 gzip bytes. The planner remains 7,461 raw / 3,320 gzip bytes. This supersedes the pre-integration Phase 01 package measurement; no earlier full browser, national, or timing results are reattributed to the new build.

The concurrent phone orientation suite `node tests/turn-browser.js` passed on integrated build `52709e3b7f1a5842` (software WebGL 2, stand-in fullscreen/orientation APIs). Reviewed its 568×320 landed battle screenshot; controls fit and the Jump-to-Bag issue remained fixed. No physical orientation lock, iPhone, Safari or installed-app device claim.

Re-ran all 11 weapon views on each software renderer from the independent integrated-source checkout. Both passed all unchanged palm and screenshot assertions; maximum ready left gap 23.053 mm and right below 0.001 mm on both. Inspected the integrated WebGPU right-strafe depression screenshot; stock separation from the face silhouette remains visible. Rendering counters are unchanged. Full character/rider/arena, physics soak, national browser and eight offline route results above remain explicitly scoped to the pre-integration candidate rather than assigned to this build.

Integrated packaged Training touch (`GPU=0 PLAY_SECTION=training node tests/play.js`) passed first shot 23/96, reload 24/95, unchanged reticle progression checks, crouch, rain/firing/reload/pause audio and final console-error assertion. This is a fresh-browser Training section, not the full integrated vehicle/packed matrix.

The independently installed integrated checkout also passes all 31 targeted `weapon-clearance.test.js`, `weapon-pose.test.js`, `turn.test.js` and `cast.test.js` cases. The new 7,392-sample regression again reports 0 affected poses / 0 head/neck vertices, maximum left gap 27.589 mm, right gap below 0.001 mm. The 10,240 prior contact samples again pass with left gap 25.050 mm. All 11 new phone-orientation Node tests pass. These are exact integrated-build local results, not device validation.

The complete integrated Node suite passed 656/656 using `node --test --test-concurrency=2 tests/*.test.js` (523.255 s while local browser qualification also ran), with zero failures, skips or cancellations. Readiness remains 15 verified / 14 implemented-open / 1 prototype; the 30-phase release gate is still blocked. Phase 10 remains open for the remaining full-mesh, transitions, slope and human/physical visual and performance gates. The older WebGPU startup timing concern remains open and the full integrated offline renderer/decoder and vehicle/national browser matrix still needs a dedicated retest.
