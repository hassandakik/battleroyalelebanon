# LAST 961 — MacBook / device and follow-up handoff
Start from the newest GitHub main and preserve any concurrent work. Current candidate fingerprint: 87ff50cccba14240. This is an implementation candidate, not a release or claim of hardware acceptance. Keep all deadlines, safety requirements and production thresholds in PRODUCTION.md and acceptance.json. Previous M2 evidence in PROGRESS.md is for earlier builds. No paid service, copied assets, hosted CI or deployment without owner approval. Verify Windows integration 2b98a322ec24a8b213b3e9b1acf1e61f70517647 remains in ancestry.

## First priority: test current browser/game changes
On the real MacBook clone, fetch main, preserve local uncommitted work, fast-forward only (or stop to reconcile). Use Node 24 and the installed real Chrome (see PROGRESS.md).
```sh
nvm use 24
npm ci
npm run preview:offline
node tests/production-package.js
node --test --test-concurrency=1 tests/*.test.js
export CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
node --import ./tests/hardware.js tests/lobby-browser.js
node --import ./tests/hardware.js tests/lobby-social-browser.js
node --import ./tests/hardware.js tests/drop-planner-browser.js
node --import ./tests/hardware.js tests/touch-layout.js
ALL_SIZES=1 node --import ./tests/hardware.js tests/field-layout.js
node --import ./tests/hardware.js tests/field-input.js
node --import ./tests/hardware.js tests/flight-browser.js
MODE=FFA node --import ./tests/hardware.js tests/arena-features-browser.js
MODE=Relay node --import ./tests/hardware.js tests/arena-features-browser.js
node --import ./tests/hardware.js tests/arena-input.js
AREA=0,9,100 PHONE=1 SQUAD=4 node --import ./tests/hardware.js tests/district-battle.js
AREA=0,9,100 GPU=1 SQUAD=4 node --import ./tests/hardware.js tests/district-battle.js
node --import ./tests/hardware.js tests/district-online.js
node --import ./tests/hardware.js tests/national-browser.js
```
Run full rounds/rematches and the remaining suites in PRODUCTION.md on both supported renderer paths. Specifically:
- Check the independent lobby at multiple sizes: scope shortcuts, remembered mode/area, FFA solo-only size, profile and mission/pass handoff, true presence, offline fallback, focus and overflow. Verify single-use device link, persisted profile on second browser, original-device revocation, opt-in mutual friend presence and private room invitations through the actual join, with security review of token handling, limits and blocked contacts.
- Check the tactical map via M and pause menu (including online room pause): accurate route/ring/squad, tap and arrow pinning, clear/restart/exit, radar marker, and no newly disclosed enemies. Offline time freezes, online time does not. Test automatic flight departure while online map is open. The self-contained file intentionally omits this optional web module; use local HTTP for planner tests.
- Requalify the now-passing touch layouts (all three sizes and Strong contrast), check all safe areas and rotation, smooth dead-zone response, held sprint transitions, independent thumb aim/fire, pointer cancel, and no stuck movement. Capture screenshots/video and exact logs for failures. Touch emulation on an M2 is not iPhone/Android hardware.
- Inspect aircraft orbit, extended chute lens, propeller and chute-opening cue/mute/pause, harness pose, unobscured canopy and disabled airborne combat HUD, landing, roof and collision, rig animation and scene polish on real WebGL2/WebGPU; make sure keyboard and touch work. Review frame and resource budgets and record all results.
- Run device test and endurance on M2, actual iPhone Safari and lower-end actual Android Chrome. Use original 30 FPS/p95 <=40 ms low-end and >=58 FPS/p95 <=20 ms capable targets; record build, backend, device, OS, viewport, thermal/memory and images. Record real device-loss/recovery, texture allocations, shadow/AO comparisons and listening/pronunciation. Do not substitute software rendering or emulated mobile.
- Requalify online room synchronization, reconnect, all documented population/load tiers and mixed actual browsers, and perform independent security/privacy review. Internet/public backend and final CI/release remain approval-gated.

## Independent implementation still to do
1. Animation and movement polish: original sprint/slide system with shared authority and collision checks; vault/crouch/freefall, cabin/exit and landing animation, camera transition tuning. No physics shortcut that changes server fairness.
2. Visual quality: higher-quality original Lebanese landmarks, scenery and interiors; PBR/lighting, LOD, character/vehicle/weapon models and effects; preserve texture, download, memory and frame budgets.
3. Combat polish: six weapons in two slots, helmet, 4× scope, grenades, bandages, energy drinks, a kill feed, a hit direction arc and per-weapon tones are implemented on branch `claude/eager-pasteur-fhgr9e` (see evidence/combat-expansion.md). An extended magazine, the second gun on the back, crosshair settings and a touch layout editor (Move in the bag) are in as well. A pistol slot, knife, smoke and flash grenades, vest and backpack levels, cash, buy stations, a weapon row in the bag, a scoreboard, touch aim help and auto fire and bot voice lines are in too. Still open: muzzle and stock attachments, recorded audio, bots using the new gear, and requalifying the touch layouts with the new bag buttons, the weapon row and the layout editor on real phones.
4. Match features: squad knockdown and revive are implemented with the match as the only authority (rules in evidence/combat-expansion.md). Offline large maps run 100 players, eight ring stages and supply drops. Prone, crawling, sprint slides, drop dives and cutting the parachute are implemented in the shared controller and followed by the room server. A crawl pose, quiet walking with footsteps, offline squads of five, small houses with loot, boats on coastal maps, a goods lift, a flyable helicopter and Sabotage (plant and defuse in the Rooftop arena) are implemented as well. Still open: 100-player online rooms after the load tiers are rerun, buy-back for people in rooms, final-elimination replay for district and national matches, realistic character models.
5. Player experience: trusted-device linking and mutual friend presence/invites are now implemented; all-device-loss recovery, primary-device succession, richer mission/pass/cosmetic progress UI, quick match, clear honest live server status. The hosted static site can be installed as an app (manifest and service worker; pages are network first). Existing accounts/profiles, pass, daily missions, friends and objective modes must be extended rather than duplicated.
6. Live multiplayer: secure actual authoritative room backend, capacity and cost analysis, free-only hosting proposal. No public service or deployment without explicit owner approval. Final free CI, rollback and publication only after all acceptance gates.

7. Second expansion (evidence/second-expansion.md, pull request 13): more weapons and fittings, fuel, a quad and a light plane, realistic characters, comfort settings, music, announcer and Arabic bot lines, small buildings and landmarks, and Sabotage 3D are implemented and checked in software rendering only. Still to do on real hardware: everything under "Not verified" in that file.
8. Server list, ranked play and Google sign-in exist for the local room server only (evidence/public-multiplayer-plan.md). Nothing public is enabled. Going public needs the owner's hosting approval, an independent security review, the load tiers on the real host, and a Google client ID that only the owner can create.

Record exact commit, build fingerprint, commands, pass/fail and physical evidence in repository evidence files, ROADMAP and acceptance.json. Keep the 16 verified scoped records distinct from implemented/open phases, reopen on regression and do not declare all 30 complete without evidence. Guard main against concurrent changes; use non-force fast-forward and [skip ci] when explicitly asked not to deploy.
