# Restore Escape release fallback after suspension

Phase 05 supplement for build `c9e383712f81192e`. Parent `e2b20336dbbca88604aeaba9f2fd858f93adcc66` includes Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The field supports browsers that deliver only the Escape keyup when the browser handles pointer-lock exit. The parent could keep an earlier keydown after the page lost focus before keyup. The next release-only Escape then left the field active. The candidate clears this pending press on the same lifecycle path that already pauses play and clears movement input.

The regression sends a modified Escape keydown, simulates suspension before the keyup, resumes the field, and sends an unmodified keyup alone. The parent failed at blur. The browser test also exercises the ordinary Escape path, modified shortcuts, a held Escape after closing the Field Pack, and repeated Escape in Roof Battle. Lifecycle events and release-only input are simulated in Chromium.

The packaged WebGL 2 and WebGPU Escape tests passed after blur, page hide and freeze. The reviewed software captures show focus on Resume and the Field Pack returning focus to Bag. The first WebGPU lifecycle check flagged consecutive Three.js callbacks with identical timestamps during startup. One had been scheduled by the other. The diagnostic now distinguishes those sequential requests from simultaneously queued callbacks and checks that a deliberate concurrent pair still triggers detection. The existing 20-cycle checks and assertions for rendered captures, touch and audio remain in place.

## Package limits

A separate lockfile install reproduced identical `dist` bytes. Both offline pages meet the original 3.5 MiB raw and 1.2 MiB gzip caps. South has 8,414 gzip bytes of headroom.

Both package integrity checks passed. All 349 Node tests and two deterministic 72,000-tick physics passes succeeded. The release gate still blocks at 16 verified phases.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,046 | 866,299 | `87e2de8108f9938a3c2f139fb95e2d00302c03fe81a017da83ef529e9b24922a` |
| South | 1,701,093 | 1,249,877 | `7d4b138883eaeb3304d27d95050ea771f4addbd94ec39b40837ceadae3b9ccde` |

## Reproduce

Use Node 24 and Chromium 143.0.7499.0. Set CHROME to the executable and VK_ICD_FILENAMES to the SwiftShader Vulkan manifest. Use an existing OUT directory for captures. To reproduce the parent failure, set TRAINING_PAGE to its packaged Training HTML and run the Escape test with GPU=0.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  node tests/escape-input.js
  node tests/lifecycle.js
done
npm run readiness
```

Check physical window switching, pointer lock and Escape on the documented input matrix. Software Chromium does not qualify Safari's native event delivery.
