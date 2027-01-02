# Phase 10 realistic rider contact and WebGPU alignment

2027-01-02. Build `a6684466bca29673` from live main `9ff315f92b575fa3e4eca0bcd217b579ffef0e18`, retaining Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` and the concurrent second expansion. Local Debian 13 x86-64, Chromium 143.0.7499.0 (SwiftShader software rendering) and Node 24.24.0 only. No hardware, hosted CI, deployment or publication.

## Phase 10 – Regression and fixes

- The previous built-in operator verification remains in `evidence/operator.md` for its own build. The realistic pack added by #13 uses a three-byte normalized RGB vertex attribute. WebGPU requires an array stride divisible by four. On the parent, `tests/figure-rider.js` produced a white frame and the browser logged `Vertex buffer arrayStride (3) is not a multiple of 4` and invalid render pipeline/command-buffer warnings. The new test for opaque, normalized four-byte colours also fails against the parent (item size 3 instead of 4).
- Use normalized RGBA with alpha 255. Outfit RGB calculations, mesh positions, UVs, rig and recorded motions are unchanged. Across all six meshes there are 38,559 vertices. Each fully populated outfit costs 38,559 more vertex-colour bytes (at most 154,236 bytes for four named outfits across the six meshes), excluding driver overhead. This is a calculated buffer size, not measured GPU allocation. No additional draw calls or triangles in the rider fixture.
- The realistic rider's fixed wrist target was unrelated to actual grips. In the saddle path the elbow pole shared scratch storage with the reach direction and was overwritten. Preserve the pole before writing direction, provide a stable fallback for parallel poles and solve the palm offset four times against the actual grip in chassis coordinates. The own-player and observed-rider paths receive that same target. Built-in rig poses and authority physics remain unchanged.
- Reviewed before/after pictures of Bike, Quad and Boat (male and female figures, two outfits and opposite bank directions). The hands and bent elbows now line up with the controls. Both software renderer paths draw the scene with the expected triangles and visible contact shadows; the parent WebGPU image was all white. The isolated stage deliberately elevates/chassis-tilts the models above the test plane; it is a pose test, not a tyre-contact or boat-draft test. Lower-body seat/foot placement and all garment/weapon clipping need further review. A palm anchor inside the grip tolerance does not qualify finger wrapping.

| Rider fixture (2 figures each) | Parent WebGL 2 max gap | Candidate WebGL 2 and WebGPU max gap | Draw calls / triangles (both candidate paths) |
|---|---:|---:|---:|
| Bike | 293.12 mm | 2.003 mm | 19 / 34,559 |
| Quad | 266.96 mm | 1.286 mm | 27 / 36,111 |
| Boat | 285.98 mm | 3.016 mm | 15 / 34,607 |

Both software renderer paths draw the realistic riders. The new 10 mm palm-contact regression gate is checked by the same script on both. 108 palm contact samples in Node cover all six pack figures, both palms, three vehicles and three yaw/tilt/bank combinations, entering from a moving aim pose. Worst error 3.016 mm; every elbow was at least 80 mm below its shoulder. The original parent fails at the first Bike palm (277.07 mm). The full character-format, animated pose, weapon hand, foot-contact, palette and fallback targeted suite passed 15/15.

## Phase 01 – Local package integrity

Two independent detached copies of the live parent received the exact source diff and separately ran `npm ci --prefer-offline --fetch-retries=0`, `npm run preview:offline` and `node tests/production-package.js` (which invokes release payload validation). `diff -qr dist` was empty. The pack binary and its licensing notices were inherited, unchanged. No thresholds were modified in this run.

| File | Raw bytes | gzip bytes | SHA-256 |
|---|---:|---:|---|
| Lebanon-Training.html | 3,621,499 | 2,087,520 | `c0a8a9776e58071f34acb78b59f5becc6799e3dbbfe039556a1fb17cede972fa` |
| Lebanon-South.html | 3,328,541 | 2,458,972 | `af027482dffc0e02acde6866a8fe63c7787056ddd32f1f9ac37d909d70e904b3` |
| Web planner | 7,461 | 3,320 | — |

Both offline pages meet the checked-in 4 MiB raw / 2.75 MiB gzip limits approved during the preceding expansion. They exceed the earlier 1.5 MiB gzip target; do not treat the old size evidence as current or claim that historical target has been met.

## Reproduce

Set `CHROME` to the local Chromium binary, `VK_ICD_FILENAMES` to the local SwiftShader ICD for GPU=1 on Linux. On a fresh parent copy apply the new source/test diff. Run:

- `node --test tests/cast.test.js tests/rider-grip.test.js`
- `GPU=0 OUT=/tmp/rider-gl node tests/figure-rider.js` and `GPU=1 OUT=/tmp/rider-gpu node tests/figure-rider.js`. To reproduce the unaligned vertex buffer warning run the same new fixture and browser script against the unchanged parent source with `TRACE=1 GPU=1`. Compare the three screenshots for each candidate renderer with the parent WebGL 2 screenshots. The script deliberately fails on blank screenshots or validation warnings.
- `FIGURE=1 GPU=0 OUT=/tmp/grade-ride node tests/grade-ride.js` and repeat `GPU=1` (create output directory first). The extended fixture uses actual touch Ride and keyboard exit, one uphill and one downhill in Downtown free roam, and checks the first rendered seat frame.

Physical-device and complete clothing and animation review remain open. Review seated feet and remote-player stances; measure resource use with pack assets and quality changes on the real device matrix. Then revisit the Low-resolution wet/dusk road drive. Phase 10 is implemented/open, not verified on this build. Earlier map and room results remain scoped to their documented builds.

### Integrated play checks

The Medium-quality Downtown uphill and downhill browser route passed on both renderer paths with the realistic local avatar. All eight palm measurements on the first rendered seat frames were within 0.588 mm. The rider root matched the chassis seat position exactly; the maximum reported orientation difference was 4.22e-8 radians. Both touch boarding and keyboard exit returned to free, grounded play. Reviewed all four captures. Both physics soaks on the final candidate completed 72,000 ticks each. Readiness reports 15/30 and the release gate correctly refuses the candidate.

### Broader regression checks

- On the same candidate source in an independent clean install, `node --test --test-concurrency=3 tests/*.test.js` reported 637 tests: 636 passed, zero assertion failures, one cancelled by the existing 30-second timeout in `tests/worker-recovery.test.js` ("completed connected match keeps its final snapshot and exits cleanly before a replacement"). Retrying that exact test with `node --test --test-name-pattern='completed connected match keeps its final snapshot' tests/worker-recovery.test.js` passed in 29.745 seconds. The whole-suite run did not pass; the near-limit timing warrants an uncontended repeat, not a looser timeout.
- Full realistic figure browser fixture (`GPU=0/1 node tests/figure-browser.js`) passed on both software paths, including absent, refused, HTML, damaged and truncated packs. Inspected the WebGPU posture montage and the WebGL 2 close-up. The ten-figure comparison reports 71,523 built-in vs 165,005 realistic triangles. Best of three software samples: WebGL 2 1,157.4 vs 1,649.7 ms/frame and WebGPU 1,164.3 vs 1,756.6 ms/frame. These are diagnostics from a contended CPU/SwiftShader host, **not** evidence of acceptable frame times or real device budgets.

Reviewed captures: [rider comparison](realistic-rider-a6684466.jpg) (left: parent WebGL 2, centre: candidate WebGL 2, right: candidate WebGPU) and [integrated Downtown grade route](realistic-grade-a6684466.jpg) (left: WebGL 2, right: WebGPU). These reduced contact sheets supplement, rather than replace, the reproducible full-size screenshots.

- Offline file tests (`GPU=0/1 node tests/packed-browser.js` on the second byte-identical dist) exercised both pages, native and legacy decompression, pinned physics hashes and zero HTTP requests. The original concurrent WebGL 2 attempt timed out at South startup after Training succeeded; the sequential WebGL 2 retry passed all four combinations. Sequential WebGPU passed Training native/fallback and South native, but South fallback timed out at the unchanged 30-second startup watchdog. A fresh browser exercising only the South fallback combination (same assertions and timeouts, temporary copy limited to that case) passed, recording 77 monotonic progress updates. All eight combinations passed across attempts; the all-in-one WebGPU run did not. Keep the startup timing concern open, particularly on slower real devices.
- Packaged national WebGL 2 regression: `GPU=0 WEATHER=Rain SEED=961 BATTLE_AREA=209 node tests/national-browser.js` passed on the byte-identical build. Verified 27 selector entries, on-demand national data, Tripoli exploration at 34.4363 / 35.8382, aircraft exit into the 100-participant match, parachute at 24 m, healthy touchdown (HP 100), and deliberate truncated map recovery into training. Inspected rain chute and touchdown captures. This is a software browser check of the preserved national route, not a new Phase 16/22/23 qualification.
