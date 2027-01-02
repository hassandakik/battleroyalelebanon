# Phase 01 and Phase 10 — Clear the held arsenal and pose the equipped foregrip

2027-01-02. Build `9b1a211b16b9fd6c` starts from live main `166b1cf0751d04fd240e756213940bfefec36878` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` verified in its ancestry. Node 24.24.0. The connected national map, local recovery, qualification, movement and combat authority remain unchanged. No assets or dependencies were added, and the game is not published by this change.

## In-game change

The held long weapon now sits farther outside the shoulder and chest line, rather than overlapping torso clothes and pouches, and the sidearm stays clear of the head at elevation and the torso at depression. Both realistic and built-in/pooled rigs use the actual left shoulder and combined forearm/palm reach to constrain the weapon's longitudinal and vertical placement, preserving the lateral separation wherever the arm can reach. The pitch-dependent elbow pole and palm-centre offsets move the glove/forearm approach away from weapon surfaces. Bone lengths, yaw and aim pitch are preserved. The trigger hand remains the common display anchor.

Collecting or buying the existing foregrip now leads the local operator's left palm to the actual visible forward grip. The grip contact is ignored for sidearms (which have no foregrip model); losing the fitting restores the normal support point. Only local inventory drives this pose; the existing remote disclosure protocol remains unchanged. First-person camera treatment, recoil, sight rays, ballistics, inventory rules and authority are unchanged.

## Geometry probe

`node tests/held-geometry.js` evaluates 325,248 pose/weapon samples: all 16 base guns on the detailed and instanced paths, 12 detailed long guns with their equipped foregrip, six realistic rigs plus built-in full and pooled rigs, eleven pitches from -1.59 to +1.59 rad, seven motions (including sprint, crouch, both strafes, reverse, jump), and twelve samples per motion. `QUICK=1` reduces this to five pitches and four time samples (49,280). The parent comparison copies the same diagnostic and `tests/slung-weapon.js` into an independent checkout of `166b1cf`; the parent ignores the new grip argument, as it did in gameplay.

The diagnostic uses each actual merged box/chamfer component's convex planes, plus the detailed optional optic, foregrip (when equipped), muzzle devices, and built-in magazines/scopes. Optional optic and muzzle geometry are treated as a conservative union even when actual inventory would show only one muzzle device. Each sampled skinned vertex is grouped by dominant combined skin weight: head/neck; chest/waist/legs/body clothing; collar/upper arm; forearm; or hand. Vertices deeper than 2 mm inside any component count once per pose/weapon. Hand/grip contact is intentional; not every arm intersection is visually acceptable. Mesh seams can duplicate vertices. Sampled vertex-in-solid tests are not complete continuous triangle/triangle intersection or motion sign-off.

### Full comparison (325,248 poses on each build)

Counts and depths are sampled, not complete mesh collision. Depth is millimetres.

| Dominant group | Parent affected poses | Candidate affected poses | Parent vertex hits | Candidate vertex hits | Parent max mm | Candidate max mm |
|---|---:|---:|---:|---:|---:|---:|
| Body/clothing/legs | 169,377 | 2,230 | 4,075,250 | 20,401 | 64.596 | 22.311 |
| Head/neck | 1,916 | 0 | 35,342 | 0 | 20.750 | 0 |
| Upper arm/collar | 102,283 | 84,756 | 955,053 | 614,764 | 43.723 | 44.163 |
| Forearm | 116,454 | 115,680 | 1,414,464 | 2,065,982 | 44.499 | 44.500 |
| Hands (intentional contacts included) | 325,248 | 325,248 | 80,112,915 | 38,442,724 | 44.492 | 30.161 |

Every sampled head/neck vertex and every body/clothing/leg vertex for all twelve long guns clears the 2 mm interior criterion (including the equipped foregrip). Sidearms account for the remaining 2,230 affected body poses (0.686% of total). Some forearm vertex hit counts and maximum upper-arm depths increase; that is a limitation of this pose, not a full clearance pass. The optional attachment union accounts for 167 body hits, all sidearms. Remaining sidearm/forearm intersections and animation transitions require further geometry and art work.

The quick test (49,280 poses) compares 27,514 to 398 body-affected poses, 659,397 to 3,699 body vertex hits, 58.652 to 17.960 mm maximum body depth, and 356 to zero affected head poses. It gates zero long-gun body hits, zero head hits, fewer than 1% sidearm/body-affected poses overall and less than 20/40/45 mm body/upper/forearm maximum depths. These are incremental regression guards for this sample set, not replacement production thresholds. It also retains the established palm/weapon contact tests.

`node --test tests/weapon-pose.test.js`: eight tests passed, covering 10,240 normal samples (worst left gap 19.643 mm, right under 1 µm), the 7,392-point carbine head/hand regression, 5,760 equipped sample pairs (worst support-palm gap under 1 µm) and 40 skinned support-glove proximity observations (under 4 mm to the mounted grip).

## Reviewed local browser visuals

With Chromium 143.0.7499.0, `GPU=0/1 CHROME=<local chromium> VK_ICD_FILENAMES=<SwiftShader ICD> OUT=<local output> node tests/figure-weapon.js`, each renderer produced 14 views (two realistic costumes and two built-in/full and pooled models per view); all assertions and error checks passed. Reviewed the captures from both paths: standard front and side, raised/lowered and extreme aim, sprint and strafe, kneeling, pistol and foregrip configurations, and prone. Rendered grips remain close to the hands and long guns move away from the chest. Steep down still shows awkward elbow posture; the prone fixture intentionally skips the support-hand contact gate (measured 806 mm), so prone support contact is explicitly unresolved. No new production art or physical-device sign-off.

The four-operator detailed carbine view costs 19 calls and 76,255 triangles; the equipped bolt view costs 23 calls and 77,135 triangles; the equipped carbine with four optics costs 31 calls and 77,167 triangles. These are measured fixture totals, not an isolated per-attachment cost comparison because the weapons and poses differ. The pose itself changes no mesh or draw submission; the visible foregrip geometry was already present in gameplay. The CPU-only `node tests/weapon-pose-cost.js` parent/candidate 360-sample median: one own rig 0.0165/0.0188 ms; 40 pooled rigs 0.2598/0.2584 ms; six realistic rigs 0.1285/0.1533 ms (shared executor load; p95s noisy, not a hardware frame budget).

`GPU=0/1 CHROME=<local chromium> VK_ICD_FILENAMES=<SwiftShader ICD> OUT=<local output> node tests/held-grip-browser.js` on the actual local Training route passed on both software renderers: collect supplies, show grip, switch to pistol, return to carbine, toggle first/third person and restart with no grip; the visible attachment and palm contact followed actual inventory and view state. The before/after gameplay captures were reviewed, including the software WebGPU sidearm, third-person return and reset. It exercises the Low built-in local avatar; the detailed avatars are exercised in the separate geometry and fixture runs.

## Package qualification (Phase 01)

Two independent clean offline builds match byte for byte. Both standalone pages pass the current approved production budgets. Pinned dependency metadata and exact payload reconstruction checks passed.

`npm ci --offline --no-audit --no-fund && npm run preview:offline` in each checkout, then `diff -qr <first>/dist <second>/dist`, `node tests/production-package.js` and `node tests/release.js`. The artifact build ID is `9b1a211b16b9fd6c`. Training: 3,630,327 raw / 2,091,646 gzip bytes. South: 3,332,450 raw / 2,461,828 gzip bytes. Web planner: 7,461 raw / 3,320 gzip bytes. Current approved standalone maxima: 4 MiB raw / 2.75 MiB gzip; no limits changed.

## Local regression run

`node --test --test-concurrency=2 tests/*.test.js`: 662 tests, 661 passed, one cancelled by the unchanged 30-second timeout in the final-snapshot/replacement test in `tests/worker-recovery.test.js`, zero assertion failures. All new held-weapon tests passed, including the 49,280-pose regression. The current combined run did not pass as a whole. An isolated four-case worker file retry on the candidate passed three cases and timed out again on final snapshot/replacement (30.305 s). The exact base source `166b1cf` reproduced the same unchanged 30-second cancellation in the isolated named case (31.256 s elapsed). This is an unresolved existing worker timing gate, not evidence of a regression caused by the purely renderer-side held-weapon change. Phase 23 and the affected round acceptance remain open; keep the timeout unchanged and investigate connected-match completion performance. `npm run soak` completed two deterministic passes of 72,000 physics ticks each.

`npm run readiness` returns 15/30 documented verifications; `node tests/readiness.js --release` exits 1. Phase 10 remains implemented/open, the unchanged production requirement still includes human visual review and physical-device qualification. Do not use software rendering measurements as hardware evidence.

Local Chromium 143.0.7499.0 offline package smoke (`GPU=0/1 PACKED_AREA=Training/South PACKED_DECODER=native/fallback node tests/packed-browser.js`, fresh browser per path): seven of eight paths passed, including both South WebGL 2 paths and the South software WebGPU fallback path. South native WebGPU did not enable Start in 30 seconds (no page errors captured, diagnostic evaluation timed out); the same startup deadline was previously documented in the slung-weapon report. No timing threshold was changed.

The exact packaged national route also passed `GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 CHROME=<local chromium> OUT=<local output> node tests/national-browser.js`: all 27 destinations in atlas, lazy Tripoli map load, Sidon 100-player aircraft insertion/free fall, parachute and touchdown at HP 100, corrupt-map recovery into Training. Reviewed six screenshots (atlas, Tripoli, insertion, free fall, parachute and landed); the insertion capture shows the countdown UI over sky, so is not an aircraft-mesh art acceptance. No national map data, connectivity or recovery implementation changed.

The isolated South native WebGPU comparison was repeated using the byte-identified exact parent package (source matches `166b1cf`, build `ff23ddf1b2ce494d`) and then the candidate package. Both timed out waiting for Start at the unchanged 30-second deadline. This reproduces the unresolved software startup timing limitation on the parent and candidate; it is not physical-device validation or a passing South native route.
