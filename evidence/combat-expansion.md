# Combat expansion: weapons, knockdown, 100-player battles

Build `8a27c965bc3d0935` starts from `fbd54ea4d977f4de451ea76897fce34599175394`. Branch `claude/eager-pasteur-fhgr9e`, pull request 12.

This is an implementation candidate checked in a Linux container with software rendering. Nothing here was run on a physical phone, in Safari, on WebGPU or at an online load tier.

## What changed

- Six weapons share one table for the range, bots and the room server: carbine (unchanged), SMG, shotgun, marksman rifle, sniper rifle and machine gun. Each has its own damage, falloff, range, rate of fire, magazine, reload and ammunition. Players carry two; the server owns both slots and their magazines.
- New gear: helmet, 4× scope, grenades, bandages and energy drinks. Heal picks first aid, a bandage or a drink by current health.
- Grenades are simulated by the match: three-second fuse, nine-metre blast, blocked by cover, no squad damage.
- Squad knockdown. The match decides it: the first fall is a knockdown only while a squad mate still stands. A downed player crawls at 30% speed, cannot act, takes no armor reduction and loses 4 HP a second from 100. A standing, unmounted mate within 2.4 m who is not firing revives in six seconds to 30 HP. When the last standing member falls, the downed ones are out with them and the same rival is credited. Browsers only display this state.
- Large maps run 100 players offline through eight ring stages (about 15 minutes) with about 400 cases. Online rooms keep their existing 40.
- From the second circle on a supply drop parachutes into the next circle with the best loot of the match.
- A fourth vehicle, a four-seat pickup. The browser and the server park vehicles from one shared list.
- Display only: kill feed on wide screens, squad down and elimination notices, a red arc toward the rival who hit you, each character's own weapon in third person, a firing tone per weapon, and grass, shrubs and stones around the camera.
- A standard controller moves, looks, fires, brakes and triggers the action keys.

## Determinism

The match's original random sequence is untouched. Weapon, gear and grenade rolls use a second sequence and bandage and drink rolls a third, so existing seeded loot keeps its place. Squad tests that expected one hit to eliminate now expect a knockdown first. Offline large-map tests expect 100 players.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,923,181 | 874,253 | `83189a607ef262cc703567ac4192a4dd2ff6201d790716eb772be6bb39a5820c` |
| South | 1,711,214 | 1,257,317 | `520cfadf899bb15172696131294f06bb3ad98466541b61d11ed6ee2841885ffa` |

Both meet the original 3.5 MiB raw and 1.2 MiB gzip limits. South has 974 gzip bytes of headroom. A second independent install was not built, so byte-for-byte repeatability is not claimed for this build.

## Results

Node 24.24.0, Chromium from Playwright 1.58.2, WebGL 2 on SwiftShader.

| Check | Result |
| --- | --- |
| `node --test --test-concurrency=3 tests/*.test.js` | 373 of 373 |
| `node tests/production-package.js`, `node tests/release.js` | passed |
| `npm run soak` (before `fbd54ea` was merged) | two passes of 72,000 physics ticks |
| `arena-input.js`, `escape-input.js`, `play.js`, `bag.js`, `district-battle.js`, `district-online.js` on this build | passed |
| `touch-layout.js`, `field-input.js` | passed |
| `field-layout.js` | 1,296 layouts, 0 failed |
| `district-battle.js`; `SQUAD=4 FULL=1` to result and rematch; `AREA=100` with 100 players | passed |
| `district-online.js`, `paused-squad.js`, `spectator.js` | passed |
| `national-browser.js`, `south-browser.js` | passed |

The touch-layout, field-input, field-layout, full squad, 100-player, paused-squad, spectator, national and south runs used the same sources built with Node 22.24.0, before `25985fb` and `fbd54ea` were merged.

New unit suites: `arsenal`, `knockdown`, `supply-drop`, `cover`, `healing`, `gamepad`, plus an online case for server-owned weapon slots and grenades.

## Not done or not checked

- WebGPU, Safari, physical iPhone and Android, real controllers.
- Online rooms at 100 players. The room server still fields 40 on large maps and no load tier was rerun.
- Prone, sliding, building interiors, new landmark art and recorded audio.
- Frame rate on real hardware with 100 players and ground cover. Software rendering here reached 6 to 10 FPS, the same as before the change.

## Reproduce

```sh
npm ci
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=3 tests/*.test.js
npm run soak
export CHROME=/path/to/chromium
for t in escape-input play bag touch-layout field-layout field-input district-battle district-online paused-squad spectator national-browser south-browser; do node tests/$t.js; done
SQUAD=4 FULL=1 node tests/district-battle.js
AREA=100 node tests/district-battle.js
```
