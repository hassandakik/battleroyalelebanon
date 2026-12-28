# Rejected shared-physics browser opt-in cache · Phases 03, 04, 23

2026-12-28 · Linux / Node 24.24.0 · build ae418cc45cfcc8e3 · exact parent eccbf2afa03631b49cbeff8518a6198c2800ae42, Windows integration 2b98a32 confirmed in history.

**Intermediate trial ae418cc45cfcc8e3, not the committed build.** Even after disabling authority caching, replacing direct internal source reads with helper calls in the shared physics module left concerning repeated local timing failures. The final wrapper strategy restores the entire src/physics.js file byte for byte. Reproduce this intermediate trial in an isolated exact parent export by decoding [the trial source patch](rejected-shared-pose.patch.gz.base64) with base64 -d and gzip -dc, then git apply.

## Intermediate code and regression guard

The browser explicitly opts in to reading one authoritative Rapier translation per world step; independent public pose vectors preserve their Rapier type and mutability. Every world step invalidates the cached vector. Internal read-only consumers share the pose; stance and ray probes receive a fresh copy. The default authority retained direct WASM reads and full collision queries, but still used the refactored shared source rather than the exact parent file. We rejected both the combined high-air query guard plus universal cache and the authority-cache-only variant after repeated Baalbek worker timing failures against a passing instrumented parent. No timing gates were lowered. The earlier trial's precise data, source diff, deterministic parity and failed timing results are retained separately in [air-pose-trial.md](air-pose-trial.md).

`node --test tests/pose-cache.test.js tests/worker-workload.test.js` verifies mutable independent vectors, refresh on stance/nudge/shift/reset/walk, uncached default direct reads, 3,600 exact cached/uncached movement ticks with crouch, vault, reset, shift and support/clearance probes, and exact profiled/unprofiled match outputs with 30/3 attempted commands. The worker instrumentation is opt-in, internal only; thread CPU, queue and command attempt measurements do not change the original credits, ordering, fallbacks or timing thresholds. Missing CPU accounting uses null rather than wall time.

## Matched CPU-only diagnostics

Run `node tests/pose-read-cost.js` on the candidate, and copy only that diagnostic to an exact parent export. The parent ignores the extra cache argument. Three alternating independent processes per side, 24,000 simulation ticks and 192,000 external reads per sample. All six output digests equal 1b4e36a1f0f778eaf5df9f339a4d2a697e396d0aa9392673ec837136af4c4906. Translation calls, including simulation code: 240,114 → 24,113 (89.96% fewer); median repeated external read elapsed (not stepping or hashing) 141.513 → 13.182 ms (90.69% lower). Parent totals 141.513/133.899/146.380 ms; opt-in client totals 13.182/10.360/15.255 ms. This synthetic Node CPU benchmark does not establish browser FPS or graphics/GPU gains.

Run `AREA=212 BATCH=1 PROFILE=1 DIGEST=1 QUERIES=1 node tests/roof-room-cost.js`, also areas 0, 1, 100, 200 and 208. Final authority's 57,600 paired human snapshots across 16-human/24-bot fixed-seed matches match the exact parent's output digests, alive/air tick counts, world and air steps, shared roof bytes and **all four measured Rapier query/read counts**. This verifies no authority caching or airborne query shortcut remains. No room speedup claimed. Raw matched samples: [shared-pose-trial-samples.json](shared-pose-trial-samples.json).

## Selected build regression qualification

- `npm run check:local` and `node tests/production-package.js` passed 266 tests and unchanged packaging gates on this selected candidate. `node tests/physics-size.js --suite` passed the same 266 tests using reduced Rapier, plus the existing 169,200 paired movement ticks and 360 paired roof contact ticks. Four default direct-read 72,000-tick soaks passed (two per implementation, `npm run soak` for full Rapier). An additional `POSE_CACHE=1 npm run soak` completed both 72,000-tick full-Rapier passes with the browser cache enabled. The new 3,600-tick cached/uncached parity test runs in both suites.
- Two independent successful clean offline builds and the working build were byte-identical. One parallel clean build was killed (137); recreated the independent export and reran, without lowering any check. South 1,255,114 gzip bytes, Training 862,697; national index unchanged. Build hashes: South bf73919415ac3a24cd3aa08a8decfd6b24962fd62ccb06ff54b80d7cfa91c173; Training 5e44cad1d19d2a9a3565f9abf37a5823f475be9a4012d8dc92729bb813049747..
- Packed Chromium launch attempted on this exact build; executable missing, AF_UNIX denied. No new browser behavior beyond the local CPU-side logic tests; no new raster reviews, physical performance, GPU memory or thermal evidence.

- Both `node --expose-gc tests/national-route.js` and `POSE_CACHE=1 node --expose-gc tests/national-route.js` completed the same 794.210 km national return circuit, 16,587 collision probes, 115 shifts, 24 max live terrain tiles, 16 chunks, six doors, 1,776 collision descriptors and four attached fleet roots. Every logged deterministic route and resource-count field matched at every stop. [Raw route samples](shared-pose-trial-route.json); heap and RSS samples are software observations, not physical-memory budgets.

## Intermediate and contemporaneous parent test results

Protocol: same profiler enabled, 16 humans and 24 bots. All 16 landed in each run. The selected/ control names in raw data refer to intermediate ae418cc45cfcc8e3 and instrumented parent, respectively. [Raw worker results](shared-pose-trial-room-traces.json).

| Run | Worker p95 ms | Max interval ms | Worker drift ms | Final maximum debt | Gate |
|---|---:|---:|---:|---:|---|
| selected-212-60 | 55.406 | 202.222 | 4.023 | 1 | pass |
| selected-212-30 | 61.110 | 375.996 | 547.540 | 11 | incomplete worker trace |
| selected-208-30 | 61.653 | 324.523 | 149.040 | 3 | worker clock gate |
| selected-200-30 | 59.317 | 199.902 | 97.687 | 3 | worker clock gate |
| control-212-30 | 58.433 | 130.420 | 0.352 | 1 | pass |
| control-208-30 | 60.651 | 310.919 | 499.403 | 10 | incomplete worker trace |
| control-200-30 | 59.476 | 212.870 | 114.231 | 3 | worker clock gate |
| selected-212-30-repeat | 60.885 | 268.817 | 401.063 | 9 | worker clock gate |

The intermediate Baalbek 60-second gate passed 55.406 ms, but both 30-second repeats failed. The parent also failed the subsequent Tripoli and Downtown checks, confirming that variability is not confined to the candidate; nevertheless the safest option was to restore the shared physics source completely rather than leave uncertainty about hot-path indirection. Intermediate 100-client arena fault test passed (p95 53.63 ms, drift -0.32 ms, 602 ticks, 65 kB/s/client); [raw output](shared-pose-trial-arena-100.txt). All results preserved, no authority cache or guard retained. The final implementation isolates the cache in the browser-only facade.
