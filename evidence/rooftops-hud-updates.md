# Rooftops HUD updates

Build `9f4bcaa26cee906c` starts from `71aeac11bfd96a24f29cb842113eab32016f9691`. The parent contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The arena checks the current Reload visibility and availability and the mic indicator visibility before assigning those reflected attributes. The three controls still use the live match and preference state on every draw.

## Browser measurements

The packaged Training page was exercised in Chromium 143.0.7499.0 on SwiftShader WebGL 2 and WebGPU. The browser counted attribute mutation records over 12 consecutive animation frames per sample.

| Match state | Build | Reload hidden | Reload disabled | Mic hidden |
| --- | --- | ---: | ---: | ---: |
| Grounded, full magazine | Parent | 0 | 12 | 12 |
| Grounded, full magazine | Candidate | 0 | 0 | 0 |
| Gliding, full magazine | Candidate | 0 | 0 | 0 |

Both renderers passed the normal gameplay transitions. Reload was hidden in descent, visible and disabled with a full magazine after landing, available after firing, and disabled again once reloading began. The offline mic indicator stayed hidden. Capture review confirmed readable ammo and Reload states on the Rooftops HUD. The mutation counts measure DOM activity. They do not establish a change in frame time on physical hardware.

## Packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,187 | 866,378 | `5de77145963434aaa4182e12d26b905ada941d3a8598561c6e26808d8f754a25` |
| South | 1,701,171 | 1,249,977 | `f6fee0b3f8f112bd86fa357a4279735c57fb080b809d5ec5ba32ebe9f319976b` |

Both standalone packages meet the original budgets and South has 8,314 gzip bytes of headroom. Two source trees with separately installed pinned dependencies produced byte-identical `dist` trees. All 349 local tests and both 72,000-tick physics soaks passed. Both standalone pages opened and started play with native and fallback decoding on both software renderers. The first WebGPU runs timed out while other tests were running. An isolated rerun passed all four WebGPU cases.

## Reproduce

Use Node 24.24.0. Set `CHROME` to the Chromium executable and `VK_ICD_FILENAMES` to its SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export OUT=/tmp/rooftops-hud
mkdir -p "$OUT"
for GPU in 0 1; do
  export GPU
  node tests/arena-hud.js
  node tests/packed-browser.js
done
npm run readiness
```

Build the same package in an independent checkout of the parent. Run the candidate arena fixture with `TRAINING_PAGE` pointing to that parent Training HTML. The parent fails the first zero-mutation assertion with 24 records.

Phases 04 and 05 still require the physical-device evidence in PRODUCTION.md. Exercise Reload through landing, partial magazines, reload completion and orientation changes during the sustained Rooftops device run.
