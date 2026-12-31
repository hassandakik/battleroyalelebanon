# Restore aircraft exit during a button chord

Phase 05 supplement for build `dcefd23e55753b33`. Parent `612e9537fd8e675e5e3039d9f2406ec16722a7fb` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

In packaged Sidon, the parent stayed aboard after a left mouse press with right held and after pen-tip contact with the barrel button held. Both parent runs timed out waiting for the button to disappear after the chord. **Jump from aircraft** now shares **Jump** input handling. The new primary press is accepted even if the browser delivers it as `pointermove`, and ordinary touch and primary clicks act on press. The compatibility click does not queue a second action. Keyboard activation remains available through the native button.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,544 | 866,143 | `b3020ade973c9074b97bbea1c421e9a25f7f0c984f9496719b60370732d67878` |
| South | 1,700,895 | 1,249,826 | `f64cbae66f7b52ece9f11a1aea0cbd317a6722ad461d7308b8627e6001b23f7e` |

South retains 8,465 gzip bytes of headroom under the original cap.
Two clean installs using the lockfile produced byte-identical `dist` trees. `tests/production-package.js` checked both packages against the existing caps.
Node 24.24.0 passed all 349 tests. The physics soak completed two deterministic passes of 72,000 ticks.
Both packages entered gameplay in offline Chromium on WebGL 2 and WebGPU with native and fallback decompression. Every case checked the pinned physics binary, South's progress display where applicable, and the absence of network requests and page errors.

## Sidon browser checks

Chromium 143.0.7499.0 used SwiftShader for WebGL 2 and WebGPU. Each chord kept the player aboard through a secondary-only hold, then exited into free fall after a fresh primary press. A subsequent press opened the chute above 100 m. Pausing stopped the transport and descent loops. The reviewed captures show the aircraft orbit, the clear landing area from the parachute, and combat controls hidden during descent on both renderers.

| Backend | Aircraft / chute input | Time left at exit press | Altitude at manual chute |
| --- | --- | ---: | ---: |
| WebGL 2 | Pen chord / pen chord | 6 s | 108 m |
| WebGL 2 | Mouse chord / mouse chord | 6 s | 103 m |
| WebGL 2 | Touch / touch | — | 116 m |
| WebGPU | Pen chord / pen chord | 8 s | 168 m |
| WebGPU | Mouse chord / mouse chord | 8 s | 167 m |
| WebGPU | Enter / Space | — | 173 m |

On a local room server, the host clicked **Jump from aircraft** in Touch mode after a guest joined from another town. The reviewed room captures show the transport at 9 s and the host in free fall at 132 m. The two-client run continued through landing, a shot, a received squad ping, pause and guest departure. The initial Desktop-mode attempt could not click the HUD while pointer lock routed mouse events to the canvas. The fixture's default Desktop path uses Space.

## Reproduce

Use Node 24 and Chromium 143.0.7499.0 with SwiftShader. Set CHROME to the executable and VK_ICD_FILENAMES to the local SwiftShader Vulkan manifest. Set OUT to an existing capture directory. Use a different OUT for each browser case to retain every image. To run against the parent, set TRAINING_PAGE to the parent's packaged Training HTML.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  BAIL_CHORD=pen JUMP_CHORD=pen node tests/flight-browser.js
  BAIL_CHORD=mouse JUMP_CHORD=mouse node tests/flight-browser.js
  node tests/packed-browser.js
done
GPU=0 node tests/flight-browser.js
GPU=1 BAIL_KEY=Enter JUMP_KEY=Space node tests/flight-browser.js
BAIL_BUTTON=1 node tests/district-online.js
npm run readiness
npm run readiness -- --release
```

Phase 05 remains open for physical input coverage. Include manual aircraft exit and a separate chute opening with active pen, external mouse and touch, with a pause and orientation change before deployment.
