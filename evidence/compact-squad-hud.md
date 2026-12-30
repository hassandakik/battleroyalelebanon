# Short touch squad HUD

2026-12-30. Phase 05 software evidence and Phase 01 package checks on build `38effe3eec908a16`. Started from live main `6622c4bf730edb6d0899492527c8e48195b600cd`, which contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

The short grounded touch layout at 290 CSS px or less reserves a top area for the match headline and two roster columns. The health and ammo card sits above the fixed center sight. Long teammate names can shorten visually while the badge keeps its full text, health number, health bar and spectator highlight. The narrower radar and raised Ping control leave room for the movement pad and Jump. The 2× button sits to the left of the sight.

Using the parent offline HTML with the fixture's roster data failed because the status box overlapped vitals at 360 × 250. On the candidate all 14 roster cases passed across seven widths and heights, with and without simulated cutouts. Each includes four teammates, long names, health numbers and an out state, visible loot hint, and a loaded optic. Checks cover control target reachability, no overlapping UI boxes, and readable teammate health. At the most constrained 360 × 250 fixture with 36 px side insets and a 21 px bottom inset, the roster ends at y=60, vitals start at y=63.34 and finish at y=103, and the sight starts at y=105.

## Reproduce

Use Node 24.24.0, Chromium 143 and a writable capture directory.

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=2 tests/*.test.js
export CHROME=/path/to/chromium OUT=/path/to/captures
LIVE=1 node tests/compact-squad.js
VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json GPU=1 LIVE=1 node tests/compact-squad.js
ALL_SIZES=1 node tests/field-layout.js
node tests/compact-field.js
node tests/packed-browser.js
node tests/readiness.js
```

Run the squad fixture without `LIVE=1` for geometry only. Set `OFFLINE_PAGE=/path/to/6622c4b/Lebanon-Training.html` to reproduce the parent overlap. The fixture uses simulated viewports and software Chromium. The physical device matrix is still required.

## Match and layout results

The packaged Sidon build passed a four-player squad drop on both software WebGL 2 and WebGPU. After the aircraft jump, manual chute and touchdown, the HUD kept an 11.67 px gap between the squad roster and vitals and 2 px between vitals and the centered sight at 360 × 250. Fire reduced the magazine from 24 to 23. Reload kept the gaps, and after resizing to 420 × 270 and pausing/resuming, the magazine was back to 24 with 47 rounds in reserve. The existing matrix passed all 3,888 layout cases. All 346 Node tests passed with the final squad code.

Reviewed the live WebGL 2 landing under fire, WebGPU reload and WebGPU resumed view. The teammate names and health values were visually separate, with the ammo readout clear above the sight. The short-screen radar is smaller to leave room for the stick. The longer vault feedback still overlaps Duck and Vault in the tightest simulated cutout. The parent had that overlap as well.

| Capture | SHA-256 |
| --- | --- |
| WebGL 2, landed | `9cdc84a6fd04d8462adee9e49a14d59148ce7fd0c2589fcee8f04b429cd6da40` |
| WebGPU, reloading | `5d9661805a3eee121d71e30f225a0ba92916b2b86d4ba75abed3b437d7fb0ee1` |
| WebGPU, resumed at 420 × 270 | `dee3903d85f20fa668680862c40dc59ea737708af3de500eaed5de9fccdf141b` |

## Package measurements

A separate install reproduced all of `dist` byte for byte. Both standalone files passed the original 3.5 MiB raw and 1.2 MiB gzip limits and release integrity checks. The offline smoke test reached gameplay via the native and fallback loaders on both pages.

| Page | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,894,506 | 864,067 | `d6f1d7de8a64352931586fada3cbe90659d52ab0b7a0668004036d6af64d323c` |
| South | 1,697,057 | 1,248,489 | `914896797370a88e4c5816842d73c2d64d35e59bf92945105652f8ec8f854b3e` |

South has 9,802 gzip bytes of headroom. The register still records 16 verified phases. Phase 05 still requires the physical-device checks for touch, safe areas and rotation. Test longer notices and interaction controls in the compact squad HUD.
