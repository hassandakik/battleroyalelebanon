# Offline gameplay verification

## Recheck of phases 17 and 20 · 3636a6549e6d8199

2026-12-27 on Linux, Node 24.24.0. Use npm ci, npm run preview:offline, npm test and node tests/physics-size.js --suite. Set CHROME to Chromium 143.0.7499.0 and URL to the Training file URL. Run npm run smoke, npm run play, node tests/spectator.js and node tests/grade-ride.js on GPU=0 and GPU=1. These are SwiftShader and emulated inputs. The browser fixtures set up the poses on loopback.

- Phase 17. Movement checks passed on both physics engines. Tests covered stance restrictions, crawl clearance, successful and rejected vaults, movement replay, fall and reset. The spectator lens retracted from 17.80 to 15.65 m as the truck crossed the view. The rider exited with a forward dot of 0.982 and zero horizontal position error. Tight interior views concealed the avatar when close to the wall.
- Phase 20. Fleet checks passed for car, bike and truck, including braking, reverse, impact, damage, recovery, seat restrictions and obstructed exits. Controls passed on both paths. Reviewed the 390×760 touch kit, view, reload, crouch and vehicle images and the corresponding 900×540 keyboard images. Both drove, stopped, changed seat and exited. In the portrait hill fixtures the uphill bike and downhill truck were visible without another car occupying their test positions. Camera heights above the sampled road were 3.76 and 5.88 m. The separate span fixture retained 2.92 m of camera elevation.
- The first version of the driver test read an on-foot pose between the tap and the next rendered frame. The corrected test samples the very first submitted frame with a vehicle, regardless of visibility or error. On the Downtown road both renderers showed a visible rider with zero seat offset in each direction, pitch ±0.167 radians and 3.86–3.90 m chase clearance. After exiting, the upright player settled free of the bike. Reviewed both landscape directions. A parallel WebGPU run timed out on startup before entry. The same test passed in isolation with its original timeout.

## Phase 18 reopened · 3636a6549e6d8199

The fixed-step tests and the scripted same-task tap still pass. Under concurrent software rendering, npm run play recorded 23 → 11 rounds on WebGPU before reloading to 24 / 83 after a single keyboard press. That test did not capture release timing. The separate GPU=1 node tests/trigger-tap.js run showed keydown-to-keyup intervals of 709–1,798 ms for three nominal zero-delay presses, with 4, 8 and 4 shots. No further shots were observed after release in those traces. In a separate concurrent WebGL 2 run the stability assertion failed when Reloading… changed to 24 / 23 after the magazine emptied. That run did not retain the keyup timestamp. The evidence cannot establish whether any shots occurred after release in that run.

With all other suites stopped, the same trigger test passed on each renderer. WebGL 2 delivered the three presses over 424, 152 and 728 ms with 1, 1 and 2 shots. WebGPU delivered them over 620, 506 and 12 ms with 1, 4 and 1 shots. The isolated results do not clear the loaded failure. The trace now prints the last event at release, later updates and both observed states before enforcing the unchanged equality check. A follow-up WebGL 2 trace during the two-browser match recorded 1, 1 and 5 shots with zero later magazine updates over both observation windows. Repeat GPU=0 and GPU=1 node tests/trigger-tap.js alongside npm run visual and node tests/grade-ride.js, then compare with physical input and frame timing. Keep the historical verification below scoped to its original build.

## Recheck of phases 17–20 · ae75096b0d50ea95

2026-12-27 on Linux, Node 24.24.0. After npm ci and npm run preview:offline run npm test and node tests/physics-size.js --suite. Both physics engines passed 185 tests. Set CHROME to Chromium 143.0.7499.0 and URL to the Training file URL. Repeat npm run play, npm run smoke, node tests/trigger-tap.js and node tests/spectator.js with GPU=0 and GPU=1. SwiftShader provides software rendering only.

- Phase 17. Movement checks passed for crouch, standing clearance, vaults, obstruction and reset. A translating truck retracted the spectator camera immediately. The return distance agreed at 30, 60 and 120 Hz. Reviewed the bike exit and tight indoor views. The rider clears the bike and the body is hidden when the wall forces a close view.
- Phase 18. Range checks passed for sight, damage, recoil, attachments, fire intervals, reloading and reset. The touch run showed 24 → 23 → 24 with 95 in reserve. The keyboard run showed 24 → 23 → 22 → 24 with 94 in reserve. The separate input trace reproduced two shots during a 481.5 ms key hold despite the driver requesting zero delay. Both updates preceded release. A down/up pair dispatched in the same task always consumed one round. Verify latency on real hardware.
- Phase 19. Inventory checks passed for capacity, drop and pickup, armor, medical supplies and terminal damage. Squad reports also reflect server-side health changes from 100 → 40 → 85 → 0, with zero HP information in the rival's full row.
- Phase 20. Fleet checks passed for all three vehicle types, seat and exit restrictions, reverse, damage, recovery and camera clearance under a synthetic overhead collider. Controls passed on both paths. Reviewed 390×760 touch and 900×540 keyboard screenshots of the kit, sight, reload progress, crouch and car. Brake and seat controls appeared for their respective input modes. Both runs accelerated, stopped, changed seat and exited.

## Earlier verification including phase 16

Build 9dfc911ea3a4efff · 2026-12-26 · Node 24.24.0 · Chromium 143.0.7499.0 · SwiftShader

