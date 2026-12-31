# Skip inactive boot-contact shading

Build `a5b3d79ca9f81916` starts from `3d3136f569e55632b4e583989b054335b953fc99`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The ground shader uses a branch that is uniform across the draw. When ambient occlusion is off or the avatar is hidden, the ground receives neutral boot occlusion without calculating either sole mask. When contact is active, the shader uses the existing soft falloff under both boots.

## Shader and visual results

Chromium 143.0.7499.0 with SwiftShader recorded shaders submitted to WebGL 2 and WebGPU. The Rooftops fixture recorded one contact shader per backend. The downtown shop-floor fixture recorded two per backend, covering ground and scenery. Each fixture had one ground branch guarded by the contact uniform, with both sole calculations inside it. The parent Rooftops shader failed the same check with zero of two sole calculations guarded.

All 72 paired captures matched byte for byte. Each renderer supplied 20 Rooftops and 16 shop-floor pairs. The fixtures cover standing, stepping, airborne and hidden avatars, ambient occlusion on and off, wet exposed pavement and covered floors, and the four lighting presets. Visual inspection of representative paired settings showed the standing contact shadows under the boots at dawn on the roof and at noon on the shop floor. These results describe shader behavior and visual output under software rendering.

## Offline package results

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,901,117 | 866,298 | `6cf20f7c54dc5b266a37e8af32efd4b6339a59d357f6724a4d731dd9f560f7b6` |
| South | 1,701,091 | 1,249,934 | `81fe3f066e958c64e600ab9f1ac84da897080300e27e6269020d268db5e48451` |

Both packages passed the original size, notice and payload integrity gates. South has 8,357 gzip bytes of headroom. Two pinned dependency installs built identical `dist` trees. All 349 Node tests and both 72,000-tick physics soaks passed. Training and South each started offline with their native and fallback decoders on both software renderers.

## Reproduce

Use Node 24.24.0 and install the locked dependencies in independent candidate and parent checkouts. Set `CHROME` to the Chromium executable and `VK_ICD_FILENAMES` to its SwiftShader Vulkan manifest.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  CONTACT_TRACE=1 OUT=/tmp/contact-candidate-shop node tests/render-matrix.js --shop-floor
  CONTACT_TRACE=1 OUT=/tmp/contact-candidate-roof node tests/render-matrix.js --contact
  node tests/packed-browser.js
done
npm run readiness
```

Run the two render cases from the parent with the same browser and separate output directories. Compare corresponding PNGs with `cmp`. For the negative shader check, copy the candidate fixture into the parent `tests` directory and run it with `CONTACT_TRACE=1 GPU=0` and `--contact`. Expect the guarded-sole assertion to fail with `0 !== 2`.

Phases 04 and 06 remain open. In the physical device run, record sustained frame times and inspect contact during camera changes, ambient-occlusion toggles and low-angle views. Include standing and moving avatars on roofs and sheltered floors.
