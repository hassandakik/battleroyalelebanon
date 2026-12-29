# South startup stages

2026-12-29. Started from live main `777a010e870f3a60bd9a0eb4ffafd1e2a9e7e369` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Phase 02 remains open.

The connected-map menu now reports “Building terrain…” after map decoding and indexing and “Drawing skyline…” before first frame submission. Each stage yields to the browser to expose the label while entry is still disabled. A timer allows boot to proceed when animation frames are suspended. On the exact parent package `da4862078cffbac4`, the assertion for the two stage labels observed neither.

## Startup investigation

An exact-parent software Chromium 143.0.7499.0 trace of the offline South map measured 4.45 s to decoded map, 11.09 s to assembled scene and 30.09 s to first submission. The first submission interval was 19.01 s. A separate V8 trace ended at readiness and attributed about 28.89 s of sampled time to the renderer's `_copyImageToTexture` call. The measurements came from separate runs and the profiler added overhead.

An instrumented parent run saw a 28.01 s first 512 × 512 canvas copy. Three trial configurations followed. An explicit CPU readback hint on 512 × 512 canvases in the browser probe still recorded 18.70 s for the first copy. A package with that hint on streamed terrain textures recorded 24.49 s. A separate browser-only experiment using raw writes for 512 × 512 canvases still took 14.58 s for the corresponding operation. These runs varied in system load and provide no reliable timing improvement. The trials were removed. The default game keeps its terrain raster, texture path, geometry and graphics budgets.

## Reproduction

Use Node 24.24.0 and Chromium 143.0.7499.0. The local build reused the previous checkout's pinned installed dependencies.

```sh
npm run preview:offline
node tests/release.js
node tests/production-package.js
export CHROME=/path/to/chromium
GPU=0 node tests/packed-browser.js
export VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
GPU=1 TRACE_COPIES=1 node tests/startup.js /path/to/previous/Lebanon-South.html
```

The trace option reports wall time inside canvas uploads alongside the existing stage marks. These measurements do not establish GPU execution time or physical-device performance. The existing browser timeouts are unchanged.

## Final checks

- The packaged software WebGL 2 suite passed both Training starts and native South. The South fallback-decoder case exceeded the 30-second wait in the combined run and passed when repeated by itself with the same assertions and timeout. The two South cases saw both stages on animation frames while entry was disabled. All four successful cases preserved the pinned physics payload.
- On software WebGL 2 a separate final trace showed construction at 5.228 s, drawing at 7.715 s and entry at 11.741 s. I reviewed the resulting 720 × 440 South play capture with legible Arabic signage, the player, supplies and minimap.
- The software WebGPU startup fixture timed out at its original limit. Its diagnostic reported Explore South Lebanon after first submission at 33.800 s, including 15.816 s inside the first 512 × 512 copy. It does not count as a pass.
- The final source passed all 22 focused markup, map codec and visual unit checks. The release inspection and both standalone size limits passed.

## Packages

| Build `45901971e8c51030` | Raw bytes | gzip bytes |
| --- | ---: | ---: |
| Training | 1,902,517 | 871,578 |
| South | 1,708,049 | 1,258,024 |

South has 267 gzip bytes left under its existing limit. Training SHA-256 is `94636848553776c6e7ab8999cb72093364e89ce42128eeffb56e59a649ef9219`. South SHA-256 is `2c46104ea8a8cb6faf2be434e62b24c4eedc9e6c2effb3b3005dbb7bb514e67b`.
