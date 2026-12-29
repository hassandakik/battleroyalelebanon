# Reduce procedural texture startup work

2026-12-29. Based on live `main` at `fc87bcff4691214f3bb821da69f9ac880f6955d5` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry. Candidate build `0ac50458fe5bb02f`.

The finest octave on the rooftop and street textures samples the noise grid at integer positions. It now adds the seeded samples directly, using the same Float32 rounding as the original grid. This removes the 4,194,304-byte temporary grid and its interpolation pass for the 1,024 × 1,024 deck. The 256 × 256 street path also skips creating a packed albedo/roughness texture it never uses, avoiding 131,072 temporary channel bytes and one texture object.

## Reproduce

Use a second checkout at the exact parent and copy its two source modules to `surfaces.mjs` and `compress.mjs` in that checkout's root. Make the pinned dependencies available in both checkouts.

```sh
node tests/roof-bench.js /path/to/parent
export CHROME=/path/to/chromium OUT=/path/to/existing/candidate-capture-directory
OUT="$OUT/roof" node tests/render-matrix.js --lights --bc-review
OUT="$OUT/roof" GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/render-matrix.js --lights
OUT="$OUT/south" SOUTH=1 GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json node tests/terrain-lod-browser.js
npm run preview:offline
node tests/production-package.js
node tests/packed-browser.js
node --test --test-concurrency=1 tests/*.test.js
```

Run the same three visual commands on the parent with separate OUT directories for roof and South. Compare corresponding output directories with `diff -qr`. The native WebGPU run used Chromium 143.0.7499.0 with software Vulkan and reported BC compression support. WebGL 2 used the CPU-decoded BC4 preview. All 59 parent/candidate screenshots were byte-identical, 22 roof frames per renderer and 15 South WebGPU frames. Reviewed the compressed deck, night lane lights, rain pools and South low-detail street. The South case also checked texture counts and repeat views after eviction.

The existing roof benchmark alternated nine parent/candidate pairs on Node 24.24.0 and compared all packed and bump bytes and all 11 BC4 mip levels. Median aggregate CPU-side elapsed time was 176.07 ms before and 146.32 ms after in that run. This measures texture preparation on the software host with other checks running. The deck texel payload with mips is 4,565,673 bytes with R8 height and 3,866,636 bytes with BC4 height. These are byte counts and do not include renderer or driver overhead.

A separate height-only comparison matched all original bump bytes at widths 2, 16, 63 and 256, including the non-power-of-two branch. The parental Node fixture failed the new allocation assertion because it still created the unused packed texture. The candidate returns no packed texture on that path.

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,903,451 | 872,120 |
| South | 1,708,345 | 1,258,273 |

The existing package limits passed with 18 gzip bytes of South headroom. A separate candidate checkout with a fresh pinned install reproduced both offline files byte for byte. Training SHA-256 is `484e97b5171e14c004d1e6cdfa65554259f8e9e75f778ae706ef9c32fb5c5d13`. South SHA-256 is `eb3ad74ff8e00779171685f60d000151e1c50752ca3a01a2b72b683ede7cdddf`.

Phases 04 and 07 remain open for device evidence. Next measure cold startup and texture uploads on the target matrix, then compare native compressed and R8 fallback allocation, wet response and sustained timing.

All 342 serial Node tests passed. The readiness check reported 16 documented verifications and the release gate rejected the candidate.
