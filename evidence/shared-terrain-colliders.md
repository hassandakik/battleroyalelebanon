# Shared cooked terrain shapes in connected rooms

2026-12-29. Started from live main `7177c47b0b435b7c318ec6642b6b30d391e69aeb` and confirmed Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

With `BRL_TERRAIN_POOL=1`, the connected South and national room worker reuses immutable cooked terrain shapes across player physics worlds. Each world still creates and removes its own collider at the same position and in the same order. The match keeps at most 16 reusable shapes, evicts the least recently used entry and frees the cached wrappers on close. Existing colliders retain their native references after eviction. Tests use the Rapier version pinned by the application. Review the borrowed native shape lifetime when upgrading Rapier.

## Exact collision checks

Run `node --test tests/terrain-colliders.test.js` with the locked dependencies. Two independent worlds use the same cooked mesh with internal-edge correction enabled. Ground rays stay exact after eviction and cache close, each world can change its collider independently, and an evicted descriptor can cook again. Terrain collision flags and geometry, residence radius, insertion order and simulation rates are preserved. Browser-side streaming continues to use normal per-world descriptors.

Use `xz -dc evidence/baalbek-generated-replay.json.xz > /tmp/baalbek.json` and `node tests/replay-room.js /tmp/baalbek.json`. The candidate matched all 1,206 report digests. It separately matched every report in [the 903-tick Baalbek capture](vehicle-seat-elimination.md). To collect another capture run `AREA=212 DURATION=45 BRL_REPLAY_FILE=/tmp/baalbek.json node tests/national-room-load.js` with a packaged build.

## Reproducing cook counts and process memory

With Node 24.24.0 and the same lockfile in both trees, run the following from each checkout in a fresh process. Use the same input path in both runs and alternate the two checkouts. Prefix the candidate command with `BRL_TERRAIN_POOL=1`; use the unprefixed command for the parent or current default. The counter includes terrain and roof triangle meshes and is diagnostic. maxRSS covers the entire replay process in KiB.

```sh
node --input-type=module - /tmp/baalbek.json <<'JS'
import { readFileSync } from 'node:fs'
import { TriMesh } from '@dimforge/rapier3d-compat'
import { replayDistrict } from './tests/replay-room.js'
const intoRaw = TriMesh.prototype.intoRaw
let cooks = 0
TriMesh.prototype.intoRaw = function () {
  cooks++
  return intoRaw.call(this)
}
const trace = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const { steps, digest, costP95, costMax } = replayDistrict(trace, { detail: true })
console.log({ steps, digest, cooks, costP95, costMax, peakRssKiB: process.resourceUsage().maxRSS })
JS
```

Three alternating process pairs on the checked-in 1,206-tick trace all matched the same final digest. Mesh cooks fell from 477 to 322 in every pair (32.5%). Parent peak RSS was 351,452 / 353,264 / 351,996 KiB. Candidate peak RSS was 312,648 / 320,252 / 316,364 KiB. The median dropped by 35,632 KiB (34.8 MiB). The corresponding instrumented replay p95 ranges were 4.34–5.04 ms and 5.04–7.76 ms. This demonstrates less mesh construction and lower process peak memory for the fixed replay. Whole-room clock qualification remains open. On the final guarded build, the same replay verified 477 cooks with the default and 322 with `BRL_TERRAIN_POOL=1`, with identical reports.

## Local package checks

Build `b264128171261c69` passed `npm run check:local` with all 339 Node tests and the packaged release inspection. Both standalone size limits passed. South measured 1,257,797 gzip bytes (494 below its cap), and Training measured 871,142 gzip bytes. Reused the existing pinned dependencies. No actual device or public internet timing evidence was collected.

## Room clock

Run `AREA=212 DURATION=30 node tests/national-room-load.js` with the existing thresholds. Prefix with `BRL_TERRAIN_POOL=1` to enable the cache. All runs landed sixteen scripted clients among 24 bots.

| Build and workload | Worker p95 | Worker drift | Worker intervals recorded | Final debt | Outcome |
| --- | ---: | ---: | ---: | ---: | --- |
| Cache enabled, first 45 s | 66.79 ms | +899.48 ms | 883 | 19 | Failed worker trace gate |
| Exact parent, 30 s | 64.29 ms | +150.82 ms | 598 | 4 | Failed worker clock gate |
| Cache enabled, 30 s | 67.63 ms | +6.66 ms | 601 | 1 | Failed worker clock gate |
| Final build, cache disabled, 30 s | 54.79 ms | +1.83 ms | 602 | 0 | Passed |
| Final build, cache enabled, 30 s | 58.44 ms | +53.74 ms | 599 | 2 | Failed worker drift gate |

The limits remain under 60 ms p95 and under 50 ms absolute drift, with a complete trace. One cache run reached a 672.34 ms interval. The control also missed the worker clock, so these samples do not isolate the cause. Mesh savings are reproducible but sustained timing is still unqualified. The cache is opt-in via `BRL_TERRAIN_POOL=1` for controlled qualification, and normal rooms keep the established collider allocation path.

## Mixed browser run

With the cache enabled, the first Baalbek software-Chromium run timed out waiting for the jump prompt. The diagnostic retry landed both software-browser clients and processed 13 deliberate drops alongside six scripted clients and 32 bots. Reviewer inspected the landing capture and saw the operator, radar, squad health, ring clock and touch controls. The 30-second retry failed the worker timing gate at 66.64 ms p95 and +152.05 ms drift. To repeat the scenario, run `BRL_TERRAIN_POOL=1 AREA=212 DURATION=30 JITTER=1 CHROME=/path/to/chromium node tests/national-browser-load.js`. Timing still needs paired clean runs with the flag disabled and enabled.

## Standalone browser boots

On the final guarded build, all 339 unit tests passed again. `CHROME=/path/to/chromium node tests/packed-browser.js` passed all four offline starts after an initial South HUD timeout. The same command with `GPU=1` and the SwiftShader ICD passed all four software WebGPU starts. The checks covered Training and South with native and fallback decoders. Each opened the HUD and loaded the expected reduced Rapier payload without external requests. These are software Chromium 143.0.7499.0 checks.
