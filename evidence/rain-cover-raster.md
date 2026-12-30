# Rain cover raster rebuild

The rain volume reuses a 256 × 256 height grid when a player crosses the local weather window or its streamed geometry changes. The rebuild now clips out-of-window columns before working out row bounds, fills flat covers with a precomputed height, and calculates each sloped or tank cover's distance once per column or row. The existing 256 KiB grid is reused. A rebuild allocates 2 KiB of scratch only if it encounters a visible non-flat cover.

The exact baseline is `b061608d4f021e93f589a75873c150a6afe2fca5`. The Windows map integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` is in its history.

## Local CPU measurements

Node 24.24.0, pinned to one logical CPU on the local host. Each median is from 13 alternating samples after warmup, with 12 passes over the example positions per sample. Results measure the rebuild alone.

| District | Collision boxes | Windows | Parent ms per rebuild | Candidate ms per rebuild |
| --- | ---: | ---: | ---: | ---: |
| Downtown and connector | 1,228 | 28 | 0.325 | 0.314 |
| Bsharri | 459 | 26 | 0.434 | 0.286 |
| Naqoura | 521 | 26 | 0.559 | 0.287 |

## Coverage and diagnostics

- All 172 grids and 11,272,192 height cells matched the baseline bit for bit. Tests included the Downtown connector, Bsharri, Naqoura, overlapping flat/sloped/round roofs, empty windows, shifted origins, signed boundaries and one-cell slivers. The 10 roof and facade tests passed.
- Chromium 143.0.7499.0 using SwiftShader matched all 18 baseline rain fixture captures, nine each on WebGL 2 and WebGPU. Reviewed visible rain, roof suppression and restoration. High, Medium and Low respectively uploaded 28,800, 15,360 and 5,760 bytes per changed visible batch. Pause and full cover uploaded zero bytes.
- On both software renderers the offline Training build entered rainy Downtown, rendered the street, paused and returned to the menu. Reviewed both Downtown captures and their rain, storefront, sight and HUD. Both offline packages opened and entered play via both native and fallback decoder paths on each renderer, eight cases in all.
- The complete Node suite passed 347 tests. The physics soak passed both 72,000-tick runs. The readiness register still records 16 of 30 phases, and the release check rejected the build because the remaining phases are open.

## Production package

Build `4336a14d6afb187f` passed `tests/production-package.js`, including the original 3.5 MiB raw and 1.2 MiB gzip limits, embedded payloads and notices, and the planner limit. Training is 1,897,539 raw and 864,817 gzip bytes. South is 1,699,666 raw and 1,249,092 gzip bytes, with 9,199 gzip bytes of headroom.

The full output matched byte for byte with a build from a fresh source export and a separate, lockfile-matched dependency tree copied from a prior clean install. The local npm cache lacked Vite's tarball for a fresh offline install during this run. The earlier clean-install evidence remains tied to its recorded build.

## Reproduce

```sh
git worktree add --detach ../rain-raster-parent b061608d4f021e93f589a75873c150a6afe2fca5
(cd ../rain-raster-parent && npm ci)
node tests/rain-cover-cost.js ../rain-raster-parent/src/climate.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
npm run preview:offline
node tests/production-package.js
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
for renderer in 0 1; do
  OUT=/tmp/last961-rain-current GPU=$renderer node tests/rain-browser.js
  (cd ../rain-raster-parent && OUT=/tmp/last961-rain-parent GPU=$renderer node tests/rain-browser.js)
  OUT=/tmp GPU=$renderer node tests/wet-pavement-game.js
  GPU=$renderer node tests/packed-browser.js
done
diff -qr /tmp/last961-rain-parent /tmp/last961-rain-current
npm run readiness
npm run readiness -- --release
```

Phase 09 retains functional weather verification. Phase 04 remains open for physical desktop and mobile frame pacing, memory and thermal measurements. Time the first rain draw and repeated roof-window rebuilds on the device matrix alongside the full 20-minute routes.
