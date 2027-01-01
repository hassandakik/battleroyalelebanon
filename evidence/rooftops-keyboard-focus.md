# Keep keyboard focus through Rooftops matches and replays

Build `e5454a7bf8a06610` starts from `695e63251d3aa8185637f6e731868af7708f3cb7` with Windows ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Opening Rooftops and finishing a match focus the current heading. Starting a match or replay focuses the round status and puts Pause next in the Tab order. Pausing focuses the existing Resume action. Finishing a replay or leaving it early returns focus to Watch final elimination. Back focuses Rooftop battle in the training menu. The headings and status use programmatic focus without adding Tab stops.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,902 | 866,996 | `90905f7c7c7c13fe2e9531057f9bfe5e841fb66f29918065bbead2d40ed70458` |
| South | 1,701,966 | 1,250,400 | `87c681d1c207dfcbe9c7a734f3df90bc8e40cb7a12d3a3f850e40aece85fb615` |

Both standalone packages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and integrity checks. South has 7,891 gzip bytes of headroom. An independent install with the pinned lockfile reproduced the entire `dist` directory byte for byte.

All 353 local tests passed. Both physics soak runs completed 72,000 ticks. The parent failed the first browser assertion because focus did not move to the Rooftops heading. The new test completes a seeded bot round with the fixture clock stepping at the existing catch-up limit. It uses normal browser timing for the clip and checks both Escape and natural playback completion.

The focus route passed in Chromium 143.0.7499.0 on software WebGL 2 and WebGPU. The two reviewed results captures show the focused heading and visible replay action in portrait and landscape. A separate two-context loopback Relay check passed and confirmed that the match goal was displayed immediately on join.

The broader arena input checks passed on both software renderers after splitting the fixture into fresh rounds. The earlier runs hit reload and respawn while checking input. Starting each group with fresh ammunition and health preserves the assertions for reload, touch cancellation, freeze, rotation and mouse chords.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU. Set `TRAINING_PAGE` to the parent's packaged Training page to reproduce the lobby focus failure.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-rooftops-focus
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/battle.js --focus
  node tests/arena-input.js
done
MODE=Relay node tests/arena-features-browser.js
npm run readiness
```

Phase 05 remains open for keyboard, touch, focus and safe areas on physical devices, plus screen-reader review of the keyboard route.
