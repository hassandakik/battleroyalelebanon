# Progress register

Working checkpoint for resuming after an interruption. ROADMAP.md and acceptance.json stay authoritative for phase status. A row says "passed" only when the command ran and exited 0 on the named machine.

## How to resume on the MacBook

- Apple M2, 8 GB, macOS. Node 24 through nvm (`nvm use 24`; the machine default stays 20). `CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`.
- Browser suites on the real GPU: `node --import ./tests/hardware.js tests/<suite>.js`. macOS Chrome ignores `--disable-webgpu`, so the preload selects the requested backend and refuses software rendering.
- New visitor check, local or live: `URL=https://battleroyalelebanon.pages.dev/ node tests/visitor.js`.
- Never put a CI skip marker in a commit that reaches main: Cloudflare then leaves the public site stale.

## Fixed

| Date | Problem | Resolution |
|---|---|---|
| 2026-12-28 | Public game (build a3a302e37d50dfd2) stopped at boot in every fresh browser: two elements shared `id="outfit"` | Fixed in 8674bcd but not deployed because of its skip marker. Regression test in tests/markup.test.js |
| 2026-12-28 | brand-intro suite clicked after the 2.4 s ident ended on fast hardware | Test freezes the ident while sending input |
| 2026-12-28 | arena-features suite matched two account summaries | Uses the account summary id |
| 2026-12-28 | First rooftop round froze 650–870 ms while shaders compiled | Arena is drawn behind the menu first; longest frame about 17 ms on the M2 |
| 2026-12-28 | Turning the microphone off (or losing the connection) during voice setup could stop a player's room polling for good. The server dropped them after 30 s with no message | WebRTC never settles work on a closed connection; closing a link now releases it. tests/voice-close.test.js fails on the old code. The two-browser suite failed 2 of 8 runs before and 0 of 12 after |
| 2026-12-28 | One visitor could hold all 256 room sessions | At most 16 live sessions per network when a trusted proxy header is configured |
| 2026-12-28 | lifecycle suite sent touches under the ident; device-loss suite expected a slash before `#webgl`; finished suites waited minutes on Chrome's pipes | Test and preload corrections only |
| 2026-12-28 | Public host sends the 855 KB engine at 150–450 KB/s in Lebanon, so Play now took 5–9 s | The lobby downloads it in the background after loading (not for data saver or 2G), and map files once chosen. tests/lobby-prefetch.js on a slow server: 2.7 s down to 0.7 s. Needs the plain `npm run build` output |
| 2026-12-28 | First district match froze about 1.2 s on WebGPU while shaders compiled | A flight and drop are drawn once behind the menu and undone. No frame over 60 ms afterwards |
| 2026-12-28 | Safari can swallow the Escape press while the mouse is locked, so automation could not pause | A release without a press now pauses too |
| 2026-12-28 | Pressing Play mid-download began it again, and transfers from the public host sometimes stop for seconds partway; one live phone-layout visit waited over 60 s and another run was cut off at 120 s | Play keeps the download and shows its percentage. The lobby asks again after 6 silent seconds, up to four times. 32 of 32 later live visits that pressed Play at once arrived (median 8.0 s, worst 11.8 s); none stalled, so only the stalled-server test has exercised the retry |

## Hardware browser results · Chrome 158, Apple M2 (Metal) · merged with 2685537

All rows ran headless on the real GPU. Node 24 unit suite: 329 of 329.

