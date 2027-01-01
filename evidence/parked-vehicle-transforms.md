# Parked vehicle transforms

Build `a5dd3d4c2dcf9b67` starts from `6d00d05abe7a1d1e6557ebc3b0ee8a1b4a9d9b7e` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The model applies a new local transform when the chassis moves, pivots or leans, and when a wheel steers or spins. Three.js continues computing world transforms when the parent moves. The model preserves the road plane fit, rider placement and simulation state.

The parent composed 1,920 local matrices over 120 parked frames with a car, motorcycle and truck. The candidate composed zero after initialization. Steering composed two front-wheel matrices, spinning composed four wheel matrices, and moving the chassis without wheel rotation composed one matrix. Moving the parent refreshed the world matrices without recomposing local poses. This counts CPU operations in a controlled fixture.

Wheel clearance statistics matched the parent exactly for 32,530 tire contact observations across the 27 districts. The mesh triangle counts were 908 for the car, 448 for the motorcycle and 1,184 for the truck.

Reviewed Chromium captures of the motorcycle and rider on both directions of the Downtown grade and after the national map rebased to Baalbek. The grade fixture passed in software WebGL 2 and WebGPU. Rider seat-position error was zero at the first rendered frame in both directions on each backend.

The software WebGPU grade fixture initially timed out before the Start button enabled. The fixture now waits explicitly for initialization and checks which renderer initialized. The WebGPU retry passed.

The national travel fixture uses the current boot path. It passed Tripoli departure, attachment of the Baalbek fleet after rebasing, motorcycle boarding and dismount, and restoration of the starting fleet on restart in software WebGL 2 and WebGPU. Both renderers reported 3, 2 and 3 attached vehicle roots, with zero rider-seat gap during the ride.

The packaged Downtown browser check passed on software WebGL 2 and WebGPU. Held Enter and Space stopped the car with the throttle held, a quick touch Brake tap survived between ticks, and canceled touch left acceleration available.

All 354 Node tests passed on the full-suite retry. The connected-match worker case initially exceeded its 30-second deadline while browser jobs were active. It passed by itself in 24.3 seconds and in the full retry in 7.3 seconds, using the original deadline. Both soak runs completed 72,000 physics ticks.

## Offline packages

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,903,851 | 867,417 | `0c0dc7b4f567760cf69c62b0026cfe93b976172fe23ef848da9fcee752378717` |
| South | 1,702,347 | 1,250,658 | `bf6e816409dec214ef14ca698a431b281079030413c481922a0a2802ff8eab53` |

Both packages passed the original 3.5 MiB raw and 1.2 MiB gzip budgets and release integrity checks. An independent pinned install and build reproduced the entire `dist` directory byte for byte.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium 143. On Linux set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
npm run preview:offline
node tests/release.js
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
node --test --test-name-pattern='completed connected match' tests/worker-recovery.test.js
node tests/vehicle-models.js
node tests/wheel-contact.js
npm run soak
export OUT=/tmp/last961-vehicle-transforms
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/grade-ride.js
  node tests/fleet-travel.js
  node tests/vehicle-brake.js
done
npm run readiness
```

Copy the candidate `tests/vehicle-transforms.test.js` to the parent and run it to reproduce the 1,920 compositions. Phase 04 acceptance still requires physical-device frame-time and endurance measurements.
