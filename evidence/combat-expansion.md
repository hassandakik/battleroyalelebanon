# Combat expansion: weapons, knockdown, 100-player battles

Build `e724d2a618257a4c` starts from `489bb47`, the live `main` commit when it was built. Branch `claude/eager-pasteur-fhgr9e`, pull request 12.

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
- Prone, crawl and slide. The shared character controller has three postures, so the room server decides them exactly as the browser predicts them. X lies down (capsule 0.70 m high); crawling is 1.1 m/s, or 1.7 m/s with Run; Jump or X gets up as far as the headroom allows. Crouch pressed on the ground above 6.5 m/s starts a 0.75-second slide along the current heading that fades from 10.5 to 3 m/s and ends crouched. A prone player is hit through four low zones laid along their facing, is noticed by bots at 45% of the usual distance and hit 40% less often, and travels as one more bit in the snapshot.
- During the drop, holding Run dives (free fall 40 m/s down and 8 m/s across instead of 25 and 15; canopy 12 and 6 instead of 7 and 9). A second Jump press more than 45 m above the ground cuts the canopy away; presses within 0.75 s of the last are ignored.
- The gun a player does not hold is drawn across their back and carried in the snapshot.
- An extended magazine (about one case in six, and every supply drop) fills the held weapon to 1.5 times its magazine. It rolls on a fourth seeded sequence.
- Settings gain a crosshair colour and size.

## Determinism

The match's original random sequence is untouched. Weapon, gear and grenade rolls use a second sequence and bandage and drink rolls a third and the extended magazine a fourth, so existing seeded loot keeps its place. Squad tests that expected one hit to eliminate now expect a knockdown first. Offline large-map tests expect 100 players.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,926,445 | 875,278 | `b77245ed1ff629b5457e1f90d625a14e0fc6be936031e063b1ae4d8ddef6f99e` |
| South | 1,713,373 | 1,258,555 | `0218146a0c2744aa2bf9beb3d80246d33ba346fb103b5f94013eafd3a6b2d27f` |

Both meet the 3.5 MiB raw limit and the 1.5 MiB gzip limit. The owner raised the gzip limit from 1.2 MiB on 2026-12-31; South is now 264 bytes over the old limit and 314,309 bytes under the new one. A second independent install was not built, so byte-for-byte repeatability is not claimed for this build.

## Results

Node 24.24.0, Chromium from Playwright 1.58.2, WebGL 2 on SwiftShader.

| Check | Result |
| --- | --- |
| `node --test --test-concurrency=3 tests/*.test.js` | 385 of 385 |
| `node tests/production-package.js`, `node tests/release.js` | passed |
| `arena-input.js`, `play.js`, `bag.js`, `district-battle.js`, `district-online.js` on this build | passed |
| `npm run soak` | two passes of 72,000 physics ticks |
| `escape-input.js`, `touch-layout.js`, `field-input.js`, `paused-squad.js`, `spectator.js` | passed |
| `field-layout.js` | 1,296 layouts, 0 failed |
| `SQUAD=4 FULL=1 district-battle.js` to result and rematch; `AREA=100` with 100 players | passed |
| `national-browser.js`, `south-browser.js` | passed |

The soak and the last four rows ran before `489bb47` was merged, on builds `6d756939dc65071f`, `5f07fa21e8894658` and (for `field-input.js`) `d0d7a0b691b7f591`. Those builds have the same movement code as this one; they differ by the extended magazine and by the Rooftops key-tap change that `489bb47` brought in. In a district match on the earlier build the page was also driven by hand through lying down, crawling, getting up and a slide, and the HUD read Prone, then Sliding, then Crouched.

New unit suites: `arsenal`, `knockdown`, `supply-drop`, `cover`, `healing`, `gamepad`, `posture`, plus online cases for server-owned weapon slots and grenades and for the server following a slide, lying down, a crawl and getting up at 200 ms.

## Not done or not checked

- WebGPU, Safari, physical iPhone and Android, real controllers.
- Online rooms at 100 players. The room server still fields 40 on large maps and no load tier was rerun.
- Building interiors, new landmark art and recorded audio.
- A lying or downed figure is one rotated standing pose, not a crawl animation. The slung gun is not drawn on the player's own third-person figure.
- Quiet walking, a touch layout editor, pistol and knife slots, smoke grenades, armor levels and buy stations.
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
