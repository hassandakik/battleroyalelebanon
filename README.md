# Battle Royale Lebanon

An original browser game in development. Play solo rooftop training or choose from 27 Lebanese districts, 12 of them in the south. Downtown and Hamra share a continuous practice route. Rooftop battles work offline against bots. South Lebanon is also one connected map at real size, from Sidon to Naqoura and Hasbaya. District and big-map battles support squads, bots that drive and online rooms. The room server runs on one computer by default.

## Run locally

Use Node 22.12+ or Node 24. Run `npm ci` then `npm run dev` and open the printed localhost URL. Use HTTPS for WebGPU on remote devices. The renderer falls back to WebGL 2. A WebGPU device loss reloads the course with #webgl. No credentials, server account, external CDN or paid API required.

- WASD moves, Shift sprints, Space jumps. Move the mouse to look, or drag when pointer lock is unavailable. Escape pauses.
- Touch uses a left pad and right drag. In training and district play, hold Fire and slide the same thumb to aim while shooting. If another finger is already aiming, it keeps control. Full deflection sprints. Tap Jump or the pause icon. Change input mode, sensitivity, resolution preset or FPS display in Settings.
- `npm test` runs deterministic physics and quality tests. `npm run build` emits the site in dist. `npm run preview:offline` also builds both standalone HTML files with bundled runtime notices.
- With the site running, set CHROME to a Chromium executable and URL to the local page. Run `npm run smoke` for WebGL 2 with touch emulation and `GPU=1 npm run smoke` for WebGPU. Headless Linux may need VK_ICD_FILENAMES pointing to the SwiftShader Vulkan JSON. These switches are for local test processes only.

Run `node tests/production-package.js` after building to apply the original size limits to both offline pages. Both must pass 3.5 MiB raw and 1.2 MiB gzip, including the offline loader. The production build removes unused Rapier WebAssembly exports and unreachable code using the pinned Binaryen development tool. Development and the room server use full Rapier. `tools/physics-build.js` pins both SHA-256 values. `node tests/release.js` reconstructs the subset and checks the exact payload in both pages. South also applies a lossless byte dictionary to the minified UTF-8 module before LZMA compression. The local loader verifies the bounded streams and restores the exact original module before importing it; `tests/release.js` compares the restored bytes. On Node 24, run `node tests/physics-size.js --suite` to compare movement and contacts across Training and 27 terrains, then run the tests and soak with the browser subset. Recheck the export list when adding physics calls. With CHROME set, `node tests/packed-browser.js` checks offline startup with and without native decompression. If the South map is damaged, choose **Rooftop training** to return to the companion training page.

## District battle

Open **Lebanon districts**, load any of the 27 and choose **District battle**. You and 19 bots parachute into the district. The last squad standing wins. Matches take up to five minutes and work offline. Pick the squad size and bot skill before starting.

- The radar keeps north at the top. The amber sector shows the horizontal field of view and narrows when you aim with the 2× optic. The performance display shows FPS in the lower left in districts. Hover over the readout for the renderer, quality preset and resolution scale.
- Steer the drop with the movement keys or stick. Space or Jump opens the parachute early. The camera points down to help you choose a landing spot, then levels out. Rain and fog retain near-landing visibility after the camera levels; the weather returns to its ground density as you reach the actual landing surface. Look up or down to take control.
- F or Loot collects supply cases. Eliminated players leave one behind. Six vehicles wait on the roads. T rides. Hitting an opponent at speed eliminates them.
- Parked and moving vehicles follow the slope under their wheels. The bike rider leans with the bike. The chase camera follows the road uphill and downhill. Stop before getting out. If both doors are blocked, move to a clearer spot. At a map boundary the game looks for an exit on the playable side.
- Squads hold up to four. Each teammate has a health bar and numeric health beside their name. Orange marks 35 HP or less. An eliminated teammate reads “out”. Bot squad mates land with you, follow you and take free seats when you stop a vehicle beside them. Mint markers show them through walls and on the map. After elimination the camera and radar follow a living squad mate. The highlighted name shows who you are watching. The camera pulls back to frame the parachute and moves closer at touchdown. In a vehicle the view follows its heading. It drops with a crouched teammate and switches to a close view near walls. After a dismount, you keep the last vehicle heading. In offline squads, press **Y** or tap **Next teammate** to cycle between survivors. Online, the server chooses the survivor whose surroundings are visible. If the connection drops, the live status reads **Reconnecting…** until the room replies. Pausing leaves the match running. If you are eliminated, use **Watch** to follow your remaining teammate. When the squad is out, the room shows your placement even if you are still paused.
- Bots drive to distant destinations and search the furnished building, including the apartment and roof.
- Stay inside the blue ring. Red shading marks danger. A blue arrow points back to safety. Once inside, follow the white arrow toward the next ring, shown with a dashed line. Chevrons at the edge show distant teammates and pings. Ring damage ignores armor and grows with each stage. The last ring closes completely.
- Finished matches add to the level and record in this browser: matches, wins, best eliminations and best place. Leaving a match early saves nothing. Resetting the practice record also resets this one.
- All combat, inventory and vehicle controls match district exploration. Turn up **Training and district sound** to hear where shots come from.

## Connected South Lebanon

