# Upload the active shot tracer vertices

Build `42faf45935b575cd` starts from `11bc634e6a498e9633b15acb03a5f593d70770d0`. The parent contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Rooftop and district tracer buffers still reserve space for the full match. Each update marks only the live position and, where used, color range. The draw count and geometry retain the same endpoints and shot lifetime. Empty ranges hide the mesh and issue no update.

## Measured browser transfers and visuals

Chromium 143.0.7499.0 with SwiftShader measured actual `bufferSubData` calls on WebGL 2 and `writeBuffer` calls on WebGPU. The table sums position and color bytes after the initial buffer creation for actual Rooftop arena draws. Both renderers produced these counts.

| Fixture step | Active tracers | Parent bytes | Candidate bytes |
| --- | ---: | ---: | ---: |
| Off-screen origin | 1 | 4,800 | 48 |
| Grow to three shots | 3 | 4,800 | 144 |
| No shots | 0 | 0 | 0 |
| Return after empty | 2 | 4,800 | 96 |

The single-tracer update transferred 99% fewer bytes. All eight paired 480 × 300 captures matched byte for byte. Representative captures showed the line entering from outside the camera view, several shots in view, and no stale shot lines in the empty frame. The overhead aiming guide remained visible in that frame. The browser reported zero page or validation errors. These byte counts describe updates and exclude GPU allocation, first-upload size and frame timing.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,382 | 866,125 | `e8e05840d4589544d151bba06ab6a86aa285a554eaa577b52e735c593203b9aa` |
| South | 1,700,923 | 1,249,849 | `fbf1d7d31847282fc4b84dd987af9190aa0a9a240ccb89948481ee41c72835b9` |

Both standalone packages passed the original payload, notices and size checks. South has 8,442 gzip bytes of headroom. A separate pinned install and source export reproduced the full `dist` tree byte for byte.

All 349 Node tests and both 72,000-tick physics soak passes succeeded. The native and fallback decoders passed eight offline starts across both packages and renderers. The offline Rooftop pen tests passed independent tip and barrel transitions on both renderers. The readiness register reports 16 verified phases and the release check still blocks at 16 of 30.

The packaged loopback district test on software WebGL 2 passed cross-town invite, squad drop, shot, ping, pause and leave. Two earlier runs reached the shot but lost the host to combat before the ping assertion. The smoke test now selects Easy bots and retains every check.

## Reproduce

Export the parent and copy `tests/tracer-browser.js` and `tests/tracer-fixture.js` into that checkout. Install its locked dependencies and run the tracer test from the parent with `BASELINE=1` first. Use the same absolute `OUT` directory, browser executable and locked dependencies for the candidate. Set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium OUT=/tmp/tracer-captures
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/tracer-browser.js
  node tests/packed-browser.js
  node tests/arena-pen.js
done
node tests/district-online.js
npm run readiness
npm run readiness -- --release
```

Phase 04 remains open for frame timing and memory on physical hardware. Include Rooftop and district firefights during the physical run and record both manual and Auto quality behavior.
