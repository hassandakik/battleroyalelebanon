# Landscape on phones

Build `e99f2fc2a0195cf6` starts from `main` at `9ff315f`.

The district and rooftop layouts already fitted a phone turned sideways. What was missing was a way to get there: nothing asked the browser for landscape, so a phone with rotation lock on stayed upright.

## What changed

- On a phone (a touch screen under 600 CSS pixels on its short side) the first tap on the game page asks for full screen and holds the screen in landscape. An installed app holds landscape without going full screen. Taps on a list or slider wait for the next one, because going full screen would close the list.
- Where the browser cannot hold the screen (iPhone browsers have neither call), or refuses, the menu says: "Turn your phone sideways to play. If the screen stays upright, switch off rotation lock." A refused hold also leaves full screen again.
- While the phone is upright, the menu and the pause menu show "Play with your phone sideways" with a **Turn screen** button. Leaving full screen is respected: the game asks again only from that button.
- Settings has **Phone screen**: Landscape (the default) or Follow phone, which lets go of the screen at once and shows no note. Tablets and desktops are never asked.
- Fixed: on a small phone held sideways, the tap on **Jump** that leaves the transport also pressed the **Bag** button that takes its place, and the bag opened over the fall. The press now ends there.

## Checks

- `node --test --test-concurrency=3 tests/*.test.js` on Node 24.24.0: 647 tests, all pass. `tests/turn.test.js` holds the eleven new ones.
- `tests/turn-browser.js` in Chromium with an emulated phone: the upright note and its button, one request for full screen and landscape per tap, the menu and settings at 844×390, 740×360 and 568×320 with every control on the screen or reachable by scrolling, a battle at 568×320 through the jump and the landing, the bag staying shut after Jump, the pause menu offering landscape again when turned upright, Follow phone, a refused hold, and a tablet. Before the fix, the bag was open at that step.
- Other Chromium suites on this build, all pass: `touch-layout`, `touch-arrange`, `touch-overlap`, `touch-safe-area`, `touch-layout-keyboard`, `field-layout`, `field-input`, `featured-browser`, `play`, `bag`, `bag-weapons`, `escape-input`, `helicopter-input`, `arena-input`, `district-battle` (desktop and `PHONE=1`), `district-online`, `paused-squad`, `lobby-http`, `lobby-browser`, `packed-browser`, `spectator`.
- `node tests/production-package.js` and `node tests/release.js` pass. Training is 3,623,258 raw / 2,088,245 gzip bytes and South 3,329,640 / 2,459,650.

## Not verified

- Any physical phone. Headless Chromium has no screen to turn, so the browser test replaces `requestFullscreen` and `screen.orientation.lock` with stand-ins and checks that the game calls them correctly; it does not show that a real Android phone turns, or what an iPhone shows.
- Safari, Firefox and Samsung Internet on a phone, an installed app on either system, notched screens in full screen, and foldables.
- Whether a phone's own gesture for leaving full screen gets in the way of play.

## Known limits

- An iPhone cannot be turned by a web page. With rotation lock on, the player has to switch it off; the menu says so.
- The lobby page is left to follow the phone.
