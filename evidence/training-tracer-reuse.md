# Reuse steady Training tracers

Build `24a75cae1a4b54c3` starts from `a6d3464a153bf633f72307d6073f282a37ae86fb` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

Training drone shots keep their endpoints fixed between simulation updates. The renderer rebuilds their visible vertices when a shot starts, expires, or shifts with the map origin. Incoming endpoints and the player’s visible shot now both move with that origin. Disabling and restoring tracer visibility reuses the still-active buffer.

The parent revised the return-fire position buffer 120 times over 120 identical renders. The candidate revised it zero times. The local regression also covers two overlapping streaks, expiry and buffer compaction, visibility recovery and incoming and outgoing endpoints across a rebase.

Chromium 143.0.7499.0 with software WebGL 2 and WebGPU recorded one 24-byte transfer for a new two-vertex streak, zero on 12 steady frames and zero when the streak expired. Screenshots matched across the steady frames and returned to the previous clear image on expiry. Visual review covered the red streak against the controlled dark scene.

The packaged Training smoke flow passed on both software backends. The first-person WebGL 2 cue check verified the charge indicator, return-fire damage at 84 HP and keyboard fire after an unrelated pointer release. Its fixture now expects the touch HUD’s Loot nearby label and counts the first warning up to the first damage sound. The capture can otherwise include a legitimate second charge. All 355 Node tests passed and both physics soak runs completed 72,000 ticks.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,903,986 | 867,502 | `80c38f5c4009b69f08d525b29baece457bf79b333c5a3dc76e5b4495e09f4328` |
| South | 1,702,439 | 1,250,691 | `9fb687732445b42584943930c9ce794f1f5e477bbcc3a9a8daebad5d8d4ed087` |

Both packages meet the original 3.5 MiB raw and 1.2 MiB gzip limits. The pinned install and clean rebuild reproduced the full `dist` directory byte for byte.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux set `VK_ICD_FILENAMES` to the SwiftShader manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/release.js
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-training-tracer URL="file://$PWD/dist/Lebanon-Training.html"
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/training-tracers-browser.js
  npm run smoke
done
node tests/training-cues.js
npm run readiness
```

Copy `tests/training-tracers.test.js` to the parent and run it to reproduce its redundant buffer revisions. Phase 04 still requires physical-device measurements at the documented frame-time and endurance thresholds.