| Suite | WebGL 2 | WebGPU |
|---|---|---|
| browser.js smoke, frame-pace.js (before the 2685537 merge) | passed | passed |
| battle.js offline round, audio, practice record | passed | passed |
| battle.js --rooms (friend, chat, synthetic voice, reconnect, report, ping, remove) | 12 of 12 | not run |
| arena-features-browser.js FFA, Relay, Control | FFA and Relay passed | all three passed |
| district-battle.js Downtown, area 9, South (drop, landing, shot, restart) | phone layout passed | passed |
| district-battle.js FULL=1, to results and rematch: Downtown (20), South (40) | passed | not run |
| play.js, lifecycle.js, device-loss.js, field-input.js | passed | passed |
| district-online.js, paused-squad.js, spectator.js, featured-browser.js, national-browser.js, south-browser.js | passed | not run |
| flight, drop-planner, brand-intro, arena-input, quality-switch, radar, guidance, trigger, practice, rain, cues, map-recovery | passed | not run |
| lobby-browser.js, lobby-social-browser.js (device link, presence, invitation, revocation) | no 3D; passed | – |
| touch-layout, arena-layout, field-layout ALL_SIZES, district-layout | passed | – |

Voice used a synthetic tone, not a real microphone. Phone rows are emulated layouts, not phones.

## Combat expansion · Linux container, software WebGL 2 · build b86c2dee13ed9488

Branch `claude/eager-pasteur-fhgr9e`, pull request 12. Node 24.24.0: 465 of 465 unit tests, release and package checks, two 72,000-tick soaks; most browser suites and the soaks ran one `main` merge earlier, as the evidence file lists. On top of the earlier weapons, knockdown, prone and touch editor work it now has a crawl pose, quiet walking and footsteps, squads of five, a pistol slot, knife, smoke and flash grenades, vest and backpack levels, cash and buy stations, houses with loot, a scoreboard, touch aim help and auto fire, a weapon row in the bag, an opening shot, bot voice lines, the Sabotage format, boats, a goods lift, a helicopter and install as an app. Chromium suites passed: escape-input, play, bag, bag-weapons, touch-layout, touch-arrange, field-layout (1,296), field-input, district-battle (also SQUAD=5 and AREA=101), district-online, paused-squad, spectator, national-browser, south-browser, vehicle-models, arena-input, arena-layout, sabotage-http, sabotage-browser, lobby-http, lobby-browser, install-browser, lobby-prefetch. None of this ran on the MacBook, WebGPU, Safari or a phone. See [evidence/combat-expansion.md](evidence/combat-expansion.md).

## Cannot pass here

- mouse-chord.js and bag.js: automated Chrome refuses pointer lock, even on a blank page. The drag-to-look path is covered.
- fleet-browser.js needs reference screenshots from an old build.

## Safari 27 and endurance

See [evidence/macbook-m2.md](evidence/macbook-m2.md). Run `npm run build`, close Safari, then `PARTS=lobby,arena,district,full node tests/safari.js`. `PARTS=rooms` needs `npm run preview:offline`.

## Next

1. Physical iPhone and Android checks. Not tested.
2. Safari frame rate with Low Power Mode off; Downtown WebGL 2 at High (49.6 FPS).
3. The owner raised the offline page gzip limit from 1.2 MiB to 1.5 MiB on 2026-12-31 for the combat expansion.
5. Combat expansion on real hardware: frame rate with 100 players and ground cover, a real controller, WebGPU and Safari.
6. Online rooms still field 40 on large maps. Raising that needs the load tiers rerun.
4. Public multiplayer needs a hosted room server and the owner's approval. Pages is static.
7. The owner raised the offline page limits to 4 MiB raw and 2.75 MiB gzip on 2027-01-01 for the realistic characters.
8. Second expansion on real hardware ([evidence](evidence/second-expansion.md)): frame rate with realistic characters and 150 players, the plane and quad on touch and a controller, music and device speech by ear, and a native reading of the Arabic lines.
9. Landscape on a real phone ([evidence](evidence/phone-landscape.md)): that an Android phone goes full screen and turns on the first tap, what an iPhone shows, and an installed app on both.
10. Third expansion on real hardware ([evidence](evidence/third-expansion.md)): frame rate with photo textures on a phone, the big map and touch check on a real screen, the 8× view, and deathmatch between two real devices.
