# District deployment keyboard focus

Build `16985180fa8814d8` starts from `c267380d21190044357437b01dc66fc09d65d261` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The game now gives the canvas programmatic focus on entry and resume, with a label and no additional tab stop. When the focused aircraft jump button disappears, the canvas receives focus again, so Space can open the parachute. The offline pause menu focuses Resume or Restart, and the private room menu focuses its heading or Return to battle. The same room heading receives focus on leaving or finishing a match.

The browser regression failed on the parent at the first focus assertion after launching district play.

The candidate passed on software WebGL 2 and WebGPU. The browser flow exercises Tab to the aircraft jump action, Space for manual exit and chute, Escape and Enter for pause and resume, and recovery of focus after a forced online exit. It also checks leaving the room and starting fresh after the practice drone eliminates the player. The physical device matrix and screen-reader review are still open.

All 353 Node tests passed and both soak runs completed 72,000 physics ticks. The packaged Training smoke test passed on software WebGL 2 with touch emulation and software WebGPU with keyboard and mouse. The private room capture shows the visible Return to battle focus ring below the tactical map button.

The tactical waypoint check passed in areas 0 and 100 offline and in a private national-map room on loopback. It exercised opening and dismissing the map, resuming with the waypoint on the radar and clearing the waypoint.

The Sidon input regression passed movement with Fire and Jump focused, both mouse-button chord orders, and the existing keyboard, pointerless and touch Fire actions.

The readiness register reports 16 verified phases. The release gate remains closed.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,903,594 | 867,307 | `4241c30a086a926939f156bfcbe366a23035c648875e55f028017b1ea57fb439` |
| South | 1,702,199 | 1,250,537 | `864608a1a3f66bae2b97e51f5d83da8281577b7fcc41449a7a557746331c9e11` |

Both pages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and release integrity checks. An independent pinned installation reproduced `dist` byte for byte.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium 143. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/release.js
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-field-focus URL="file://$PWD/dist/Lebanon-Training.html"
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/field-focus.js
  npm run smoke
done
node tests/drop-planner-browser.js
GPU=0 node tests/keyboard-fire.js
npm run readiness
```
