# Phase 01 and Phase 10 — Fit carried spares to the animated operator

2027-01-02. Candidate build `ff23ddf1b2ce494d`, based on live main `79a35f3961e92b9451da395f76b0f68f71f8a3c8` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Node 24.24.0. No new third-party assets, package dependency changes, combat authority changes, map changes or deployment.

## In-game change

The old slung-weapon transform uses world yaw and a fixed offset from the spine; it intersects clothing and backpacks and does not follow the bent torso. Both detailed and built-in/pooled operators now mount the spare on a torso-local surface, with a diagonal down-back orientation. The detailed rig measures the actual rear bind mesh around the ribs once per avatar; each weapon's geometry bounds determine its outward offset. Two original woven retention loops make the contact visible. They use a single additional instanced mesh, not one draw per operator. The loop ends intentionally enter the pack or vest, and the outside band fastens over the receiver; these are static retention props, not a simulated flexible sling.

The same stow path shows the local third-person player's carried main weapon while their sidearm or other main weapon is held. It excludes the first-person/aim-hidden camera, spectator, seat, boarded, down and prone poses. Remote stows continue to follow the server's disclosed equipment, including aircraft insertion where already visible. An empty first main slot no longer hides a spare when the pistol is held. The current protocol carries one visible spare; it does not display two spare main guns at once.

## Geometry regression

`node tests/slung-weapon.js` and `BASELINE=1 node tests/slung-weapon.js` exercise all twelve original long gun meshes, six cast rigs, full and pooled built-in rigs, eleven states, and twelve time samples per state. The baseline reconstructs the previous yaw-only transform on the same animated skinned body poses to isolate the change. The test recovers the convex box/chamfer components from the actual merged weapon mesh, fails if the layout is not recognized, and evaluates all skinned body vertices (including clothes/pack) deeper than 2 mm inside any component. States include sprint, crouch, both strafes, reverse, jump, free fall, chute, slopes and transitions. Tests also enforce at least 200 mm sampled flat-ground clearance and verify that the retention loop and spare share the instance matrix and reset when reused.

| 12,672 pose/weapon samples | Previous transform | Candidate |
|---|---:|---:|
| Poses containing any component interior vertex | 12,336 | 0 |
| Exact component interior vertex hits | 479,530 | 0 |
| Central receiver probe affected poses | 11,640 | 0 |
| Central receiver probe hits | 180,096 | 0 |
| Deepest central receiver probe | 44.373 mm | 0 mm |
| Minimum flat-ground gun vertex height | 487.386 mm | 291.688 mm |

The candidate has 174 broad bounding-box affected poses with 466 vertices outside the actual convex components. These are not interior hits. This is sampled vertex-in-solid evidence, not a proof of complete triangle/triangle clearance; straps intentionally contact the body and were not evaluated by this weapon-only penetration metric. Held weapons/attachments, wet clothing and complete animation/sling visual acceptance still require review.

## Resource costs and package

Retention geometry is 144 vertices, 72 triangles and 6,768 bytes of indexed attributes. At a 150-player capacity the instance matrices are 9,600 bytes. One extra instanced draw per active render pass when spare guns are visible, none without visible spares; 72 triangles per visible instance per pass. Existing rifle batches, body geometry, collision and texture counts are unchanged. The CPU/GPU timing and physical-device gate is not inferred from these allocations.

| Page | Raw bytes | Gzip bytes |
|---|---:|---:|
| Training | 3,629,753 | 2,091,335 |
| South | 3,332,320 | 2,461,739 |
| Approved strict upper limit | 4,194,304 | 2,883,584 |

Two independent pinned installs/builds produced byte-identical `dist` trees (the first simultaneous rebuild was killed by resource pressure; retry on the independently installed tree passed).

Two independent clean offline builds match byte for byte

Both standalone pages pass the current approved production budgets

Pinned dependency metadata and exact payload reconstruction checks passed

`node tests/release.js` and `node tests/production-package.js` pass on this build, including the source fingerprint, reconstruction, notices, original pinned dependencies and current approved package budgets. The web planner remains 7,461 raw / 3,320 gzip bytes. Both packages exceed the historical gzip thresholds. Vite retains its main-chunk size warning.

## Software renderer and visual review

Chromium 143.0.7499.0 with SwiftShader. Both software WebGL 2 and WebGPU passed `tests/figure-sling.js`: standing, sprinting, crouch walk, sideways and parachute views, three realistic and two built-in/pooled operators. All five carried spares occupy three weapon batches and one five-instance retention batch. Clearing the stage removes every spare and loop. The rear, side and crouch views show the weapon held at the pack rather than embedded, and the spare follows the lean of the torso. In the chute fixture the original arms-raised pose and diagonal stow are visible; it is not a complete airborne gear interaction test.

