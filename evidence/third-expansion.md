# Third expansion: fittings, fire, buy extras, big map, deathmatch, monuments and snow

Build `1fb6b72c53230338` starts from `874a32b`, the `main` commit when it was built. Branch `claude/eager-pasteur-fhgr9e`.

This is an implementation candidate checked in a Linux container with software rendering. Nothing here was run on a physical phone, in Safari, on WebGPU, with a real controller or at an online load tier, and nothing was heard by ear.

## What changed

- Eleven more fittings: a holographic sight, a 3× and an 8× scope (the 8× reads the range), a compensator and a shotgun choke, an angled grip and a hand stop, a quick and an extended quick magazine, and a padded and a light stock in a new place. One fitting per place counts; the bag says what each does and whether it is in use. Later loot rolls on its own seeded sequence.
- A fire grenade (U, or Flame in the bag) that burns a patch for nine seconds; bots leave it and walk round it.
- Three things at buy stations: a self-revive kit, a scan that shows rivals within 90 m on the squad radar for twelve seconds, and a supply crate flown to the buyer.
- A full-screen map (M or comma, a tap on the radar, Map in the bag, a controller button) with zoom and drag, and a squad marker set by click, tap or keyboard cursor, or by the middle mouse button on the spot in view. Offline, bot squad mates walk to it; in rooms it travels with squad pings.
- Settings: a separate look speed through a sight, Trackpad play, a movement stick that follows the thumb, and a touch check. The parachute can be let go above 45 m, as before, and now says so.
- Free for all (ten players) and Team deathmatch (five against five) on the 27 districts: a 3, 5 or 8 minute clock, a point per elimination, return after four seconds with brief protection, cases that refill, extra time on a level score. Offline against bots and in local rooms, including a late joiner and a leaver.
- Twelve real places on the national and South maps: the two Baalbek temples, the Pigeon Rocks, the Cedars of God, the castles of Byblos, Sidon, Beaufort, Tibnin, Tripoli and Mseilha, the Tyre arch and Our Lady of Lebanon. They are modelled in code from general knowledge, stand up to 284 m from their real coordinates to clear roads and town squares, and are named in English and Arabic. Five lie outside every match square.
- Ten photo textures from Poly Haven (CC0, credited in `NOTICES.txt`) in one 218,140-byte pack, `public/skins.bin`, built by `tools/textures.js`. They dress the monuments and the existing set pieces on Medium and High; Low, or a missing pack, keeps flat colours. Ordinary houses and streets are not textured.
- Snow above about 1,800 m.
- The holographic sight sits 3 cm further forward on a sidearm, clear of the head, and the left hand goes to whichever upright or angled grip is in use.
- No switch for camera sway was added: the camera does not move with steps.

## Offline pages

| Page | Raw | Gzip |
|---|---|---|
| `Lebanon-Training.html` | 4,007,303 | 2,341,405 |
| `Lebanon-South.html` | 3,663,636 | 2,705,217 |
| Web planner | 7,574 | 3,381 |

Limits are 4 MiB raw and 2.75 MiB gzip. `node tests/production-package.js` and `node tests/release.js` pass. A second independent install was not built.

## Checks

- `node --test --test-concurrency=3 tests/*.test.js` on Node 24.24.0: 736 tests, all pass.
- Chromium, software WebGL 2, against the built `dist`, two suites at a time, all pass: `paused-squad`, `big-map`, `bag`, `bag-weapons`, `play`, `turn-browser`, `touch-layout`, `touch-arrange`, `field-layout`, `field-input`, `lobby-http`, `lobby-browser`, `server-list-browser`, `sabotage3d`, `sabotage3d-rooms`, `spectator`, `heritage-browser`, `held-grip-browser`, `figure-browser`, `figure-weapon`, `national-browser`, `south-browser`, `packed-browser`, `district-battle`, `district-online`, `district-radar`, `grade-ride`, `skirmish`, `skirmish-rooms`.
- `skirmish` failed on its first run and passes after a change to the test, not the game. Matches take their seed from the clock, and nobody finds a player who stands still in about one match in ten (15 of 144 simulated), so the test now plays again, up to three matches, until it has seen an elimination. It also records every notice as written, because a hit notice can replace "One minute left!" at once.
- Seeded fixtures: the pinned digests in `tests/places.test.js` and `tests/squad-calls.test.js` are unchanged and now run with the later gear switched off (`extras:false`), because bots that take fittings and throw fire legitimately change a match. A battle royale with the deathmatch hooks stripped out is the same battle (a unit test does this on every run).
- Looked at by screenshot on desktop and phone sizes: the bag and buy panel with the new fittings, a fire patch, the 8× view, scan dots, a called crate, all twelve monuments, the big map on a district, the South and the national map, the touch check, and a deathmatch from the menu to the result.

## Existing tests that changed

- `tests/arsenal.test.js`, `tests/gear-more.test.js`, `tests/practice.test.js`: the throw list, the muzzle list and the rifle model grew.
- `tests/places.test.js`, `tests/squad-calls.test.js`: as above; the call list gained `go` at its end.
- `tests/device-loss.js` (planner variant): it pauses before pressing M, because M is the big map during play.
- `tests/district-online.js`, `tests/online.test.js`: steps added for the marker and the parachute.
- `tests/server-list.test.js`: join data carries `bout:true`, so an older page is refused a deathmatch room it cannot show.
- `tests/paused-squad.js`: two bot squads, not one, may be out before the paused squad falls (the seeded match ends the second fight at tick 585, and the page reaches the step between ticks 580 and 594). The exact place is still checked.
- `tests/online.test.js`: two seeds moved (Tripoli 8 to 3, Tyre 6 to 4), because a monument stands where those walkers came down.
- `tests/release.js`: the texture pack is checked for size, for being embedded in both offline pages and for its credits.
- `tests/trigger-tap.js` and `tests/fleet-browser.js` fail the same way on `main`.

## Not verified

- WebGPU, Safari, physical phones and tablets, a real controller, a real trackpad, a screen that really reports touches off.
- The fire sound by ear; the Arabic wording of the new bot and announcer lines by a native speaker.
- The squad marker in South, national or Sabotage 3D rooms; the new gear bought and thrown by two real browsers in a room (a browser model against the real room match covers it).
- A room match fought at a monument, and bots watched around one.
- An eight-minute deathmatch in a browser. Online load tiers. Nothing was run on a hosted or public server.

## Known limits

- In rooms the marker needs Squad pings on, room bots do not follow it, and a late joiner does not see an older one.
- Bots never buy the scan or the crate. The kit, scan and crate are not sold in Sabotage 3D or deathmatch.
- The touch check moves only positions the game works out itself, not the browser's own buttons.
- The large castles share one builder and look related. Beaufort's rock skirt is drawn only. The snow line is a hard edge.
- In deathmatch on open districts a return point out of every rival's sight often does not exist; the farthest point is used.

## Follow-up: the South map on the hosted site

Opening the South map on the hosted site reloaded without end. The fault dates from 2026-12-28 and was found while checking this release live: Cloudflare Pages serves `game.html` as `/game`, which the page did not take for its own address, so it kept redirecting to `Lebanon-South.html`, a file only the offline package has. Build `3b3193c8aa044411` accepts both addresses.

`tests/clean-address-browser.js` serves `dist` as Pages does and opens a district, the South and the national map, one page load each. It times out on build `1fb6b72c53230338` and passes on the new one. 736 Node tests, the package and release checks and ten Chromium suites pass; `district-online` timed out once while three jobs shared the machine and passed twice alone.
