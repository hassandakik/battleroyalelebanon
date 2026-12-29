# WebGPU loss during initialization

2026-12-29. Started from live main `990e5e9b3cfc08e980b5df175be57dedcb4e1525`, with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Phase 02 remains open.

The browser test destroys the requested WebGPU device and awaits its loss before returning it to the renderer. On the exact parent package `196bace474e73467`, the district displayed “WebGPU / Low / Touch” and enabled Explore Sidon after the device was already gone. The renderer had delivered the notification before the game installed its loss handler. The game now captures loss while initialization is in progress and uses the existing WebGL 2 fallback before attaching the gameplay canvas.

The injected loss at initialization is distinct from the unforced software loss seen during first scene submission in the previous run. The latter still recovered by reloading into WebGL 2 on the parent. On this host the exact parent also passed the Sidon software WebGPU field test with the SwiftShader Vulkan ICD explicitly selected.

The final startup fixture checked a single navigation, one attached canvas, entry into Sidon, and pause to Resume. The null-adapter and unsupported-renderer cases passed in the same run. The first concurrent startup test timed out while waiting for Sidon. The repeat with no competing browser passed at the same timeout. I reviewed the 480 × 340 recovery capture and confirmed the district, operator, minimap, inventory and touch controls were visible. Normal software WebGPU passed the two-thumb field test on the candidate, and loss during a live rooftop battle recovered to WebGL 2 with the microphone off.

The packed software WebGL 2 suite passed Training and South with native and fallback decoders. All four starts preserved the pinned physics digest. The packed software WebGPU suite started Training with the expected digest. Its South case exceeded the 30-second button wait on two candidate runs and on the exact parent control. These runs leave the full packed WebGPU startup matrix unverified on this build.

## Reproduction

Use Node 24.24.0 and Chromium 143.0.7499.0. The package used pinned dependencies from the previous local checkout. Set the ICD to the manifest paired with the local Chromium executable.

```sh
npm run preview:offline
node tests/release.js
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/existing/captures
export VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
GPU=1 FALLBACK_ONLY=1 node tests/lifecycle.js
GPU=1 node tests/field-input.js
GPU=1 node tests/device-loss.js
GPU=0 node tests/packed-browser.js
GPU=1 node tests/packed-browser.js
```

## Package measurements

All 341 serial local tests passed. The standalone package and release checks passed.

| Build `da4862078cffbac4` | Raw bytes | gzip bytes |
| --- | ---: | ---: |
| Training | 1,902,274 | 871,485 |
| South | 1,707,943 | 1,257,945 |

South is 346 bytes under the unchanged gzip cap. Training SHA-256 is `4bfd46692500517fc32b06bae44a0d386bb4f852552c628e97360a5521cc84f1`. South SHA-256 is `4ef83549ef8b92aeea0b8e0a50cf8a9de0d8db1544417af9f079507ed577ef56`.
