# Phase 10 – Common weapon pose and visible hand contact

2027-01-02. Build `4a0b0cdfc4b15185`, based on live main `63bcc10265954f9ee698ecf26d9bb67d6a9291fc`; the Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`, connected national map, local recovery and previous qualification remain in its ancestry. Local Node 24.24.0 and Chromium 143.0.7499.0 with SwiftShader. WebGL 2 and WebGPU here are software renderer evidence, not physical-device or human acceptance.

## Implementation

The detailed third-person gun was previously offset from the hand in camera space while the opponent's instanced gun was offset in world Y. The two transforms did not match the hands' target positions; the base long-gun model also lacked a visible handle at the right palm. Only the exact pistol ID selected the sidearm posture, not the three additional sidearms.

- Each cast figure and built-in full/pooled operator now has an explicit weapon anchor derived from the actual right palm. The local weapon (including visual camera recoil pitch) and the battle instanced weapons use its world transform without independent hand offsets. Both arms solve against the same visible mesh-space contacts, with grip reach adjusted for extreme aim angles and sidearm shape. The head follows more of the intended look pitch. The right contact persists through movement and weapon changes; crawling still uses the left arm for support.
- The original procedural props now have a visible grip and guard, a tighter fore-end profile, chamfered major faces and a supported open overhead sight. These are merged into the original single opaque mesh. No new image, imported asset, additional weapon authority, ray direction, damage, rate, physics rule or server schema changed. First-person camera attachment and recoil translation are unchanged.
- The two geometry paths are budgeted independently. For the carbine, the overhead mesh grows from 108 to 280 indexed triangles and the detailed base mesh from 324 to 492. Across all 16 weapons the overhead mesh is 80–332 triangles, and the detailed base mesh is 80–596 (optional attachments are separate as before). A local regression check caps base prop triangles at 350/650, respectively; it does not change the production hardware requirements.

## Reproduce

Use the pinned dependencies and a local Chromium binary; no hosted CI or external service.

```sh
npm ci --prefer-offline --fetch-retries=0
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
node tests/weapon-pose-cost.js
node tests/weapon-clearance.js
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-weapon-$gpu node tests/figure-weapon.js
  GPU=$gpu OUT=/tmp/brl-figure-$gpu node tests/figure-browser.js
  GPU=$gpu OUT=/tmp/brl-rider-$gpu node tests/figure-rider.js
  BASELINE=1 GPU=$gpu OUT=/tmp/brl-weapon-arena node tests/operator-pool-browser.js
  GPU=$gpu node tests/packed-browser.js
  GPU=$gpu OUT=/tmp/brl-play-$gpu node tests/play.js
done
for decoder in native fallback; do
  for area in Training South; do
    GPU=1 PACKED_AREA=$area PACKED_DECODER=$decoder node tests/packed-browser.js
  done
