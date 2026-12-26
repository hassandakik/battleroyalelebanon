# Battle Royale Lebanon

An original browser game in development. Play solo rooftop training or choose from 17 Lebanese districts. Downtown and Hamra share a continuous practice route. Multiplayer and full battle royale matches remain in development.

## Run locally

Use Node 22.12+ or Node 24. Run `npm ci` then `npm run dev` and open the printed localhost URL. Use HTTPS for WebGPU on remote devices. The renderer falls back to WebGL 2. A WebGPU device loss reloads the course with #webgl. No credentials, server account, external CDN or paid API required.

- WASD moves, Shift sprints, Space jumps. Move the mouse to look, or drag when pointer lock is unavailable. Escape pauses.
- Touch uses a left pad and right drag. Full deflection sprints. Tap Jump or the pause icon. Change input mode, sensitivity, resolution preset or FPS display in Settings.
- `npm test` runs deterministic physics and quality tests. `npm run build` emits the site in dist. `npm run preview:offline` also builds a standalone HTML file with bundled runtime notices.
- With the site running, set CHROME to a Chromium executable and URL to the local page. Run `npm run smoke` for WebGL 2 with touch emulation and `GPU=1 npm run smoke` for WebGPU. Headless Linux may need VK_ICD_FILENAMES pointing to the SwiftShader Vulkan JSON. These switches are for local test processes only.

## Offline gameplay

- Switch camera with V. C toggles crouch. Face a low barrier at arm’s length and press Q to vault. On touch, View is in the bag.
- F collects supplies. B opens the bag. Use 1–5 or tap an item to drop it. G equips armor and H uses first aid. Z toggles the optic after pickup. The grip works automatically.
- Fire with J, locked left mouse or Fire. R reloads. Orange drones turn red and return fire after a hit. Take cover or finish the target. Restart after elimination.
- In a district, walk backward from the start toward the parked vehicles. T enters or exits. N changes seats while stopped. Drive with WASD or the touch stick, brake with Space or Brake and recover with X when stopped. Only the driver controls the vehicle. There are no network passengers yet.
- From Downtown drive forward out of the parking area, turn onto the orange dashed lane heading west and follow it into Hamra. The lane is fictional. Choose the other 15 districts from the menu.
- Run `npm run play` after `npm run preview:offline` for browser controls and `npm run stream` for three return trips on a local inspection server. Repeat with `GPU=1`. See [gameplay evidence](evidence/gameplay.md).

## Development

Keep scene construction in src/world.js, fixed-step movement in physics.js, input in input.js, graphics policy in quality.js and app lifecycle in main.js. One world unit is one metre. Add tests with changes. Document evidence, limitations and next work in ROADMAP.md. Only ship original or properly licensed content and preserve notices. Keep all services free and avoid metered overages. Defer hosted CI until final validation. Never force push or overwrite parallel changes.

## Training visuals (phases 6–10)

Start with **High**, **Sunset**, **Clear** and **Third person**. Walk toward the striped beacon and look down from the front parapet to see the harbour. In Settings, try Noon with Rain, or Night with Fog. Cycle advances one game day in four simulation minutes. Changing weather steps through clear, rain, fog and clearing at 30-second intervals with eased transitions. Pause stops the clock. The still menu uses a preview of the chosen lighting.

High and Medium use a 1024² directional shadow map, an analytic sky, moving wave geometry and angle-dependent sky reflections. Low skips shadow updates and uses a simplified sea. The ambient occlusion toggle controls baked contact shading on the training roof. It does not require a full-screen post-processing pass. The scene, garments and animation are original procedural content. No external assets are requested. The tower and harbour are fictional scenery until the geographic phases.

The 1024² concrete tile packs albedo and roughness into RG8. A height map supplies fine surface relief. BC4-capable WebGPU devices use compressed mipmaps for height. Other devices use R8. The 512² roof exposure map uses an independent UV set. Approximate tile + exposure texture payload with mips is 3.67 MiB with BC4 or 4.33 MiB with R8, excluding driver alignment, geometry, framebuffers and shadows.

The character has one articulated skeleton, three outfit palettes (Cedar, Coast and Dune), a helmet, pack, belt, boots, gloves and pads. Movement and airborne state drive the pose. The follow camera shortens near walls and switches to a close first-person view when obstructed. More movement mechanics belong to phase 17.

Run `npm run visual` and `GPU=1 npm run visual` with the same CHROME and URL variables as the smoke tests. Each captures four scenes to the temporary directory and reports eight frame intervals per scene after warm-up. For a fair comparison use a single renderer at a time on the same machine. Software rendering checks correctness only. Physical device qualification remains open.

## Production work

Start with [PRODUCTION.md](PRODUCTION.md) and [ROADMAP.md](ROADMAP.md). The training build is under development. Pause during play to save a local frame-time report. It includes the build fingerprint and statistics for the current uninterrupted segment. Nothing is transmitted.

The Vite config identifies builds. The performance module handles sampling and hardware budgets. Preferences and recovery isolate browser-specific behavior. Gait supplies the leg solve. Sky, coast, climate and lighting handle scene effects. Tests include offline packaging, repeatable physics replay, forced context loss and renderer smoke tests.

### Reproduce the device checks

From the main menu choose **Device test**. Run Clear, rain and fog to replay the same movement and camera path at noon. Each pass has 10 seconds of warm-up and 120 seconds of measurements. Endurance uses a changing day and weather for 20 minutes after warm-up. Choose **Save performance report** after the run. Pause or leave the tab to end early. The report flags incomplete runs. Resource counts are sampled every five seconds. They do not measure physical memory or thermal throttling. Keep the device and orientation fixed and record the hardware model alongside each JSON.

The display module handles viewport and page lifecycle events. The device-test module supplies the timed sequence. Tailoring builds the operator's skinned clothing. The local tests use Chromium with SwiftShader and require no external services.

- Build the offline version before running `npm run lifecycle`. Repeat with GPU=1. This checks browser event handling and simultaneous touch input.
- Run `npm run matrix` with GPU=0 and GPU=1 for a loopback lighting, texture, character and weather sweep. Use `npm run matrix -- --shore` for perimeter and weather views and `npm run matrix -- --motion` for an operator pose sequence. Inspect the captures in /tmp/BRL-gl or /tmp/BRL-gpu.

Use `npm run matrix -- --operator` for close-ups of all three outfits and a moving inspection route. See [operator verification](evidence/operator.md) for thresholds, limitations and the separate physics-driven tests.

## Exploring Lebanon

Open **Lebanon districts**, choose a location, press **Load district** and enter with the orange button. The selection reloads the bundled page to release the previous world. The circle on the HUD is north-up. White marks locate the two Downtown landmarks. The arrow shows the player. The buildings are fictional. Coordinates and roads are for play only.

Walk toward the brown shop door, press **E** or tap **Open**. Turn right inside. The first stairs climb north to the apartment landing. The second flight goes south toward the roof. Press Escape or Pause, then Return to menu to travel elsewhere. Rooftop training retains the device benchmark. The database download in the district selector works without a connection.

Read [geographic sources and scope](GEOGRAPHY.md) and [district verification](evidence/districts.md). Run `npm run travel` and `GPU=1 npm run travel` after building the standalone file. Set AREA=0 or AREA=14 with `npm run matrix` to inspect Downtown and Bsharri respectively.
