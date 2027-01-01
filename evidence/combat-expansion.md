# Combat expansion: weapons, knockdown, 100-player battles

Build `b86c2dee13ed9488` starts from `210127d`, the live `main` commit when it was built. Branch `claude/eager-pasteur-fhgr9e`, pull request 12.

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
- Touch layout editor. **Move** in the bag (touch only) lets a player drag the stick, Jump, Fire, the optic button, Ride and the action row, and make the selected one smaller or larger (70% to 150%). Positions are kept on the device as fractions of the screen, clamped to the screen edges when applied, and removed by Reset. Game input is off while the editor is open; the match itself does not pause.

## Parity follow-up (2027-01-01)

Added after the list above, on the same branch:

- Movement: a lying player is posed prone on the elbows with alternating limbs, and a downed one slumps, instead of one rotated standing pose. L toggles a quiet walk at half speed. Footsteps of others are audible to about 26 m running and 11 m walking and not at all when quiet, crouched or prone; bots notice a running person from a quarter farther. Offline squads go up to five.
- Gear: a pistol that is never dropped (third slot, key 4, shares ordinary rounds), a knife (K; 55 damage at 2.3 m), smoke grenades (15 s cloud that blocks bot sight and the hit check) and flash grenades (screen white-out within 14 m, strongest when facing it; bots hold fire about 3 s), vests and backpacks in levels 1 to 3 (armor limit 100/125/150/200; larger carry limits). The room server owns all of it; the snapshot carries grenade kinds, clouds and the pistol.
- Money: $150 per elimination and cash in cases. Buy stations (two to four per district map, more on large maps) sell ammunition, healing, grenades, armor, helmet, vest, backpack, attachments and weapons, offline and in rooms. In squads $1,000 brings an eliminated bot mate back by parachute.
- Houses: up to twelve one-room houses per district on level lots that held a tree, each with a case inside, a doorway with steps, and walls and roof that stop shots, sight and bot vision. A physics test walks into every house of all 27 districts (`HOUSES=all`).
- Interface: a scoreboard (hold Tab; Scores in the bag on touch), touch aim help and optional touch auto fire, a weapon row in the bag (press to hold, drag to swap the main weapons or to drop one), a four-second opening shot that any input skips and reduced motion disables, and bot voice lines as captions with optional speech by a voice installed on the device (never a remote voice; silent with the game sound off).
- Sabotage, a plant-and-defuse Rooftop format for two teams, offline with bots and in local rooms: 3 s plant at site A or B, 25 s fuse, 5 s defuse, 40 s rounds without respawns, sides trade after three rounds, first to four. The Rooftop arena also reads a standard controller.
- Install as an app on the hosted static site: a web manifest, icons and a service worker. Pages and unfingerprinted files are always fetched from the network when it answers and the cache is only the offline fallback; fingerprinted build files are cache first; other origins, non-GET requests, ranges and the room server's routes are never touched. The two offline pages and the room-server lobby load none of it.
- Boats on the coastal South and national maps (three to six per match, four seats, 15 m/s), with real shallow water: offshore collision now follows the drawn seabed, walkers may wade to 0.6 m, wheeled vehicles still stop at the land mask. Single-district maps have no sea and no boats.
- A goods lift on the east wall of every furnished building, yard to roof in about 2.7 s, called or ridden with Use. It is a door record in the snapshot, moved by the server each tick; it stops above anybody underneath.
- Fix: in rooms the browser drew the fourth to sixth vehicles as car, bike, truck while the server simulated pickup, car, bike. Both now take kinds in parking order.
- A flyable light helicopter in battle matches: one per district, up to four on large maps, four seats, 28 m/s, 6 m/s climb, a 120 m ceiling above the ground, self-hover, collisions with terrain, buildings and vehicles, landing on ground and flat roofs. One fixed-step flight model runs in the browser, in prediction and on the room server. Leaving above 3 m over land reuses the parachute drop; a pilotless machine sinks at 4 m/s and lands, and the server flies down a silent pilot. Bots never take it.

The snapshot format changed (pistol and grenade kinds, clouds, buy stations, boat flag, lift value in the door list, helicopter flag), so the page and a room server must be deployed together.

## Determinism

The match's original random sequence is untouched. Weapon, gear and grenade rolls use a second sequence and bandage and drink rolls a third and the extended magazine a fourth, so existing seeded loot keeps its place. Vest, backpack, smoke, flash and cash rolls use a fifth sequence, then house cases and buy stations are appended after all earlier set-up; boats use a sequence of their own after the road vehicles, and helicopters one after the boats. Earlier loot, bots, landings and road parking keep their course, and tests assert it. Squad tests that expected one hit to eliminate now expect a knockdown first. Offline large-map tests expect 100 players.

## Offline packages

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,974,643 | 894,547 | `066bb0251343a1d028a68bc608f21814b603e5e68579022d4d9bf74917fc171d` |
| South | 1,736,645 | 1,273,795 | `f94bf079e06e5496454e2a2b6c870f31f76bb095276435cd51cbf505dff7ab30` |

Both meet the 3.5 MiB raw limit and the 1.5 MiB gzip limit. The owner raised the gzip limit from 1.2 MiB on 2026-12-31; South is now 15,504 bytes over the old limit and 299,069 bytes under the new one. A second independent install was not built, so byte-for-byte repeatability is not claimed for this build.