Choose **South Lebanon · one connected map** on the home screen, or a connected start town in the district list. The offline build keeps this map in its own file, `dist/Lebanon-South.html`. Keep it beside `Lebanon-Training.html` so the menus can switch between them.

- The map covers South Lebanon at real size with 59,387 road pieces, relief, houses and trees. The twelve southern districts sit at their true positions. Two vehicles wait in every town and three at the start. Travel stops at the national border.
- The map shows 1 km around you. The line beside it names the nearest town with its distance and direction.
- **Big battle** drops 40 players into the 2 km around the start town, with 24 vehicles and about 240 supply cases. Matches take up to nine minutes. The white dot on the edge of the map points to the next circle.
- Buildings outside the district centers are fictional and cannot be entered. Loading a town on arrival can cause a short pause. Low and Medium streamline nearly planar distant terrain; nearby ground, district openings, the shoreline and High retain the full mesh. The collision surface is unchanged.

## Online district matches

Run the [room server](#local-room-server). On any district or connected map page choose **Play online**, then create a room and share its code, or use Find match. Everyone needs the code only. An invite to another town loads that town.

- Rooms hold up to 16 people. Bots fill the match to 20, or 40 on the connected map. If someone leaves, a bot takes their place.
- Escape opens the room while the match continues. Return to battle goes back. Turn on Squad pings, then press P or tap Ping to mark your position for your squad.
- The server runs each match in its own thread. It replays the commands from every browser in the same physics and decides positions, terrain contact, hits, loot, vehicles and the ring. Browsers predict their own movement and correct differences. Shots are checked against positions from up to half a second earlier to allow for delay. Opponents farther than 240 m are not sent to browsers.
- Results between signed-in profiles on opposing squads count towards the server standings, as in the arena.

To host for other computers, put the server behind an https proxy that you control and set `BRL_ORIGIN=https://your.address`. `BRL_BIND` sets the listening address, `PORT` the port, `BRL_DATA` the database folder and `BRL_MATCHES` the number of simultaneous district matches, six by default. Without BRL_ORIGIN the server only accepts this computer. Nothing here publishes the game. Complete the security review in phase 28 before opening it to the public.

### Code and checks

src/field.js builds the walkable grid, src/royale.js owns the 20 Hz rules and bots, src/indoors.js the building routes and src/theatre.js connects them to physics, drawing and the HUD. src/squad-status.js keeps each teammate and their health together as the panel wraps. src/drill.js holds movement shared by browser and server, src/soldier.js a person on the server, src/link.js prediction and src/duty.js the snapshots. src/region.js builds the connected map from public/south.bin. src/road-index.js stores tile references as point offsets, with full coordinates expanded locally for rendering or on demand for the licensed export. src/road-pack.js groups road fields before gzip for the standalone South page. The source binary and the exported data stay unchanged.

Run `node --expose-gc tests/region-memory.js` for the ordered map digest and the Node memory check. Run `node tests/region-cost.js` for collision geometry. With CHROME set, run `node tests/south-browser.js /path/to/previous/Lebanon-South.html` after packaging to compare downloads and Chromium memory samples. These diagnostics exclude GPU memory and physical device performance. Run `node --test tests/terrain-lod.test.js tests/terrain-seams.test.js` for terrain LOD topology, error bounds and exact physics indices. With CHROME set, run `node tests/terrain-lod-browser.js` on both renderer paths (repeat with SOUTH=1) to compare identical camera views, triangle submissions and restored terrain detail.

Run `node --test tests/royale.test.js tests/online.test.js tests/region.test.js` for the rules, networking and map. After `npm run preview:offline`, `node tests/district-battle.js` plays the packaged game and `node tests/district-online.js` joins two browsers in one match. AREA takes a comma-separated list, with 0–26 for districts and 100–111 for start towns on the connected map. AREAS=100,9 sets the host's and guest's pages. SQUAD sets the squad size, PHONE=1 uses a touch layout and FULL=1 waits for a result.

## Rooftop battle

Open **Rooftop battle** from the training menu. Select Royale, team deathmatch or free for all, set bot difficulty and pick a squad size. Offline play uses the largest number of complete Royale squads that fit ten slots. Change the mode and play again from the results screen.

- Move with WASD or the left pad. Use Space or Chute for early deployment. The parachute opens automatically near the roof. White marks you, mint marks allies and orange marks opponents.
- Hold J or Fire for automatic aim at a visible enemy. Click or tap the roof to fire toward that spot. Hold and drag to track a moving opponent. Press R or tap Reload. The magazine bar turns orange at six rounds and shows progress while reloading. Empty magazines reload automatically. These short matches use a separate loadout with unlimited reserve magazines.
- On the minimap the white arrow shows your heading. Teal diamonds mark teammates, orange dots mark opponents and a yellow pulse marks a squad ping. Red shading shows danger. A dashed line points back into the safe zone.
- Stay inside the blue circle. The last squad wins Royale. Eliminated players spectate until the result. Deathmatch and free for all use respawns and finish at 12 points or two minutes. Ties are possible.
- Escape pauses offline play. In a local room, Pause opens the roster while the server continues. Training gear, the district selector and vehicles are separate from the rooftop arena.

### Practice and sound

- Finish a bot match for 20 XP, 10 per kill and 40 for a win. Every 200 XP earns a level. Practice history shows the last five results. Change mode to see its totals and expand history to reset all modes, including district battles. The record stays in this browser. If IndexedDB fails the session continues without persistent saves.
- Match effects start muted. Adjust the slider before play or in the pause menu. Choose Lebanese cues for original Arabic captions. Voice uses an installed, local ar-LB voice only, with captions if unavailable. The separate Callout volume slider can mute spoken cues while keeping captions. Neither option requests microphone access. Voice chat has its own permission.
- The overhead camera uses a lighter articulated model and automatic resolution adjustment when quality is Auto. The aim guide and shot traces use the same cover intersections.

## Local room server

Build with `npm run preview:offline`, then run `npm run rooms` using Node 24. Open http://127.0.0.1:8080/ in separate browser tabs. The server binds to loopback only. The standalone file supports offline bots. Use the room server for multiplayer, both on the rooftop and in districts.

To play as a guest, leave the account menu closed. To keep server statistics, expand **Guest · unranked** and select **Use device profile** on the loopback server. Use the same browser profile and origin next time. A local non-exportable Web Crypto key authenticates your generated Cedar number. Other people using your browser profile can use it too. Clearing site data loses access. **Switch to guest** ends the authenticated session in the lobby. Profiles are scoped to this server. There is no email, cloud sync or recovery service.

A room counts towards the local top ten if profiles on opposing sides started it. Signed-in players who stay to the result earn XP at the practice rates. Practice cannot submit points. Standings sort by XP, then wins and profile number. The host stores public keys, scores, match credit IDs, account blocks and report references in ~/.brl/rooftop.sqlite outside the game folder. Guest identities are temporary. A local leaderboard is unsuitable for public tournaments.

1. In Rooftop battle, create a room and share its code with another local player. The host sets the rules. Start manually to fill missing teams with bots.
2. For matchmaking use Find match. For a group, invite up to one squad into a private room and choose Queue together. Matching uses mode, squad size and capacity. Public rooms count down after two squads are present. The browser offers ten slots. The larger capacities in the test harness are for measurement.
3. Use the roster to request or accept a friendship, mute, block or report another participant. The room host can review reports and remove players. Reports and relationships live only in server memory. A fresh session has a new identity. Moderation is suitable for local testing only.
4. Text, location pings and microphone access each require opt-in. Pings are for teammates. Voice connects participating room peers directly without external relays. Tap Mic on · Stop to disconnect. Leaving the room or hiding the page stops capture. Reconnect uses the same running page for up to 30 seconds of interruption. Reloading creates a new guest.

The server implementation is in server/hub.js and server/local.js. src/round.js owns the shared rules, src/arena.js the visuals and src/battle.js the controls. Use the [match evidence](evidence/matches.md) for test commands, measured capacity and outstanding limits.

### Moderating the local server

Choose a reason in the roster before pressing Report. The room host still receives in-room notices and can remove a player. A removed profile cannot rejoin that room after signing back in. Reports between two identified profiles also enter a private queue on the machine running the server. Guest reports stay in memory. No automatic sanctions follow a report.

From the repository on that machine, use Node 24 and the same OS account as the server. Run `node tools/moderate.js list` for the case ID, category, participant numbers, creation time, status and suspension deadline. After checking the incident independently, use `node tools/moderate.js dismiss CASE_ID` or `node tools/moderate.js suspend CASE_ID`. Suspension lasts 24 hours. To reverse that decision use `node tools/moderate.js restore CASE_ID`. A separate active case can still suspend the same profile. Decisions are local CLI operations. No browser receives administrative rights.

Existing cases migrate on first open. Make a private backup before upgrading. The server checks active accounts every 20 ticks. It prunes case records after 30 days at startup, during review and hourly while running, keeping unexpired suspensions. The database contains no voice or chat transcript. Backup copies require separate retention management. Profiles are browser-specific. A guest or a new identity can evade account-level restrictions, so keep this service on loopback.

### Reproducing multiplayer timing

On Linux with taskset installed, an optional `BRL_SERVER_CPU=0 npm run rooms` pins the room process to logical CPU 0. Use an allowed CPU on your machine. This setting cannot reserve physical capacity from other workloads. Leave it unset on other platforms.

For a local server timing trace after building, use Node 24 and `BRL_PROFILE=1 BRL_FAULTS=1 node tests/load.js --clients=100`. The three longest intervals include simulation time, start delay, request count, main thread CPU, event loop idle time and observed garbage collection. These values can overlap. The full sample still determines p95 and drift.

After building, with CHROME pointing at Chromium, use `BRL_SERVER_CPU=0 BRL_CLIENT_CPUS=1-2 BRL_RENDER_CPUS=3-6 bash tests/mixed.sh` on a Linux host with those CPUs available. The script runs two multiplayer browser suites, five client counts and a two-minute endurance run. Keep their outputs with the tested hardware and build. Missing a complete tick of aggregate clock time or reaching 60 ms p95 fails the load test. Use `node tests/load.js --clients=50` to investigate one size. A passing single run cannot override a failed sweep.

## Offline gameplay

Settings includes a separate **Training and district sound** slider, initially muted. It controls rain, wet and dry steps, landings, vehicle engine speed, combat and reload sounds. Pause and exit silence the mix. It never needs microphone access.

- Switch camera with V. C toggles crouch. Face a low barrier at arm’s length and press Q to vault. On touch, View is in the bag.
- F collects supplies. B opens the bag and releases the mouse. Use 1–5 or select an item to drop it. Tab cycles through available actions. B, Escape or Done returns to gameplay. The world keeps running while the bag is open. G equips armor and H uses first aid. Z toggles the optic after pickup. The grip works automatically.
- Fire with J, locked left mouse or Fire. Right-click toggles aim even while firing. Releasing left stops firing even with right held. R reloads. The last round starts an automatic reload if reserve ammunition remains, even when Fire is released immediately. The HUD keeps showing magazine and reserve counts while reloading or healing. The ring around the sight tracks reloading and healing. COVER flashes when nearby geometry stops a shot below the camera line. The optic uses a fine dot and scales mouse and touch movement with the field of view. After a hit the drone ring contracts during the last half second before return fire. An amber chevron points toward a charging drone with a clear shot. Turn toward the chevron or get behind cover. A red arc with a white notch marks a hit for 0.7 seconds. Training sound pans the warning and the impact toward the attacker. Red tracers stop at cover. Restart after elimination.
- In a district, walk backward from the start toward the parked vehicles. T enters or exits. N changes seats while stopped. Drive with WASD or the touch stick, brake with Space or Brake and recover with X when stopped. Only the driver controls the vehicle. In online matches squad mates can ride along.
- From Downtown drive forward out of the parking area, turn onto the orange dashed lane heading west and follow it into Hamra. The lane is fictional. Choose the other 25 districts from the menu.
- Run `npm run play` after `npm run preview:offline` for browser controls and `npm run stream` for three return trips on a local inspection server. Repeat with `GPU=1`. See [gameplay evidence](evidence/gameplay.md).

## Development

Keep scene construction in src/world.js, fixed-step movement and lens sweeps in physics.js, camera recovery in camera.js, input in input.js, graphics policy in quality.js and app lifecycle in main.js. One world unit is one metre. Add tests with changes. Document evidence, limitations and next work in ROADMAP.md. Only ship original or properly licensed content and preserve notices. Keep all services free and avoid metered overages. Defer hosted CI until final validation. Never force push or overwrite parallel changes.

The South packer in tools/south-pack.js separates the module, district data and physics before LZMA compression. tools/south-stream.js bounds each stream and verifies checksums. tools/south-boot.js loads the checked module through a temporary blob URL, releases it and offers Training on failure. The standalone page needs local blob module support and uses no remote script. Run node tests/map-recovery.js and node tests/packed-browser.js to exercise startup.

The offline South page uses src/map-codec.js to compress height differences and road junctions at build time. BRL5 also predicts each road axis from the previous step. Older BRL3 and BRL4 streams remain readable. It reports progress during decoding and checks the reconstructed bytes before loading the map. The original public/south.bin remains available for the local server.

The district and corridor JSON enter through src/district-data.js. Vite packs them with src/district-pack.js for offline use. Run `npm run travel` after building to compare the downloadable map with its source, and `node tests/district-radar.js` for ring and marker placement. With local Chromium, run `npm run matrix -- --contact` for the rooftop and `AREA=0 npm run matrix -- --contact` for the shop. Repeat with `GPU=1` for WebGPU.

## Training visuals (phases 6–10)

After collecting supplies, press **Z** or tap **2×** to center the open sight. When a damaged drone’s ring shrinks, get behind cover before it returns fire. At night the amber lane lights and corner strips mark the edges of the training course.

Start with **High**, **Sunset**, **Clear** and **Third person**. Walk toward the striped beacon and look down from the front parapet to see the harbour. In Settings, try Noon with Rain, or Night with Fog. Cycle advances one game day in four simulation minutes. Changing weather steps through clear, rain, fog and clearing at 30-second intervals with eased transitions. Pause stops the clock. The still menu uses a preview of the chosen lighting.

High and Medium use a 1024² directional shadow map, an analytic sky, moving wave geometry and angle-dependent sky reflections. Low initializes the shadow map once so you can switch presets during play. It skips subsequent shadow passes and uses a simplified sea. The ambient occlusion toggle controls baked shading around district buildings and training obstacles. It also switches on soft shadows under the player’s boots on the training deck, district streets and streamed terrain, even on Low. Rain darkens patches of road and changes their sheen. Run `AREA=14 npm run matrix -- --incline` to check boot contact and rain on a Bsharri slope. Repeat with `GPU=1` for WebGPU. It does not require a full-screen post-processing pass. The scene, garments and animation are original procedural content. No external assets are requested. The tower and harbour are fictional scenery until the geographic phases.

District storefronts, selected windows and lamp pools fade in as the sun sets. Low keeps full prop detail within 100 m of a chunk center. Medium and High use 140 m. Palm crowns remain visible on the distant meshes. To check lighting and graphics switches, run `node tests/render-matrix.js --streets` and `node tests/quality-switch.js` after building the offline game. Repeat with `GPU=1`.

The 1024² concrete tile packs albedo and roughness into RG8. The shader samples the same tile across multiple slabs for weathering and rain pools, with a cool sheen at grazing angles. A height map supplies fine surface relief. BC4-capable WebGPU devices use compressed mipmaps for height. Other devices use R8. The 512² roof exposure map and 128² lane-light mask use independent deck UVs. The mask adds 21,845 bytes with mip levels. Approximate tile + exposure texture payload with mips is 3.69 MiB with BC4 or 4.35 MiB with R8, excluding driver alignment, geometry, framebuffers and shadows.

The character has one articulated skeleton, three outfit palettes (Cedar, Coast and Dune), a helmet, pack, belt, boots, gloves and pads. Movement and airborne state drive the pose. The follow camera shortens near walls and switches to a close first-person view when obstructed. Crouch and vault are available during training.

Run `npm run visual` and `GPU=1 npm run visual` with the same CHROME and URL variables as the smoke tests. Each captures four scenes to the temporary directory and reports eight frame intervals per scene after warm-up. For a fair comparison use a single renderer at a time on the same machine. Software rendering checks correctness only. Physical device qualification remains open.

## Production work

Start with [PRODUCTION.md](PRODUCTION.md) and [ROADMAP.md](ROADMAP.md). The training build is under development. Pause during play to save a local frame-time report. It includes the build fingerprint and statistics for the current uninterrupted segment. Nothing is transmitted.

The Vite config identifies builds. The performance module handles sampling and hardware budgets. Preferences and recovery isolate browser-specific behavior. Gait supplies the leg solve. Sky, coast, climate and lighting handle scene effects. Tests include offline packaging, repeatable physics replay, forced context loss and renderer smoke tests.

### Windows laptop run

Extract the repository ZIP first. With Node 24, npm and Edge installed, double-click `Test-Laptop.cmd`. A fresh checkout installs locked packages, builds the game and checks the bundle. Keep Edge in front, plugged in, with sleep off during testing. Budget 54 minutes for Auto on WebGPU and WebGL 2 combined. For the three manual presets on each backend run `.\Test-Laptop.cmd matrix` from PowerShell instead (about 160 minutes). For one pair after building, use `node tools/desktop.js High webgl`. CHROME can point to a local Chrome executable.

A separate browser profile opens for each pair. Keep the window size unchanged. Each folder under test-results contains local system details, warmup screenshots, timed exports, JS heap samples and a budget review when successful. No automatic upload. Inspect the files before sharing. Interrupted runs, unsupported acceleration, renderer changes and budget failures return errors. Software detection is a prescreen only. Verify the physical device and review the pictures, thermal behavior, total memory and GPU usage separately.

### Reproduce the device checks

From the main menu choose **Device test**. Run Clear, rain and fog to replay the same movement and camera path at noon. Each pass has 10 seconds of warm-up and 120 seconds of measurements. Endurance uses a changing day and weather for 20 minutes after warm-up. Choose **Save performance report** after the run. Pause or leave the tab to end early. The report flags incomplete runs. Resource counts are sampled every five seconds. They do not measure physical memory or thermal throttling. Keep the device and orientation fixed and record the hardware model alongside each JSON.

The display module handles viewport and page lifecycle events. The device-test module supplies the timed sequence. Tailoring builds the operator's skinned clothing. The local tests use Chromium with SwiftShader and require no external services.

- Run `node tests/render-matrix.js --descent` per backend to check moving water west of Sidon at 152, 68 and 12 m. Review coast and beach images in the same folders as the inland test. The beach is an artistic transition beyond the playable boundary. Its shape does not change the navigation or exported elevations. Use `TOWN=1 node tests/render-matrix.js --headland` for Tyre and repeat with TOWN=8 for Naqoura on both backends. Compare the 1.6 m and 42 m captures in /tmp/BRL-gl and /tmp/BRL-gpu. The test also compares two open sea camera poses separated by 24 terrain tiles at fixed time. Run `node tests/sea-allocation.js` to measure the water geometry buffers and check reuse across preset changes.
- Run `node tests/render-matrix.js --south` with GPU=0 and GPU=1 for inland terrain views, sea occlusion and a return trip. Review border0.png through border2.png under /tmp/BRL-gl and /tmp/BRL-gpu. The test uses the source modules on loopback.
- Run `node tests/startup.js` to measure South in three fresh Chromium processes. Pass an earlier trusted Lebanon-South.html as the argument for four alternating pairs per renderer. Set CHROME and run separately with GPU=0 and GPU=1. The marks report milliseconds from navigation until the map prompt, last progress observation and canvas detection. The stages include physics readiness, decompression, road reconstruction, indexing, town construction, renderer setup, scene setup and the first render submission. Subtract consecutive timestamps for elapsed intervals. Submission does not measure GPU completion. Use the Start button time for comparison. Browser sampling misses short allocation peaks. SAMPLE_MS=10 requests a shorter delay between measurements than the default 40 ms. Check longestGapMs before comparing samples. The afterGC fields describe V8 heap and backing storage following a forced collection after timing ends.
- Run `node tests/wheel-contact.js` to compare upright and terrain-aligned vehicles on the district meshes. `node tests/border-ride.js` checks dismounts near Naqoura. With CHROME set, run `node tests/grade-ride.js` on each renderer to check the rider and camera on a Downtown hill.
- Run `DROP_RESUME=1 npm run online` to interrupt the guest's first status request after a district change. The browser should recover without a second join. The original three-second timeout applies to each attempt.
- Run `node tests/vehicle-models.js` to check the rear lamps and model budgets. With CHROME set, run `node tests/spectator.js` and `node tests/paused-squad.js` with GPU=0 and GPU=1. The first uses fixed poses on loopback. The second serves the packaged Training page and exercises a local district match with delayed replies and a spectator disconnect. Run `node tests/camera-traffic.js` to measure collision updates with the player stationary.
- After building, run `node tests/field-layout.js` for the combined district HUD across 36 viewports, two modes, simulated safe areas and the optional FPS display. Run `node tests/field-input.js` with GPU=0 and GPU=1 to track touch heading, ammunition, cancellation and rotation in Sidon. Run `node tests/district-guidance.js` on both backends to verify the lens angle, FPS and stationary map. Run `node tests/vehicle-guidance.js` on loopback to compare steering with the camera after the chase view turns. These tests use browser emulation.
- Build the offline version before running `npm run lifecycle`. Repeat with GPU=1. This checks browser event handling and simultaneous touch input.
- Run `npm run matrix` with GPU=0 and GPU=1 for a loopback lighting, texture, character and weather sweep. Use `npm run matrix -- --shore` for perimeter and weather views and `npm run matrix -- --motion` for an operator pose sequence. Inspect the captures in /tmp/BRL-gl or /tmp/BRL-gpu.

Use `npm run matrix -- --operator` for close-ups of all three outfits and a moving inspection route. See [operator verification](evidence/operator.md) for thresholds, limitations and the separate physics-driven tests.

## Exploring Lebanon

Open **Lebanon districts**, choose a location, press **Load district** and enter with the orange button. The selection reloads the bundled page to release the previous world. The circle on the HUD is north-up. White marks locate the two Downtown landmarks. The arrow shows the player. The buildings are fictional. Coordinates and roads are for play only.

Walk toward the brown shop door, press **E** or tap **Open**. Turn right inside. The first stairs climb north to the apartment landing. The second flight goes south toward the roof. Press Escape or Pause, then Return to menu to travel elsewhere. Rooftop training retains the device benchmark. The database download in the district selector works without a connection.

Read [geographic sources and scope](GEOGRAPHY.md) and [district verification](evidence/districts.md). Run `npm run travel` and `GPU=1 npm run travel` after building the standalone file. Set AREA=0 or AREA=14 with `npm run matrix` to inspect Downtown and Bsharri respectively.


## Local verification and recovery

Use Node 24 for the built-in SQLite support. Run node tests/host.js with port 8080 available for the isolated process-restart test. Run node tests/practice-browser.js for storage and audio channel tests. [The latest checks](evidence/room-audio.md) include browser, simulation and HTTP results.

Run `node tools/device-review.js BUILD mobile WEATHER.json ENDURANCE.json` for a lower-end device or use `capable` for the higher frame-rate target. Use the 16-character build recorded in the game. The checker compares each sampled buffer size with the viewport, pixel ratio, quality tier and scale. It also checks the timing distribution and reports minimum scale and changes in sampled buffer size for each stage. This only screens paired exports. Physical measurements and visual review are separate.

For the room database run `node tools/recovery.js backup ~/.brl/rooftop.sqlite /private/path/backup.sqlite`. Use a new private destination outside the game folder and retain the printed SHA-256 separately. To inspect a restore use `node tools/recovery.js restore /private/path/backup.sqlite /private/path/restored.sqlite SHA256`. It refuses to overwrite existing databases. Keep backups private. This cannot restore a lost browser key.

To stage two archived pages locally, run `node tools/recovery.js pair SOURCE_DIR PRIVATE_VERSIONS_DIR TRAINING_SHA256 SOUTH_SHA256` with the two trusted hashes from that build and an existing private directory. It checks the original limits, page roles and matching build IDs before adding a new version folder. It leaves older versions in place. Keep trusted hashes separately from the pages.

With the new standalone file built, run `node tests/rollback.js /path/to/previous/Lebanon-Training.html`. It exercises a package swap, corruption checks and profile restore in a temporary directory, without changing the serving directory. No command deploys or publishes the game.

To exercise both standalone pages, keep the new build in dist and supply a different qualifying build in OLD_DIST. Set CHROME to the Chromium executable. Run `node tests/pair-rollback.js OLD_DIST OLD_TRAINING_SHA OLD_SOUTH_SHA NEW_TRAINING_SHA NEW_SOUTH_SHA` with trusted SHA-256 values for each file from the build records. The drill stages both pairs in temporary storage, rejects mismatched hashes and plays Training and South offline on the old, new and restored old versions.
## National connected map

From the repository root, build with Node 24, `npm ci` and `npm run preview:offline`. Run `npm run rooms` and open http://127.0.0.1:8080/ in a browser. Choose Explore, then select an entry in **All Lebanon · connected map**. For example, http://127.0.0.1:8080/?area=208 opens Tripoli. Use T to enter a nearby vehicle. Choose free exploration for cross-country travel. A battle instead uses a 2 km square around the selected town, with 40 combatants including bots. There are 27 national starts (200–226). The twelve South starts (100–111) and local districts (0–26) keep their existing IDs.

The standalone Training and South files still work without a server. The national map is a separate download on selection over HTTP. The game loads the compressed national terrain and road index once per visit, then streams scenery and physics tiles as the player travels. This is a simplified landscape with procedural structures, not a street-level reconstruction. See [geographic inputs](GEOGRAPHY.md). Use the same build on clients and server.

Run `node --test tests/national.test.js tests/online.test.js` for coordinate, travel, match and authoritative prediction checks. With CHROME set, run `node tests/national-browser.js` and `AREAS=208,212 node tests/district-online.js` (PowerShell users can set `$env:AREAS='208,212'` first). OUT selects a screenshot folder. Run `node --expose-gc tests/national-route.js` for the connected streaming probe, resident door/solid high-water marks and collider accounting. Free exploration retires remote districts beyond a 1 km Chebyshev radius, regenerates their deterministic geometry on return, and keeps only small door records, resetting their open state on restart; the starting district and fixed-match indices remain pinned. Run `node --test tests/town-residency.test.js` for door identity, collision and disposal, and `GPU=0 node tests/town-residency-browser.js` / GPU=1 with CHROME set for the repeated return imagery and resource counts. The software WebGL test `node tests/browser-endurance.js` records the twenty-minute route followed by the three weather passes. Use `--stationary` for the older stationary trial. The browser test checks capture integrity. Read the separate frame budget failures in the exported reviews.

### Vehicle residency

Connected free exploration shares immutable chassis and wheel buffers within each fleet, while keeping separate pose, wheel, crew, damage and collision state. Nearby groups attach to the scene; the distance bound covers the actual perspective far-plane diagonal and the nearby shadow volume. The occupied vehicle and fixed-match fleets stay attached. Detached models retain their collision and can be entered on return.

Run `node --test tests/fleet-residency.test.js` for unique geometry/material counts, independent wheel pose and distant collision checks, state restoration, wide-camera frustum safety, and fixed-match reset. With CHROME set, run `GPU=0 node tests/fleet-travel.js` and repeat with GPU=1. The test-only teleport sets up an actual national client rebase, then uses the real vehicle enter/exit and restart controls.

For the exact before/after screenshot comparison, export commit c2badbab3ee3a0605f0d26b256f9e080321b85b5 into a separate directory, copy the candidate's tests/studio.js and tests/fleet-browser.js into that directory, and install its locked dependencies. Run `BASELINE=1 GPU=0 OUT=/tmp/fleet-review node tests/fleet-browser.js` there, then repeat with GPU=1. In the candidate run `GPU=0 OUT=/tmp/fleet-review node tests/fleet-browser.js` and repeat with GPU=1. Use matching browser versions and viewport. This verifies images and renderer resource counts, not physical-device memory or FPS.

### Static shadow submissions

District chunk meshes retain their normal visible geometry and shadow receivers. Their world-space bounds are checked against the actual directional shadow camera during active shadow updates; only safely outside static casters skip submission. Dynamic casters are unchanged.

Run `node --test tests/shadow-bounds.test.js tests/visuals.test.js` for boundary/moving-camera coverage and shadow-coordinate conventions. With CHROME set, run `AREA=0 GPU=0 node tests/render-matrix.js --shadow-pan` and repeat with GPU=1. For a real renderer before/after comparison, export commit 404b3bbf6c0e146065ed0704144636b440e95964 into a separate directory, copy the candidate tests/studio.js and tests/shadow-browser.js into that directory, and install locked dependencies. Run `BASELINE=1 GPU=0 OUT=/tmp/shadow-review node tests/shadow-browser.js` there and repeat with GPU=1. In the candidate use the same OUT and GPU=0 then GPU=1 without BASELINE. Matching browser versions are required for exact image comparison. Counts are measured shadow submissions, not hardware frame timing.

To reproduce the CPU-only follow-up, export commit 6f5019654b7f19f12d368fe2dfef4e6c87e6e5f7 instead and copy the same test fixtures. Use `WORK=1 BASELINE=1 GPU=0 OUT=/tmp/shadow-work node tests/shadow-browser.js` in that export and repeat with GPU=1. In the candidate use WORK=1 with matching GPU and OUT but without BASELINE. In this mode the image and submission counts must remain identical. The forty-operator light-update microbenchmark counts recursive scene visits and world-box transformations over 120 warm frames, without rendering; its timings are CPU diagnostics only. Direct district chunks and marked countryside scenery groups are scanned; unrelated dynamic hierarchies are left to the renderer. A weak per-mesh cache invalidates when the immutable source geometry or world matrix changes (including recentering).

### Match operator resources

The arena and district battle renderers each own a lazy set of immutable overhead operator meshes (one geometry per requested outfit, one material). Every operator still has its own skeleton, bones, pose and equipment. Changing teams selects a palette instead of modifying another operator's colors. District match teardown releases the individual skeletons and the shared palette buffers; a new match uses a new set. The full close-up training operator is unchanged.

Run `node --test tests/practice.test.js tests/operator.test.js tests/visuals.test.js` for crowd isolation, color matching, geometry limits and disposal. For an exact before/after browser comparison, export commit dc29e1a3495f3993e781e61cf1e7d0ab9cf6ed86 into a separate directory, copy the candidate's tests/operator-pool-browser.js and tests/operator-pool-fixture.js into that export, and install its locked dependencies. With CHROME set, run `BASELINE=1 GPU=0 OUT=/tmp/operator-review node tests/operator-pool-browser.js` there and repeat with GPU=1. In the candidate use the same OUT and GPU=0 then GPU=1 without BASELINE. Use matching browser versions. The fixture checks exact images, separate skeletons, visible counts and actual operator/shadow submissions across four states with 40 operators. Unique typed-array bytes are a geometry-storage diagnostic, not driver allocations or physical FPS.

The low-detail arena and district match rifles also share one instanced draw per render pass. Visible grounded operators supply independent hand transforms; parachuting, hidden and vehicle-riding operators do not contribute instances. The full training weapon stays separate.

To reproduce the rifle-specific comparison, export commit 9b71e02a482793cd80491a1b32c060e04a655aae, copy the candidate tests/operator-pool-fixture.js and tests/rifle-batch-browser.js into that export, and install locked dependencies. With the same CHROME, run `BASELINE=1 GPU=0 OUT=/tmp/rifle-review node tests/rifle-batch-browser.js` in the export, repeating with GPU=1. In the candidate repeat both with the same OUT but without BASELINE. The rifle comparison permits at most 12 differing pixels of 368,640 and mean RGB channel error at most .001 for grounded scenes (instance raster-edge rounding); air images must be exact. It checks actual rifle/shadow submissions and unchanged submitted triangles in those samples. The earlier palette comparison remains exact for its original builds; neither diagnostic measures hardware frame timing.

### Pitched roof contact

Procedural pitched roofs now have collision matching their visible slopes, on the local and authoritative national maps. Nearby roofs share one static triangle-mesh collider per 96 m group; the intervening air stays clear. Automatic parachute touchdown sweeps the upright player capsule rather than snapping its centre to a vertical ray. Rain cover follows the slope conservatively at cell resolution. The ground navigation grid and decorative render geometry are unchanged.

Run `node --test tests/roof.test.js`, `npm test` and `node tests/physics-size.js --suite` for physics/render contact, stream rebasing, reduced/full Rapier parity and regression checks. With CHROME set after `npm run preview:offline`, create a capture directory and run `WEATHER=Rain SEED=326 GPU=0 OUT=/tmp/roof-gl node tests/national-browser.js` and repeat with GPU=1 and a separate OUT directory. The optional seed pins only initial test clock reads, then restores normal time; it reproduces the Baalbek countryside descent. For comparison, export commit 3dca9206baa6c0ae90aa2dc0f26115449b820870 separately, copy only the candidate's tests/national-browser.js, build the original source with its locked dependencies, and repeat GPU=0. Inspect the resulting national-battle-212-landed.jpg files. Both versions can report 100 HP even when the baseline camera is inside a roof. These are software-rendered functional and visual checks, not physical-device qualification.

The roof groups also include the procedural flat roof trim, service room and ten-sided water tank, with collision triangles matching their painted surfaces. Bot sight uses convex clipping planes derived from the same unit meshes and nearby indexed groups; ground pathfinding continues to exclude the overhead bounds. The rain raster uses conservative cell cover at slope and tank edges.

For the flat-roof regression export commit 954c454f14ac8472dc08a60f8a38f3c0c48cc7bc, install locked packages and build. With CHROME set, run `WEATHER=Rain SEED=82 BATTLE_AREA=208 GPU=0 OUT=/tmp/tank-before node tests/national-browser.js` in the export (create OUT first); repeat in the candidate on GPU=0 and GPU=1 with separate output directories. Compare national-battle-208-landed.jpg. All three can report 100 HP; the earlier image hides the operator inside the tank. The six roof regression tests also compare physics and rendered rays from multiple elevations and directions and check the same shapes against bot sight. Run `AREA=208 node tests/roof-room-cost.js` for a 16-human/24-bot authoritative step and snapshot elapsed-work diagnostic; this does not replace the HTTP timing gate. For the actual maximum-human local national-room check run `AREA=208 node tests/national-room-load.js` after the build. For baseline comparison copy both new test scripts into the 954c454 export, using the export’s own production source and dependencies. Run serially with no other local tests. The HTTP test checks the existing lobby clock limits and observed worker progression; polling does not measure the precise worker tick intervals or internet behavior.

### Reproducing the VPS checks

For serial software tests on Windows, set CHROME to the installed Playwright executable and use `./tools/windows-browser.ps1 -Test travel` or another browser test basename. The script records stdout and stderr separately under OUT or test-results. It limits the priority of its own AboveNormal browser GPU child during the run. Use the normal laptop protocol for hardware evidence.

To stage the national web assets, run `node tools/recovery.js pair dist VERSIONS TRAINING_SHA SOUTH_SHA NATIONAL_SHA` with trusted SHA-256 values from the same build. All three files must match before the new directory is installed. Omit the last argument only for an offline pair. The room server additionally needs matching server code, public data and runtime dependencies. The staging command never switches a live installation.