The same stage in the exact parent checkout (`BASELINE=1`, only the two fixture files copied over) reproduces upright/floating or embedded spares during crouch. The new rear/side stance is visually attached and gun orientation follows the moving body on both renderers.

| Fixture | Parent WebGL 2 | Candidate WebGL 2 | Candidate WebGPU |
|---|---:|---:|---:|
| Standing/sprint/crouch/strafe render calls | 29 | 31 | 31 |
| Standing/sprint/crouch/strafe triangles | 91,699 | 92,419 | 92,419 |
| Parachute render calls | 19 | 21 | 21 |
| Parachute triangles | 90,779 | 91,499 | 91,499 |

The first software WebGL 2 run under memory contention crashed during the fourth screenshot. The initial WebGPU invocation without the explicit SwiftShader Vulkan ICD rendered a blank frame. With the explicit ICD and lower test concurrency, both unchanged visual assertions and all five screenshot captures passed. These are software rendering resource counters and agent visual review, not hardware evidence or human art sign-off.

## Regression suite and actual district match

The exact source build passes all 659 Node tests (0 failures, skips or cancellations) with `node --test --test-concurrency=2 tests/*.test.js` in 864.527 s under shared-host load. An initial uncapped parallel run was interrupted after 271 passing test records to recover memory when the simultaneous independent build and browser run failed; that is not a full result. Both unchanged physics soaks complete 72,000 ticks.

The actual Downtown Sabotage 3D route on both software WebGL 2 and WebGPU opens the buy panel, buys the SMG, switches to the pistol, submits exactly one local slung SMG and one retention-loop instance, hides both in first person, restores both in third person, switches back to the main weapon, and clears the spare on restart. Reviewed the actual third-person and first-person screenshots on both software renderer paths. The test observes real renderer submissions via a test-only Vite transform; the shipped code has no debug hook. A prior attempt timed out clicking Done after a buy, so the fixture now closes the inventory only when Done is still visible; the production input and clocks are unchanged. The entire retry passed, including no browser errors. The first WebGPU district run timed out waiting for the initial match menu; its isolated retry passed all seven submission checks and restart (no browser errors). The standalone five-view WebGPU fixture above also passed independently.

## Offline browser startup checks

All four Training paths (software WebGL 2 and WebGPU, native and legacy decoding), and WebGL 2 South native decoding, passed `tests/packed-browser.js` (including exact physics fingerprints and no external requests). The initial South WebGL 2 legacy startup timed out at its unchanged 30-second deadline during parallel testing; the isolated retry passed. South WebGPU native and legacy both timed out at the same deadline, including isolated retries; the native retry resolved the enabled Start control at the edge of the deadline but the assertion still failed. No threshold was changed. Both native and legacy WebGPU South startup deadlines also fail when run independently against the exact parent package `52709e3b7f1a5842` in this run, without a reported renderer exception. This reproduces the pre-existing timing concern rather than establishing a new candidate-only failure. Retain that concern rather than treating standalone package integrity as browser startup acceptance.

## Connected national map

`WEATHER=Rain SEED=961 BATTLE_AREA=209 GPU=0 node tests/national-browser.js` passed on the exact packaged build. Tripoli exploration (34.4363 / 35.8382), on-demand national-map retrieval, 100-player aircraft insertion, free fall, canopy descent, 100 HP touchdown and corrupt-map recovery all pass. Reviewed the rainy landed scene. This is local software browser behavior, not public networking or physical-device qualification.

## Local reproduction

```sh
npm ci --prefer-offline --fetch-retries=0
npm run preview:offline
node tests/release.js
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
node tests/slung-weapon.js
BASELINE=1 node tests/slung-weapon.js
npm run soak
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
for gpu in 0 1; do
  GPU=$gpu OUT=/tmp/brl-sling-$gpu node tests/figure-sling.js
  GPU=$gpu OUT=/tmp/brl-sling-match-$gpu node tests/slung-weapon-browser.js
done
for gpu in 0 1; do
  for area in Training South; do
    for decoder in native fallback; do
      GPU=$gpu PACKED_AREA=$area PACKED_DECODER=$decoder node tests/packed-browser.js
    done
  done
done
# Run the same South WebGPU commands on the exact parent to compare the deadline.
mkdir -p /tmp/brl-sling-national
GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 OUT=/tmp/brl-sling-national node tests/national-browser.js
npm run readiness
```

Phase 10 stays implemented/open. Software-renderer visuals do not replace physical GPU, thermal, input, memory, human art and full network qualification. No hosted CI or publication.