## Results

Node 24.24.0, Chromium from Playwright 1.58.2, WebGL 2 on SwiftShader.

| Check | Result |
| --- | --- |
| `node --test --test-concurrency=3 tests/*.test.js` | 465 of 465 |
| `node tests/production-package.js`, `node tests/release.js` | passed |
| `npm run soak` | two passes of 72,000 physics ticks |
| `bag.js`, `bag-weapons.js` (new), `play.js`, `field-input.js`, `touch-layout.js`, `touch-arrange.js`, `escape-input.js`, `paused-squad.js`, `spectator.js` | passed |
| `field-layout.js` | 1,296 layouts, 0 failed |
| `district-battle.js`, also `SQUAD=5` and `AREA=101` (coastal Tyre); `district-online.js` | passed |
| `south-browser.js`, `national-browser.js`, `vehicle-models.js`, `grade-ride.js`, `border-ride.js` | passed |
| `arena-input.js`, `arena-layout.js`, `sabotage-http.js` (new), `sabotage-browser.js` (new) | passed |
| `lobby-http.js`, `lobby-browser.js` | passed |
| `install-browser.js` (new), `lobby-prefetch.js` on the plain build | passed |

The unit suite, the package and release checks and `play.js`, `bag.js`, `bag-weapons.js`, `field-input.js`, `district-battle.js`, `training-cues.js` and `training-tracers-browser.js` ran on this build. The other browser rows and the soak ran on build `cf26c8dab0fc120b`, one merge earlier; the only source difference is `210127d` from `main`, which reuses steady tracer buffers in the training range (`src/range.js`).

New unit suites since the first list: `chatter`, `sabotage`, `offline-cache`, `boat`, `lift`, `helicopter`, plus cases in `arsenal` (pistol, knife, smoke and flash, vest and backpack, cash and buying, buy stations, houses, buy-back, weapon reorder and drop), `posture` (footsteps), `royale` (walking into a house) and `online` (boat trip, lift ride, helicopter flight).

Existing tests that changed, and why:

- Houses replaced some trees, which moved the bot grid. The squad-follow test now names its coordinates instead of an index into the grid; the bot-driving test tries up to three seeds per district; the grenade knock-down test places the rival 0.6 m away instead of relying on where a bot happened to step. What each asserts is unchanged.
- `terrain-seams`: three tests pinned collision to the raw height map; they now require the drawn seabed offshore and unchanged heights on walkable land.
- `online` "both sides agree at the edge of the map" now allows wading depth (0.6 m) beyond the land mask, still agreeing within 5 cm.
- `arsenal`: a weapon picked up while only the pistol is carried now comes to hand.
- `royale` vehicle scatter asserts the kind order shared with the server.
- `practice` and `arena-layout` learned the Sabotage format.
- `boat` and `online`: vehicle counts and the order after road parking now allow for helicopters appended after the boats.

`radar-paint.js` was not run: it compares against a parent source directory named in `BASE_RADAR` and is a measurement for the radar commits on `main`, not a gate for this branch.

In-game checks by screenshot on software WebGL 2 (dev server, temporary debug handle removed afterwards): opening shot, buy station prompt and list, buying, weapon drag-and-drop, pistol, scoreboard on keyboard and touch, smoke cloud, flash white-out value, touch aim target and automatic shots at a bot, a house interior, boat moored, boarded and under way at Tyre, the lift in district 0 and at Tyre, and a Sabotage round, the helicopter parked, flying and landed.

## Not done or not checked

- Hosted public multiplayer with a server list, and ranked play with sign-in. Both need a public backend, credentials and a cost decision from the owner, and the security and runtime qualification that AGENTS.md requires first. The hosted site stays static.
- Realistic rigged human models. The character is still the procedural low-poly soldier; realistic models need licensed art and would not fit the offline page budget as it stands.
- WebGPU, Safari, physical iPhone and Android, real controllers. The install prompt was simulated; no real install on Android, iOS or desktop was done, and the service worker ran only in Chromium.
- Online rooms at 100 players. The room server still fields 40 on large maps and no load tier was rerun.
- Buy-back returns bot squad mates only, not people in a room. Bots do not shop, throw smoke or flash grenades, use the knife, enter the small houses, take boats or helicopters or ride the lift.
- Boats exist only in battle matches; there is no swimming and the hull does not bob. Offline, a lift moves only while the player is on foot. The helicopter's touch and controller inputs, its sound and a flight against a live room server in a real browser were not exercised; online flight is covered by the server-and-browser-model unit cases. It can set down on the sea, where nobody can get out.
- New landmark art and recorded audio.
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
for t in escape-input play bag bag-weapons touch-layout touch-arrange field-layout field-input district-battle district-online paused-squad spectator national-browser south-browser vehicle-models arena-input arena-layout sabotage-http sabotage-browser lobby-http lobby-browser; do node tests/$t.js; done
SQUAD=5 node tests/district-battle.js
AREA=101 node tests/district-battle.js
HOUSES=all node --test tests/royale.test.js
npm run build && node tests/install-browser.js && node tests/lobby-prefetch.js
```
