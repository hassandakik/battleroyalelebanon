# Helicopter descent input

Build `e5ca57f4dd60fd49` starts from `1096b0d3373facd7e65262a4c4178364219dc2bc` and retains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

On the parent, releasing the primary mouse button while the secondary button remained held left the helicopter descending. The browser sends this primary release as a pointer move because the pointer is still active. Down now tracks primary presses and recontacts, stops on primary release or capture loss, and clears stale touch input after rotation. Space and Enter hold Down while it has keyboard focus. Key release or focus loss ends the hold. Shift and C require a fresh press after a pause clears them.

## Local verification

Chromium 143.0.7499.0 passed on SwiftShader WebGL 2 and WebGPU. Both runs checked primary release and recontact during mouse and pen chords, focused keyboard press and release, blur, a held Shift across pause, active mouse capture loss, touch cancellation, rotation while Down was held, and a fresh touch in portrait. Reviewed both 480 × 768 frames. The pilot readout, rotor, Up, Down, Exit and movement control were visible and separated at that viewport.

The uninstrumented Training package passed Sidon aircraft exit and manual parachute via mouse and pen chords on software WebGPU. It also passed Downtown held and quick-tap Brake, release and Seat isolation on software WebGL 2. Both follow-up screenshots were reviewed. All 465 local tests passed. The register reports 16 verified, 13 implemented with open acceptance, and one prototype. The release check still blocks release.

## Build and package checks

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,974,956 | 894,741 | `687b159e75e3f8939309e925a3dfa08f4c18b6776d0a153f3021bec64e886da1` |
| South | 1,736,812 | 1,273,898 | `dd1d40a646ed3cf8b7e73e82d146c3008bd9fb16963bc11b3efd4322580f69ce` |

The full `dist` directory matched an independent rebuild with `npm ci`. Release integrity, the checked-in 3.5 MiB raw and 1.5 MiB gzip ceilings, and the separate 4 KiB tactical planner ceiling passed. South is 15,607 bytes above the original 1.2 MiB ceiling. Both soak runs completed 72,000 physics ticks.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. On Linux, set `VK_ICD_FILENAMES` to the SwiftShader manifest for software WebGPU. The helicopter test has a local Vite fixture to stage the real Sidon helicopter and step vehicle physics independently of rendering speed. It drives Chromium keyboard, mouse, and emulated pen and touch events. The production packages exclude the fixture.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/last961-helicopter-controls
mkdir -p "$OUT"
for GPU in 0 1; do
  GPU="$GPU" node tests/helicopter-input.js
done
GPU=1 BAIL_CHORD=mouse JUMP_CHORD=pen node tests/flight-browser.js
GPU=0 node tests/vehicle-brake.js
npm run readiness
```

To reproduce the original stuck descent, copy `tests/helicopter-input.js` into a clean checkout of `1096b0d`, install pinned dependencies, and run the test with `GPU=0`.

Phase 05 still requires supported physical keyboard, touch, pen and assistive-input review. Check descent and hover during hybrid input, rotation and pause on the target devices.