Reproduce with the pinned dependencies, npm run check:local and npm run soak. Set CHROME to the Chromium binary and URL to the standalone HTML file URL. Use GPU=0 and GPU=1 separately for npm run smoke, play, stream, travel, lifecycle and visual. The stream test serves the same source over loopback and inspects renderer counters. The other browser tests use the standalone build. Run npm run qualify for the forced WebGL loss and recovery screen.

64 tests passed in the final npm test run, including the additional door and occupied parking checks. The packaged file passed tests/release.js at 3,236,315 bytes and 1,137,859 bytes gzip. An independent offline install produced identical HTML. Both runs of 72,000 physics steps completed with matching checkpoints. WebGL 2 touch emulation and WebGPU desktop smoke passed. The recovery test now distinguishes the Reload recovery button from the new in-game reload action.

## Phase 16

Seam and driving checks passed. tests/stream.test.js compares the two origins and shared grid edges, checks the 17 district windows, walks and drives across cell edges, and checks the open door and player state during eviction and reset. The four traversals peaked at 20 live tiles against 24 allowed. They retired 272 terrain geometries. The repeated origin sample returned to 16 terrain, 162 static props and 183 total colliders. The actual car drove from the Downtown lot to within four metres of the Hamra lane goal in 8,085 steps with 100 vehicle health. This is a steering replay, not a real-time FPS measurement.

Renderer residency passed. Each of three 37-position round trips per renderer returned to 47 geometries, 13 textures, 16 terrain tiles, 167 solid props and 188 total colliders at the lane start. This sample is 36 m south of the origin used by the physics test. The captures show continuous lane paint and district transitions in both directions. Renderer counters are object counts, not GPU byte measurements.

A repeated visit originally failed on WebGPU when an evicted prop reused disposed buffers. New geometry and attribute handles now wrap cached source arrays on each residency change. CPU source data and imagery stay resident. Physics swaps nearby solids. Doors retain their state. Simplified prop indices start beyond 140 m and props retire beyond 295 m. The orange lane is fictional and crosses a 52-cell connector. The remaining 15 locations use the selector. See GEOGRAPHY.md.

## Phase 17

Movement checks passed. tests/play.test.js checks low passage speed and sole height, blocked standing, standing after clearance, a 36-step vault and refusals at overhead and landing obstructions, tall walls or missing cover. Static box checks and a live physics ray protect the follow camera. tests/motion.test.js and the movement evidence cover wall clearance, replay and fall behavior. The third-person pose uses the glove transform for the weapon. The view switch also works through the touch bag.

## Phase 18

Range checks passed. The nearest visible training drone takes 34 damage. A wall blocks hits and retaliation. Three hits register one elimination and the target returns after 360 ticks. The tests exhaust 24 rounds at six-tick intervals, reject firing during the 102-tick reload, check grip recoil reduction and recovery, and clear zoom on optic drop. A new trigger press applies on the last step of a catch-up frame so elapsed ticks cannot consume additional rounds. The browser test checks 24 to 23 to 24 rounds and the reserve drops from 96 to 95. These are local range targets. Bot navigation and authoritative online combat are later work.

## Phase 19

Inventory checks passed. Each of five item types undergoes 600 bounded transfers with conservation checks and rejected invalid quantities. Tests cover case reuse, pickup after dropping, armor absorption, interrupted healing without item loss, a 90-tick successful heal, terminal damage, disabled actions and reset. Browser checks cover collecting attachments, opening the pack and applying armor.

## Phase 20

Fleet checks passed. Tests enter all three parked vehicles, reject an occupied recovery spot, restore a clear one and exit. Per-model tests cover seat limits, passenger controls, forward drive, braking, reverse steering, wall damage, blocked exits and reset. Rotated parked vehicles use both body frames. Vehicles use kinematic ground following and collision checks. Seat changes are local and multiplayer passengers are outside this phase.

## Browser inspection

Controls passed on both paths in tests/play.js. Chromium used a 390 × 760 touch viewport on WebGL 2 and 900 × 540 keyboard viewport on WebGPU. Inspected the armed pose, open bag, first-person view, crouch and parked vehicles on both. The case, reticle, drone alert, ammunition, seat state and brake control were visible in the applicable views. Both runs accelerated the car, stopped, switched seats and exited. Touch emulation used the on-screen pad and Brake for driving. The initial walk to the car used S in both runs. Bike and truck interaction was checked in simulation. District selection, data download, opening a door, entering the shop and returning to training passed on both renderers.

These checks cover offline gameplay only. Physical GPU memory, sustained frame times, touch ergonomics and mobile browser compatibility remain open. No hosted CI or public deployment.

Both lifecycle runs completed 20 cycles with simultaneous move, look and jump, interrupted report export and unsupported startup. The software WebGL qualification sample recorded 8 frames over 3.21 seconds with p95 of 1,083.4 ms and seven stalls over 100 ms under concurrent local testing. This does not meet device frame budgets. Keep performance verification open for isolated physical runs.

Reviewed eight 800 × 480 rooftop captures. Target rings, supplies and HUD remained visible through both sunset tiers, rain and night fog. The rifle silhouette has low contrast at night. The short visual diagnostic reported WebGL 2 / WebGPU mean milliseconds per frame of 1260.4 / 658.3 for High sunset, 891.6 / 1012.5 for Medium rain, 256.2 / 564.6 for Low night fog and 847.9 / 447.9 for Low sunset. These eight-interval samples overlapped other software rendering work. They cannot qualify real device performance.
