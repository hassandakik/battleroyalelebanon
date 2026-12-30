# Compact field practice HUD

2026-12-30. Phase 05 software checks and Phase 01 package checks on build `53cea313bfa7d9c2`. Started from main `58a0b2f4702bdfe5a6393aecee058f8a3c66236d` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

At up to 290 CSS pixels of available height, field practice keeps the ammunition and health card above the fixed center sight. At up to 460 CSS pixels of width it limits the card to the space between the radar and edge controls, wraps the health line when needed, and keeps the optic button to the left of the sight. The touch pickup hint is shorter. The compact practice positioning excludes the squad HUD, whose roster already uses the upper lane.

The exact parent packaged build `519b45333b5eef01` failed the first Sidon check at 360 × 250. Its status card bottom was 41 px below the top edge of the sight and the card also intersected Fire and the touch pickup hint. The candidate's status card has a 2 px gap above the sight, with the sight fixed at the viewport center.

## Reproduce

Use Node 24.24.0, Chromium 143 and a writable capture directory.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/captures
node tests/compact-field.js
VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json GPU=1 node tests/compact-field.js
ALL_SIZES=1 node tests/field-layout.js
node tests/packed-browser.js
node tests/readiness.js
```

Use `OFFLINE_PAGE=/path/to/parent/Lebanon-Training.html` with the compact field fixture to reproduce the original overlap. The fixture runs actual offline Sidon practice using touch input and software graphics. The 420 × 270 cutout case substitutes 36 px left and right and 21 px bottom insets in the shipped CSS. Neither the viewports nor these insets constitute physical-device evidence.

## Browser results

On both software WebGL 2 and WebGPU the status card cleared the sight and other measured controls at rest, after collecting and enabling the 2× optic, during a reload, after resizing and adding the simulated cutout, and after pausing and resuming. The shot took magazine count from 24 to 23. Reload restored 24 and used one round of reserve. The existing field layout matrix passed 3,888 simulated combinations across three touch sizes.

The package smoke test's first complete-build attempt timed out while opening South under concurrent load. A repeat reached gameplay through the native and fallback loaders for both Training and South.

## Visual review

Reviewed the parent and candidate hip-fire view, the candidate 2× optic view, the active reload ring and the simulated cutout. In the candidate captures the ammo and health readout is readable above the sight, while the optic and Fire remain reachable by touch. The scope dot and reload ring stay centered over the scene.

| Capture | SHA-256 |
| --- | --- |
| Parent, WebGL 2, ready | `5e05a1397c9eab52b59bf43768066befccd8780350c49228b0704442d11e5d9a` |
| Candidate, WebGL 2, scoped | `c82fa184ec3aa1dcc0057df813b350ba629c41421935383f63b9e31cbbdc531b` |
| Candidate, WebGPU, reload | `161d36e5f6d092086e7ff390fbb2d19990ff88533750fd17c7826d2910c74f65` |
| Candidate, WebGPU, simulated cutout | `4d4c3005430f77bfd7ba6ac007fd3b668209e7fd5e789d62fe28f2b135b3e104` |

## Node suite

All 346 tests passed on the complete retry. The preceding serial run reached 345 passes and hit the known intermittent V8 native worker-recovery crash (`Check failed: (location_) != nullptr`). All four worker-recovery tests passed in a separate focused run. The release readiness command continues to block release.

## Package measurements

Two independently installed builds produced identical `dist` bytes. Both packages passed the original 3.5 MiB raw and 1.2 MiB gzip limits and the release integrity checks.

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,892,846 | 863,769 | `6bd79ec2246488c152b0e744fd9b9fcb4b513be738c440784fe606a38581de43` |
| South | 1,695,573 | 1,248,252 | `b318a1a177129478b8e7432ba60ac7d9523d14a32722a40ca40881223d3cbb16` |

South retains 10,039 gzip bytes of headroom. The readiness register remains at 16 verified phases. Phase 05 still needs real touch, safe-area, focus and orientation verification on the device matrix. Continue with the short district-match layout so long squad rosters, health and notices can coexist during a live round.
