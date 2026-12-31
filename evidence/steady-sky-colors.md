# Reuse steady sky colors

Build `0b60c810e0a6f5a8` starts from `fbd54ea4d977f4de451ea76897fce34599175394`. The parent contains the Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The sky, reflection and fog colors reuse their last exact daylight, noon and cloud-cover values. The same blend runs whenever any of those values changes. Sun direction, rain uniforms, wave time and altitude fog update on every call.

## Local operation count

After warm-up, the same 120 clear Noon updates called the color interpolation function 840 times on the parent and zero times on the candidate. The fixture also checks that wave elevation changes with time, descent changes fog density, rain blends toward fog, and clearing the weather restores the original color and density. Operation counts measure CPU work in this code path. They do not measure GPU timing or device frame rate.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,902,327 | 866,801 | `41d70bbaa0d05a190451139f7c769a228fa3e4ea6ba2c674bf49b8fb83340544` |
| South | 1,701,622 | 1,250,230 | `d4ab2b736f092b7fca9b3c5dc5b9a039d447b889af272c7a4a7f5e0f19049ae5` |

South has 8,061 gzip bytes of headroom.

Both pages passed the original size, fingerprint and integrity checks. A separate pinned install and build reproduced the entire `dist` directory byte for byte.

## Packaged gameplay check

The offline Downtown fixture loaded at Night in Rain on Chromium 143.0.7499.0, with the selected medium graphics tier and touch controls. It entered play, rendered, paused and returned to the menu in software WebGL 2 and software WebGPU. The two reviewed gameplay captures show visible navigation, loot, ammunition and touch controls over the rainy street. The input and rendering checks here use browser emulation.

All twelve paired Training captures match the parent byte for byte. Each renderer captured Clear, Rain and Fog at Noon and Night. The reviewed clear and rain scenes retain the sky color, wet reflections, rain streaks and illuminated route markers.

The candidate completed two full changing-weather cycles in each software renderer. The checks confirmed pause stability and the same geometry and texture counts at the end of each cycle.

The full local suite passed all 350 tests, and both soak runs completed 72,000 physics ticks.

## Reproduce

Use Node 24.24.0 and set `CHROME` to Chromium. Set `VK_ICD_FILENAMES` to the SwiftShader Vulkan manifest for software WebGPU.

```sh
npm ci
node --test --test-concurrency=3 tests/*.test.js
npm run preview:offline
node tests/production-package.js
npm run soak
export OUT=/tmp/last961-sky
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/render-matrix.js --weather
  node tests/wet-pavement-game.js
done
npm run readiness
```

Build the parent in a separate checkout with the pinned dependencies. Run the matrix with a separate `OUT` and compare the two sets of PNGs on the same Chromium version. Copy the candidate's `tests/visuals.test.js` into that checkout and run `node --test --test-name-pattern='steady sky palettes' tests/visuals.test.js` to reproduce the parent operation count.

Phase 04 still needs physical performance, memory and thermal results. Phase 06 still needs physical comparison of lighting with shadows and AO toggled.
