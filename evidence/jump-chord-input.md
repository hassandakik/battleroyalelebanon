# Restore Jump on a fresh mouse or pen press

Phase 05 supplement for build `2ccc52e27ca846bd`. Parent `e4274c12fa661f1c10a0dd0dfeb5187185d18ded` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

A fresh primary press over Jump can arrive as `pointermove` when the secondary button is already held. The exact parent's packaged Sidon game ignored that pen contact and continued falling until automatic chute deployment at 44 m. Jump now accepts the primary transition, and releases pointer capture as soon as the primary button is up. Secondary-only motion and a held primary drag do not queue another jump.

## Browser results

Packaged Sidon on Chromium 143.0.7499.0 passed both pointer chords. Each test first verified that secondary-only motion kept the player in free fall, then pressed primary and checked for manual deployment above 100 m with the existing chute cue and pause checks.

| Emulated input | Software WebGL 2 | Software WebGPU |
| --- | ---: | ---: |
| Pen tip with barrel held | 112 m | 165 m |
| Left mouse button with right held | 112 m | 162 m |

Touch and focused Enter passed on software WebGL 2 at 116 m and 126 m. Focused Space passed on software WebGPU at 174 m. All seven candidate runs reported zero page errors.

Reviewed the captured canopy, harness pose, altitude, radar and visible Jump control against the Sidon skyline. The Fire control, vitals and reticle stayed hidden in descent. Measurements came from the first observed Parachute status. The later screenshots show the player after further descent. Browser timings and synthetic input do not certify physical interaction.

## Offline builds

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,900,489 | 866,145 | `b883f64ae83ef0aaadf3d8c10676d2ee74899adb37c178f8dfc17b4dc417d193` |
| South | 1,700,967 | 1,249,885 | `2872de858369bfba1f0c0b52d699caaabd0fd5731d3f26ac4560ad59e1a7614d` |

Both standalone pages passed the original size, payload and notice checks. South retains 8,406 gzip bytes of headroom. A separate source export and pinned dependency install reproduced the complete `dist` tree byte for byte.

All 349 Node tests and both physics soaks of 72,000 ticks passed. Eight offline browser starts passed across both packages and renderers with native and fallback decoders. The first concurrent WebGPU packaging check timed out waiting for South's Start control and passed on retry. The acceptance register reports 16 verified phases and the release check blocks at 16 of 30.

## Reproduce

Set CHROME to Chromium 143.0.7499.0 and use the matching SwiftShader libraries for software WebGL 2 and WebGPU. Set OUT to an existing directory for captures. To reproduce the parent failure, point TRAINING_PAGE at the parent's packaged Training HTML and run the pen case under GPU=0.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
for GPU in 0 1; do
  export GPU
  JUMP_CHORD=pen node tests/flight-browser.js
  JUMP_CHORD=mouse node tests/flight-browser.js
  node tests/packed-browser.js
done
GPU=0 node tests/flight-browser.js
GPU=0 JUMP_KEY=Enter node tests/flight-browser.js
GPU=1 JUMP_KEY=Space node tests/flight-browser.js
npm run readiness
npm run readiness -- --release
```

Phase 05 still needs the physical-device input matrix. Check external mouse, active pen, touch, and keyboard activation during descent and after changing orientation or returning from a pause.
