# Terrain normal calculation while streaming

2026-12-29. Based on live main `e6be0c4acf8e7f8289567d1dfb70d8e5633b50f2` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry.

Each terrain patch has a 65 × 65 grid. For the 63 × 63 interior, the normal builder reads the four neighbouring heights directly from the packed positions. It computes the perimeter separately using the existing world-height sampling beyond the tile. Coast shaping, triangle indices and physics heights use the existing paths.

## CPU and exact result check

Run `node /path/to/candidate/tests/terrain-normal-cost.js` from each checkout on Node 24.24.0. The diagnostic times only the production normal builder with a Node thread CPU clock and stubs the unrelated canvas drawing. It opens real streamed tiles at six southern and four national starts, repeats normal calculation 60 times per tile and hashes one output per tile. Run the comparisons parent–candidate, candidate–parent, then parent–candidate.

All six runs visited 105 tiles and matched 443,625 normal vectors byte for byte. SHA-256 was `a729e2035b5ac312d2ff318c188e9900653fdffe52d567f07c20cb2ce63ca457`.

| Pair | Parent thread CPU ms | Candidate thread CPU ms |
| --- | ---: | ---: |
| 1 | 3,281.643 | 1,626.626 |
| 2 | 4,488.667 | 2,694.084 |
| 3 | 2,100.086 | 1,064.561 |

The median of the three paired reductions was 49.3%. The workload amplifies normal generation. It provides no whole-frame speed, cold start or physical-device result.

## Visual and package checks

On Chromium 143.0.7499.0, run `SOUTH=1 GPU=0 node tests/terrain-lod-browser.js` on each tree with separate `OUT` directories, then repeat with `GPU=1` and the bundled SwiftShader ICD. Both trees passed the existing detail, draw-count and eviction checks in both software renderers. All 30 corresponding PNGs matched byte for byte. Reviewed the street-level road edge, airborne terrain, sunset relief and return to the streamed area. The captures preserve the original look and geometry.

The packaged software WebGL 2 South native case timed out in the combined run and in the first targeted retry. Both South decoder cases passed on separate retries with the same 30-second timeout and preserved the expected physics digest and map progress checks. The two Training decoder cases passed as well. A focused Node run covering terrain seams, coastal shading, detail transitions, and South and national travel passed all 21 checks.

The full serial Node run recorded 340 passes and a native V8 crash in the worker recovery test file, at the previously observed `(location_) != nullptr` assertion. All three worker recovery tests passed when the file ran by itself on both candidate and parent. The authority worker uses the server terrain path, and the changed normal builder runs on the visual path.

Use `npm run preview:offline`, `node tests/release.js` and `node tests/production-package.js` to reproduce the package checks.

| Build `e7b282cb80f2801c` | Raw bytes | gzip bytes |
| --- | ---: | ---: |
| Training | 1,902,726 | 871,668 |
| South | 1,708,088 | 1,258,061 |

South is 230 gzip bytes under its unchanged cap. Training SHA-256 is `a5bb699f09b8c5350a36c42476b96172627772ae1ddb54e0a7fe69e94f5bc3a1`. South SHA-256 is `d818ffa802c9498956dd7725511a88a7771a49a2ba4dc1f79a5d43f74ecfd9bb`.

Phase 04 remains open. The benchmark isolates normal generation on a local CPU. South's software WebGPU first texture upload and the physical frame-time, memory and lifecycle checks remain open.