done
GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js
npm run readiness
```

For the parent contrast, copy only the candidate's test fixture, `tests/figure-weapon.js`, `tests/operator-pool-fixture.js`, `tests/weapon-pose-cost.js`, `tests/weapon-clearance.js` and display-contact reference `src/weapon-pose.js` into a detached parent checkout. The display-contact reference module is used only by the diagnostic fixtures in the parent; the parent's game continues using its original gun transforms. Set `BASELINE=1` for the close weapon fixture to report gaps instead of enforcing the candidate's contact gates. The arena harness's `BASELINE=1` mode records standalone counters; its historical pixel-identical optimization comparison is not appropriate for intentional visual changes. Compare recorded parent and candidate counters, not identical pixels.

## Contact tests

The five new Node tests exercise every original arsenal variant and eight rig paths (six cast figures, full and pooled built-in), from standing through sprint, strafe, crouch and ±1.45 rad aim, including 10,240 ready-pose samples with varying yaw, four sampled times per stance. The right palm/weapon contact threshold is 1 µm and the left is 45 mm; the existing steady-aim test additionally requires both contacts within 30 mm in its five named states. The pose and detailed/instanced world transform must match, including camera-independent third person and the original camera-relative first-person rendering. Another test checks the closest actual indexed mesh surface and right contact across prone and swaps. These are contact-point checks, not proof that every garment vertex stays outside every model surface.

On the independently installed candidate, all 10,240 ready-pose samples passed: maximum right error was below 0.001 mm and maximum left error was 37.876 mm. All 16 mesh variants have visible geometry within 45 mm of their two reference contacts on both mesh paths. The actual Training draw also passed the camera/anchor switch and the unarmed hide check.

## Full local regression suite

All 644 Node tests passed on the clean candidate (`--test-concurrency=2`, 312.37 s); no skipped, cancelled or failed test. Both 72,000-tick physics soaks passed. This includes the earlier rider contact, map streaming, room/worker, recovery, physics and all existing production guard tests. No hosted CI or live room deployment was used.

## Phase 01 – Package integrity

Two independent clean offline builds match byte for byte (`diff -qr dist` produced no differences). Both standalone pages pass the current approved production budgets (4 MiB raw, 2.75 MiB gzip), and the planner remains below 4 KiB gzip. Pinned dependency metadata and exact payload reconstruction checks passed (`node tests/release.js`). The older pre-expansion budget is not used to qualify these expanded builds.

| File | Raw bytes | gzip bytes | SHA-256 |
|---|---:|---:|---|
| Lebanon-Training.html | 3,626,107 | 2,089,565 | `e924ed89cab82b6720bae87d24ef868ff2716fbedaa2055834b72d5b7f80297e` |
| Lebanon-South.html | 3,330,261 | 2,460,414 | `c2f1b08b5ad43b146bba3182e1eaf2e45ad42ead9b21c71e3595fd4d16b72885` |
| Web planner | 7,461 | 3,320 | — |

Compared with the previous expanded build these add 903 and 627 gzip bytes, respectively.

## CPU-only pose/anchor diagnostic

360 sampled batches after 120 warm-up batches, on each of the exact parent and candidate, separately without browser/build/other tests. A batch includes the posed operator and obtaining the weapon transform. This measures animation CPU work and anchor transforms only; excludes rendering, skinning submission, streaming and network activity.

| Pose batch | Parent median / p95 (ms) | Candidate median / p95 (ms) |
|---|---:|---:|
| One full built-in | 0.0107 / 0.0267 | 0.0280 / 0.1090 |
| 40 pooled opponents | 0.1647 / 2.2027 | 0.2628 / 0.8035 |
| Six realistic figures | 0.0774 / 1.1236 | 0.1699 / 0.4613 |

The contact solve increases median pose CPU time. The p95 variation is a single local sample per revision and is not evidence of physical performance improvement. The actual arena draw counts and software renderer review are separately recorded below.

## Renderer contact and resource checks

The eight close poses ran with the actual detailed prop and batched overhead prop on software WebGL 2 and WebGPU. The maximum reference-contact gaps in the seven two-handed ready poses were:

| Renderer | Parent right / left | Candidate right / left |
|---|---:|---:|
| WebGL 2 | 165.403 / 277.229 mm | <0.001 / 11.874 mm |
| WebGPU | 165.382 / 277.229 mm | <0.001 / 11.874 mm |

The eighth pose, prone, passes the same right contact check; the left arm is intentionally on the ground for crawling and is not a fore-end contact. All eight close poses retained 19 fixture draw calls on both renderers. This is a controlled fixture, not a complete frame budget.

The 40-slot arena fixture kept three body geometry palettes (675,852 bytes WebGL 2, 810,444 bytes WebGPU), one material, 40 independent skeletons, and the same body draw counts and triangle counts on the parent and candidate. The visible rifles use one instance draw plus its shadow; no instances are drawn in the air phase. Both renderer paths reported the same draw/triangle results:

| Arena state | Body calls / triangles (unchanged, includes shadow) | Parent rifle calls / triangles | Candidate rifle calls / triangles |
|---|---:|---:|---:|
| 40 grounded | 80 / 277,440 | 2 / 8,640 | 2 / 22,400 |
| Airborne | 80 / 277,440 | 0 / 0 | 0 / 0 |
| 27 grounded after reassignment | 54 / 187,272 | 2 / 5,832 | 2 / 15,120 |
| 40 grounded again | 80 / 277,440 | 2 / 8,640 | 2 / 22,400 |

## Visual review

Inspected the parent and candidate remote side view, candidate ready elevation/depression, steep aim, sidearm crouch, prone, and the actual Training third-person and first-person/optic views on software WebGL 2. Checked the corresponding WebGPU remote side, steep aim, sidearm crouch and prone, and actual Training third-person and first-person/optic views. The rifle no longer floats away from the palm, the overhead sight now visibly joins the receiver (a detached preliminary optic was corrected before the final build), and the first-person sight aperture remains usable. The improved props remain stylized. At near-vertical depression the stock approaches the face; a full dynamic body/garment/weapon intersection review, slung weapon/backpack clearance and artist acceptance are still needed. These are agent-inspected software images, not human approval.

The packaged national Rain run (seed 961, battle area 209, WebGL 2 Low) passed on-demand map loading, Tripoli exploration, aircraft insertion, parachute landing and corrupt map recovery. Inspected the Tripoli street, canopy and touchdown views; no missing weapon/body or new obvious visual break in these samples. This is an offline local server run, not live multiplayer or a hardware/network performance test.

## Open dynamic clearance diagnostic

A follow-up Node diagnostic samples 168 end poses (eight rigs × seven pitch values, including +1.59 radians with visual recoil × three movement/stance states). It applies the actual skin transforms to head/neck-dominant vertices and checks the carbine stock/receiver's mesh-local solid cross sections. Counts include possible repeated seam vertices across samples, use a >2 mm interior-distance cutoff, and do not test all triangle intersections. Compare `BASELINE=1 node tests/weapon-clearance.js` in the parent with `node tests/weapon-clearance.js` in the candidate.

With fixed per-rig random seeds (two identical runs on each revision), the parent local weapon placement yielded 8,010 head/neck vertex hits with maximum estimated depth 44.461 mm; the candidate yielded 4,129 and 36.423 mm. However, poses with any hit increased from 51/168 to 58/168. There are still substantial intersections, including some newly affected poses, especially during near-vertical moving poses; this is a diagnostic, not a passing clipping gate. Next, tune the weapon origin and upper-body bend jointly, retaining the hand-contact and aim-direction thresholds. No claim of complete clothing, head, sling or helmet clearance.

## Browser timing investigation

The initial unchanged WebGPU batch passed Training native/fallback and South native but timed out waiting for South fallback's Start button (30 seconds); a repeat timed out at South native after Training native. The same unchanged parent also timed out at South native. The original full gameplay test on the candidate twice finished firing and reloading but missed the transient visible reload ring before its 30-second wait. The unchanged parent reproduced that same failure and the software renderer delayed key release across many automatic shots. These are open software timing issues, not physical frame-budget results.

The gameplay harness now uses its existing animation-clock hook to hold the frame after the first magazine decrement, and uses a pre-armed observer to hold at the same visible reload-ring interval before testing steady stroke updates. The real trusted keyboard/touch events still enter the game. The original assertions, 30-second timeouts and renderer selection stay in place; the new assertion also requires exactly 23/96 after one shot. No game clock or runtime changed. A separate packed-browser selector supports rerunning an individual page/decoder in a fresh process without changing the original batch or assertions.

With the revised test harness, the full packed gameplay run passed on both software renderers: first shot 23/96, reload 24/95, intermediate ring stable across six ticks of frozen simulation, then crouch, rain/firing/reload/pause audio, first-person vehicle throttle and brake, entry, seat switch, exit and engine start/stop. Reviewed the portrait touch and landscape keyboard reload screenshots. All full character and rider fixtures passed on both renderers, including missing, refused and damaged pack fallbacks and seated bike/quad/boat contacts. The unchanged four-case WebGL 2 packed offline matrix also passed, with no HTTP requests, page errors or physics digest mismatch.

All four WebGPU packed paths passed when each used its own fresh browser with the identical 30-second timeout and original assertions: Training native, South native (102 progress updates), Training fallback, South fallback (64 progress updates). Keep the batch startup timing concern open. Across both renderers, all eight page/decoder cases have passing evidence on this build, but not a clean full WebGPU batch.

Readiness remains 15 verified / 14 implemented-open / 1 prototype. The release-readiness assertion correctly rejects 15/30. No physical GPU/mobile/controller/HMD, assistive-technology, public network, or human art acceptance was performed; do not treat SwiftShader timing or this diagnostic as those gates.
