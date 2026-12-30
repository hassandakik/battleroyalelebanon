# Short touch action notices

2026-12-30. Phase 05 software evidence and Phase 01 package checks on build `072ab69de7d9b706`. Started from live main `4fe8af7e99c4db7ae62ce23d3de2c6439fae61af`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The parent failed the first visual geometry check at 360 × 250 with simulated 36 px side insets and a 21 px bottom inset. The complete vault instruction intersected Duck. Short grounded touch layouts now give notices a single line above the action row. The row moves down 8 px, leaving the movement pad, optic, Fire and Jump in place. The FPS and attribution strips still fit along the bottom. When the sight signals cover during a notice, the warning appears inline. Unusually long room messages can end in an ellipsis visually, and the complete message stays in the live region.

## Reproduce

Use Node 24.24.0, Chromium 143 and a writable capture directory.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/captures
node tests/compact-field.js
LIVE=1 node tests/compact-squad.js
VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json GPU=1 LIVE=1 node tests/compact-squad.js
ALL_SIZES=1 node tests/field-layout.js
node tests/packed-browser.js
node tests/readiness.js
```

Set `OFFLINE_PAGE=/path/to/parent/Lebanon-Training.html` on the squad fixture to reproduce the original overlap. Geometry checks use simulated dimensions and insets. Live checks use local software renderers.

## Browser and local results

All 346 Node tests passed. The offline Sidon practice test triggered the real vault action at 360 × 250 with simulated cutouts and the FPS display on. The complete feedback fit on one line, 2 px above the visible action buttons. Pause and resume restored the centered sight, optic and ammo readout. Both software renderers completed a four-player squad drop, reload and pause/resume. All 110 short-squad cases passed with long rosters, notice and cover combinations, and all 3,888 cases in the existing layout matrix passed.

Reviewed the following captures. The practice fixture paused the game animation callbacks only while capturing the transient vault hint. Software frame rates in the images are outside physical performance evidence.

| Capture | SHA-256 |
| --- | --- |
| Sidon practice vault feedback with simulated cutouts | `5f392905de2802bf4173239829767f16f31c66e8dc638180af1c785bec00d8b7` |
| Sidon squad landing notice, software WebGPU | `dec22b75b5a43a07e67090af32b3e4fcd8f8f4bf252f5a41d6bc98107194822b` |

## Package measurements

Two builds with separate installs produced identical `dist` bytes. Both offline pages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and release integrity checks. Both reached gameplay with the native and fallback offline loaders.

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,895,585 | 864,211 | `5d59b60bcac100cfba6b9607f6d9ccf968d5939a708300618999c506787c0b57` |
| South | 1,698,136 | 1,248,622 | `4e45f17b5d6d418e3cc5edcf938d1ed83f11975a7f608cf29fcf1be59a2625aa` |

South retains 9,669 gzip bytes of headroom.

Phase 05 remains open for physical touch, safe-area, focus and rotation validation. Next check door and vehicle prompts that are visible together in very short grounded layouts. The register still records 16 verified phases.
