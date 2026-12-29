# Recover offline package headroom with production minification

2026-12-29. Based on live `main` at `e5a1286019a29f531e70f73db506c9689bfdec00` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Candidate build `dfa733a670b3e49d`.

Vite uses pinned Terser 5.44.1 for production JavaScript minification. The build retains the original game source, South map, compression formats, package limits and runtime dependencies. A probe on the game module suggested more than 11 kB of gzip savings. The complete production build saved 10,329 gzip bytes on South.

| Offline package | Parent raw | Candidate raw | Parent gzip | Candidate gzip |
| --- | ---: | ---: | ---: | ---: |
| Training | 1,903,451 | 1,891,645 | 872,120 | 863,425 |
| South | 1,708,345 | 1,694,721 | 1,258,273 | 1,247,944 |

South has 10,347 gzip bytes of headroom under the 1.2 MiB limit. The independent web lobby is 11,789 gzip bytes. The package inspector verifies dependency metadata and embedded notices, reconstructs the candidate minified engine from its offline stream, and matches the pinned reduced Rapier and the original district and map bytes. A direct comparison across builds matched the region payload and the first two engine streams byte for byte. The compressed JavaScript stream dropped from 275,917 to 265,700 bytes. A second candidate worktree with a fresh pinned install produced an identical `dist` tree. Training SHA-256 is `93e0e1fd07e5bf6c1866ca1c7f95cfd07a5d5076c9a91c0269d130fa4b42890a`. South SHA-256 is `ad813a8202296c747f5d22fa2e27292f0bfd7d8607555306c8a64f0a8a3e3146`.

Vite reported 16.82 s for the first candidate build and 31.10 s for the clean rebuild while other checks ran. These build-tool observations do not measure game startup or frame time.

## Reproduction

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory
node tests/packed-browser.js
node tests/national-browser.js
node tests/play.js
node tests/keyboard-fire.js --rooftop
GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/keyboard-fire.js
GPU=1 FALLBACK_ONLY=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/lifecycle.js
```

Use a second clean checkout to repeat the build and compare the output trees with `diff -qr`.

Software Chromium 143.0.7499.0 passed all four offline startup cases, the national Tripoli exploration and Baalbek departure, and restoration after a corrupt national map response. Training and field runs passed kit, rain, reload, crouch, audio, throttle, braking and seats. Rooftop WebGL 2 and Sidon WebGPU passed native activation and secondary-button checks. The startup recovery fixture passed null WebGPU adapter, injected WebGPU device loss and unsupported renderer cases. Reviewed the streamed Tripoli street, the Baalbek descent and the training optic under rain. Phases 02 and 04–07 retain their physical-device and review requirements.

The first serial Node run reported 341 passes and hit the previously observed V8 `(location_) != nullptr` crash in the worker-recovery file. All three checks in that file passed when run in isolation on both the exact parent and candidate. All 342 tests passed on the full serial retry without the browser jobs. Release readiness still reports 16 documented verifications and rejects release.
