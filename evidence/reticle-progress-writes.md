# Skip repeated reticle progress writes

Build `d01bff6064a61193` starts from `489bb47741949a2a526e4a25ad5ebddb636c2cfc`, whose ancestry includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The field reticle updates the SVG progress ring when its stroke offset changes. This avoids redundant DOM writes during multiple frames at the same simulation tick. Healing interruption still hides the circle, and a later action can reuse the same offset.

The deterministic loadout fixture renders the same healing tick 120 more times after its first draw. The parent writes the stroke 121 times in total. The candidate writes once, then preserves the same offset when switching to a reload at the same fraction. The next simulation tick updates the ring. These counts measure DOM operations and provide no hardware frame timing.

The packaged Training fixture held the simulation at one reload tick for six frames in Chromium 143.0.7499.0. The parent made six identical SVG writes on software WebGL 2. The candidate made zero on software WebGL 2 and WebGPU. The ring held the same offset during the hold and disappeared when the magazine refilled. Reviewed screenshots show the centered ring and ammunition readout. All 352 local tests passed and both physics soak runs completed 72,000 ticks.

The same browser fixture also passed District vehicle entry, throttle, brake, seat change and exit on both backends. The initial WebGPU run passed Training and hit the 30-second District startup wait. An isolated retry passed the full fixture with the same timeout.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,444 | 866,862 | `2ed1d706b4b4bbd6ad8284e508a55e0382775594966a628c42412e377b20fe23` |
| South | 1,701,755 | 1,250,295 | `9d453430798e40708c452445a3ace277fa7e4d476eecdc47fea1aaa94b203023` |

Both packages passed the original size and integrity checks. South has 7,996 gzip bytes of headroom. An independent locked install reproduced the entire `dist` tree byte for byte.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. Set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-reticle-progress
mkdir -p "$OUT"
GPU=0 node tests/play.js
GPU=1 node tests/play.js
npm run readiness
```

For the comparison, build the parent separately and set `TRAINING_PAGE` to the parent's `Lebanon-Training.html` when running the candidate browser fixture. Copy the candidate `tests/play.test.js` into the parent checkout and run `node --test --test-name-pattern='reticle progress' tests/play.test.js` to reproduce the original unit count.

Phase 04 still needs the physical device performance matrix.
