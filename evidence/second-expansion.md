# Second expansion: weapons, vehicles, characters, sound, buildings and Sabotage 3D

Build `1964d4a91f7a99eb` starts from `4d0aca9`, the `main` commit when it was built. Branch `claude/eager-pasteur-fhgr9e`, pull request 13.

This is an implementation candidate checked in a Linux container with software rendering. Nothing here was run on a physical phone, in Safari, on WebGPU, with a real controller or at an online load tier, and nothing was heard by ear.

## What changed

- Nine more weapons in the shared table (assault rifle, battle rifle, compact SMG, auto shotgun, scout rifle, heavy sniper; revolver, machine pistol and quiet pistol as sidearms), two new kinds of rounds, a suppressor and a flash hider, a red dot and a 6× scope, medkits and painkillers. All later loot rolls on its own seeded sequence.
- A scope view: aiming through 4× glass or more fills the screen with the sight picture and the weapon is not drawn behind it. Before this, the sniper's own model covered the target.
- Scoreboard columns for eliminations, assists, damage, knockdowns and the squad's cash, sent once a second by the room. 150 players offline on the large maps. Bots pick up cash and buy at stations.
- Vehicles have fuel and fill at petrol stations; a two-seat quad bike; four car bodies with their own collision heights; a flyable light plane on the South and national maps. A plane's take-off run is checked against every solid with the game's own overlap rule.
- Realistic characters from the Microsoft Rocketbox library (MIT; `NOTICES.txt`): six soldiers and four recorded gaits in `public/cast.bin` (1,154,940 bytes), drawn for the nearest players on Medium and High, with the built-in soldier as the fallback and on Low. `tools/cast.js` reproduces the pack byte for byte.
- Settings: field of view, blood, a radar that turns, invert look, raw mouse input, touch opacity and free edge space (joined with the display's safe areas), a slow-motion finish. Music and an announcer made in code, English and Lebanese Arabic. Bot lines in Arabic with optional rough talk. Quick calls that bot squad mates act on.
- Corner shops, workshops and two-room houses to enter, bots going in by the doorway, a three-stop goods lift, and landmarks of our own design, two kinds with a case at the top.
- Sabotage 3D: five against five over rounds with buy time on the 27 districts, offline and in local rooms.
- Two faults found on the way and fixed: a pilot knocked down in a squad lost the helicopter seat in rooms; a rival beyond 220 m could not be seen through a scope that reaches further.

## Offline pages

The owner approved raising the page limits for the realistic characters on 2027-01-01. The limits are now 4 MiB raw and 2.75 MiB gzip.

| Page | Raw | Gzip |
|---|---|---|
| `Lebanon-Training.html` | 3,617,161 | 2,085,841 |
| `Lebanon-South.html` | 3,326,739 | 2,457,415 |
| Web planner | 7,461 | 3,320 |

`node tests/production-package.js` and `node tests/release.js` pass. A second independent install was not built.

## Checks

- `node --test --test-concurrency=3 tests/*.test.js` on Node 24.24.0: 611 tests, all pass.
- Chromium, software WebGL 2, against the built `dist`, one suite at a time, all pass: `touch-layout`, `touch-arrange`, `field-layout`, `touch-layout-keyboard`, `touch-overlap`, `touch-safe-area`, `paused-squad`, `sabotage3d`, `sabotage3d-rooms`, `sabotage-browser`, `sabotage-http`, `bag`, `bag-weapons`, `play`, `field-input`, `district-battle`, `district-online`, `escape-input`, `spectator`, `field-focus`, `district-radar`, `district-guidance`, `vehicle-models`, `grade-ride`, `south-browser`, `national-browser`, `packed-browser`, `lobby-http`, `figure-browser`, `training-cues`, `helicopter-input`, `radar`, `arena-input`, `soak`.
- Seeded fixtures were re-recorded where the maps or bot rules legitimately changed. Each was first compared with the rules it guards against and gave the same numbers: loot, landings and stations against the released rules on the new maps; no-call matches with and without the quick-call rules; no-building matches with and without the way indoors; a battle royale with and without the Sabotage 3D hooks (a unit test does this on every run).
- Looked at in the running game: each new weapon in first person, the scope views, the buy panel and scoreboard on keyboard and on an 844×390 touch screen, a squad with realistic characters, a petrol station, a quad bike, the landmarks, the new buildings inside and out, and a Sabotage 3D round on desktop and phone sizes.

## Existing tests that changed

- `tests/healing.test.js`, `tests/practice.test.js`: the healing list and the rifle model grew.
- `tests/boat.test.js`, `tests/helicopter.test.js`, `tests/online.test.js`, `tests/vehicle-models.js`: the vehicle row gained a mark, fuel and a body; quads and planes follow the helicopters.
- `tests/fuel.test.js`, `tests/quad.test.js`, the online plane, quad and silent-pilot cases: a seed in which bots still take to the road, a stand that suits the scripted flight, and bots held still where the case is about the machine alone.
- `tests/lift.test.js`, `tests/arsenal.test.js`, `tests/royale.test.js`: the third stop, the raised workshop floor and bots looting by the doorway.
- `tests/comfort.test.js`: the free edge space uses `main`'s inset form; a control too wide for what is left is centred.
- `tests/paused-squad.js`: the squad's place is read from the room instead of assumed to be last.
- `tests/fleet-browser.js` fails the same way on `main`: it needs reference screenshots from an old build.

## Not verified

- WebGPU, Safari, physical phones and tablets, a real controller, a real mouse for raw input.
- Frame rate on a real GPU with realistic characters, 150 players or the new buildings.
- Music and device speech by ear; the Arabic wording by a native speaker.
- Online load tiers. Rooms keep 40 on the large maps. Nothing was run on a hosted or public server.
- A two-browser session for the quad, the car bodies or the plane; their agreement is covered by unit cases that run a browser model against the real room match.

## Known limits

- Holding Down lands the plane by itself only over open ground; it is damaged by trees, walls and slopes like any landing.
- Boats cannot refuel. Bots drive without burning fuel and leave quads and planes alone.
- Other players are drawn as realistic characters only while the frame rate holds; hands rest near the weapons rather than around them.
- In Sabotage 3D bots win more rounds attacking (about 64% in bot-only play); sides swap after three rounds.
- The radar turns only in district battles. Announcer and music are for district battles.

## Room server additions: server list, ranked play and Google sign-in

Build `d6652117335ba626` adds these on top of the build above. They exist on the local room server only; the hosted static site shows none of them and no public server has been opened. The plan, the threat notes and what only the owner can do are in [public-multiplayer-plan.md](public-multiplayer-plan.md).

- Server list: open queues and rooms whose host listed them, at most 30 rows, no ids or names.
- Ranked play: a rating per signed-in profile in the ledger (new tables only), changed by the server from its own match result when three squads each hold a signed-in profile; tiers, a 28-day season and a leaderboard.
- Google sign-in: ID tokens checked with `node:crypto` against a server nonce; only a keyed hash of the subject is stored. Inert unless the operator sets `GOOGLE_CLIENT_ID`; with it unset no request leaves the machine, and the lobby loads Google's script only when a configured server's button is pressed.

Checks on this build: 633 Node tests pass; `tests/production-package.js` and `tests/release.js` pass (Training 3,619,601 raw / 2,086,748 gzip, South 3,327,849 / 2,458,376; lobby first screen 12,083 of 12,288 gzip bytes); Chromium suites `lobby-http`, `lobby-browser`, `lobby-social-browser`, `server-list-browser`, `ranked-browser`, `google-browser`, `district-online`, `sabotage3d-rooms`, `paused-squad`, `play`, `district-battle`, `packed-browser`, `touch-layout`, `field-layout`, `bag` and `spectator` pass. The other suites listed above were last run on build `1964d4a91f7a99eb`.

Not verified: anything with real Google (tests use locally made keys and a stand-in script), any public host or real network, a ranked match played to its end in a browser, more than four signed-in people, and behaviour under attack. The review in the plan is the implementer's own, not the independent review that phase 28 requires.
