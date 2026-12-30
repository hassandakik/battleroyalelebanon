# Wet pavement at night

2026-12-30 · Phase 06 lighting and Phase 01 packaging on build `37236977b86cdec7`. The parent was live main `72d022e75986a17334adb38738de16ec757e3bcd`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The shared district pavement shader now fades the cool, grazing-angle sky reflection using the scene's existing dusk value. At full night the reflection retains 25% of its daytime contribution. The warm guide illumination uses a separate contribution. The same shader is used for district streets, the corridor and streamed national terrain.

## Fixed-camera comparison

Used Chromium 143.0.7499.0 with software WebGL 2 and WebGPU. The test uses the same Downtown street and settings at 480 × 300. The unmodified parent scored zero changed pixels when evaluated against its own reference. The candidate passed the check requiring more than 300 central pixels to change by over 12 combined RGB levels. Both paths preserved all seven other reference frames byte for byte. Pausing at wet night preserved the frame and switching back to wet noon restored the earlier image exactly.

| Renderer | Substantial changes in 28,800 central pixels | Darkened pixels in full frame | Brightened pixels |
|---|---:|---:|---:|
| WebGL 2 | 3,121 | 60,865 | 0 |
| WebGPU | 3,146 | 60,963 | 0 |

Reviewed the paired wet-street captures. The warmer pools of lamp light are distinct from the surrounding pavement, and the Arabic sign and lit windows remain readable. The camera is fixed and samples a single district. Candidate `NightRain.png` SHA-256 is `8822776dd1a9a035086d544b47cb856f2ce4463df4c5c8dce6450f82bf4a1c4b` on WebGL 2 and `cad83156cda69d0cc7301cd84c4bfba2d888f6eb7f4f176d965fcdeedf7f85b3` on WebGPU.

The Downtown shadow pan passed in all four periods on both backends, with at most 1.14 × 10⁻¹³ texels of fractional projection slip. Rooftops passed independent directional shadow and AO toggles, exact light restoration, wet tile contrast and nighttime visibility on both backends. These checks are software rendering evidence.

The packaged Training file separately opened actual Downtown practice at Medium in Night and Rain on both backends. The touch flow started the course, rendered the wet street and active HUD, paused, and returned to the menu without browser or shader errors. Reviewed both 480 × 300 captures. The player, nearby loot and lit storefront are visible. SHA-256 is `0071eff70df85bbaf2fde34ab391525c90776cde63335ad204a5b0841ec00b68` for WebGL 2 and `d8ec2ffd9f8aae44cd93a7f4ba031f1629dca59dc5c36624ec465f40544036b4` for WebGPU.

## Package measurements

All 346 Node tests passed, including 20 focused visual and shadow cases. With Node 24.24.0, a second installation built an identical `dist` tree. Integrity and original limits of 3.5 MiB raw and 1.2 MiB gzip passed.

| Page | Raw bytes | Gzip bytes | SHA-256 |
|---|---:|---:|---|
| Training | 1,896,763 | 864,400 | `e3ca876beaad2a735ee5b500e639010a764f3c44f6a56e58622c46551c8f85c3` |
| South | 1,699,283 | 1,248,790 | `b0d2e446f02f91e7596bb972746221515cee34922cb4095d35c925955064c3e7` |

South retains 9,501 gzip bytes of headroom.

Both standalone pages passed the native and forced legacy decoder boot-and-play checks on software WebGL 2. The first run's final South startup exceeded the test's existing timeout while other browser checks were running. A later retry passed all four cases with the original timeout.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
export CHROME=/path/to/chromium VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
# In a checkout of the parent, copy the candidate's tests/render-matrix.js.
# Capture a reference independently for each backend.
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/baseline node tests/render-matrix.js --wet-pavement
done
# In the candidate checkout, reproduce the comparisons and adjacent checks.
for GPU in 0 1; do
  GPU=$GPU OUT=/path/to/candidate REFERENCE=/path/to/baseline node tests/render-matrix.js --wet-pavement
  GPU=$GPU AREA=0 OUT=/path/to/candidate node tests/render-matrix.js --shadow-pan
  GPU=$GPU AREA=-1 OUT=/path/to/candidate node tests/render-matrix.js --lights
  GPU=$GPU OUT=/path/to/candidate node tests/wet-pavement-game.js
done
node tests/packed-browser.js
node tests/readiness.js
```

Phase 06 remains open for physical lighting and sustained performance checks. The readiness register counts 16 of 30 phases.
