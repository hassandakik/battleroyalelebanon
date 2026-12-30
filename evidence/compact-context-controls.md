# Short touch door and vehicle controls

2026-12-30. Phase 05 software checks and Phase 01 package checks on build `0eed309c2aa0a400`. Started from live main `90cc3778d5cb645019ac6e781d3ae347fdd5a160`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

At widths of at least 360 CSS pixels and heights of at most 290 CSS pixels, grounded touch play now reserves slots for the two contextual controls. The door prompt occupies the left end of the action row and Ride or Exit occupies the right. The five on-foot buttons keep their positions as the contextual prompts appear and disappear. The driving instruction fits within its own card in the short view.

The exact parent package failed the first 360 × 250 case with simulated 36 px side insets and a 21 px bottom inset. The door prompt intersected the radar. Both prompts were placed in the same fixture to check simultaneous visibility, readable labels and reachable targets.

## Reproduce

Use Node 24.24.0 and Chromium 143 with a writable capture directory.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/captures
node tests/compact-context.js
VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json GPU=1 node tests/compact-context.js
node tests/compact-squad.js
ALL_SIZES=1 node tests/field-layout.js
node tests/packed-browser.js
node tests/readiness.js
```

Use `OFFLINE_PAGE=/path/to/90cc377/Lebanon-Training.html` with the squad fixture to reproduce the original overlap. The Downtown test activates the actual door and vehicle buttons at the challenging simulated viewport. The simultaneous prompts are a layout simulation. The renderer and safe-area measurements are local software evidence.

## Package measurements

The independently installed build produced identical `dist` bytes. Both standalone files passed the original 3.5 MiB raw and 1.2 MiB gzip limits and the release integrity checks.

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,896,723 | 864,383 | `96716834d05399901d50e70fea8fb1f0317bb4358b9fa5774bca01888b622d73` |
| South | 1,699,274 | 1,248,788 | `84d645e2d8d2b6208ffda3e6502c5dc5ebc4c1383d23261890906de902b87072` |

South retains 9,503 gzip bytes of headroom.

## Browser and local results

- 346 Node tests passed. The browser layout matrix passed 3,888 cases. All 110 short squad layouts passed with both context prompts active.
- Both offline pages loaded successfully in Chromium's native renderer selection and forced WebGL 2 fallback. The Downtown touch test passed separately with software WebGL 2 and software WebGPU. Both runs verified opening and closing the door, entering and exiting the parked car, and fitting the brake instruction inside its card. WebGL 2 also exercised the obstructed door prompt and closed the door after stepping clear.
- At 360 × 250 with simulated insets, both context targets measured 40.14 × 42 CSS pixels at y = 172, with hit testing reaching the intended control and no radar overlap.

Reviewed local captures from this build:

| Capture | SHA-256 |
| --- | --- |
| `open-door-gl.jpg` | `e7a0903f0e59db7111af68959e91b961ffe4792507a4902fa112281c3e3e5f22` |
| `driver-gpu.jpg` | `f6d51b256f2c6f2ef9ac89d77e24a4e7753077d05f3b8e2f2f8680faf28b2cbf` |
| `both-context-buttons.jpg` | `4263c8ed8af171a015dfcc5375f3d84b2a7d1e387c315af138581dcb4dcb686f` |

Phase 05 remains open for physical-device input, focus, safe areas and orientation. The readiness register still records 16 verified phases.
