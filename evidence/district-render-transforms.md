# District smoke and helicopter transforms

Build `96abf8fc4e582a36` starts from `646a4b3cb8ecc80de8db6e3750fa19c1f9a18f00` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In the four-vehicle fixture, a parked helicopter accounted for all 120 local matrix compositions over 120 unchanged frames. The candidate needed zero. In a piloted hover, both rotors still updated. When flight changed height, pitch and roll, the chassis also updated. The fixture checked world transforms after moving the scene parent. A separate helicopter model test exercised flight, rotor spin-down and shared model buffers. The Sidon helicopter controls passed in software WebGPU, and its portrait capture showed the aircraft and separated Up and Down controls.

In the Sidon match scene on Chromium 143.0.7499.0, the baseline wrote five puff matrices and incremented the buffer revision once for one steady cloud per frame. Software WebGL 2 and WebGPU both measured zero writes and zero revision changes in the candidate over five successive steady frames. Both runs supplied a freshly copied snapshot each frame. Smoke still grew, faded and cleared. A new cloud updated its five puffs while the first stayed steady. An expired leading cloud let the surviving cloud compact into the first slot. Reviewed both 640 × 430 captures. Visible smoke covered the storefront on each backend, and the test confirmed identical pixels across its steady interval.

The standalone Training package also passed mouse-chord aircraft exit, pen-chord parachute opening and pause on software WebGL 2.

Those counts measure CPU work on scene transforms. Three's small instance batches use uniform buffers, so the matrix revision counts cannot establish GPU transfer savings or physical frame pacing.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,975,536 | 894,977 | `03ba6b65d8ef648e15b0f0803ad407b743b9b2683cab618fa16ebe6d8677c4e4` |
| South | 1,737,124 | 1,274,124 | `0482496b88afbb3467b79eb058b615f85f0541af76e7d3ee5c2f0348a6a83aaf` |

An independent pinned install and build matched the entire `dist` directory byte for byte. All 465 local tests passed, and both soaks completed 72,000 physics ticks. Integrity checks and the checked-in limits of 3.5 MiB raw and 1.5 MiB gzip passed. South is 15,833 bytes over the original 1.2 MiB ceiling.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, point `VK_ICD_FILENAMES` to the SwiftShader manifest for software WebGPU. The smoke and helicopter browser fixtures instrument the actual Sidon scene through a local Vite server. For the baseline counts, run the same smoke and vehicle transform tests with the source of `646a4b3`.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-district-transforms
mkdir -p "$OUT"
GPU=0 node tests/district-smoke-browser.js
GPU=1 node tests/district-smoke-browser.js
GPU=1 node tests/helicopter-input.js
GPU=0 BAIL_CHORD=mouse JUMP_CHORD=pen node tests/flight-browser.js
npm run readiness
```

The readiness check still counts 16 verified phases, 13 implemented with open acceptance and one prototype. The release gate stays closed. Phase 04 still needs the physical frame-time and endurance matrix. Include a busy district with repeated smoke throws, hovering and parked aircraft, and national-map travel.
