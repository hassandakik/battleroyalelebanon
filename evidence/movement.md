# Phase 03 · Training movement

2026-12-27 · Node 24.24.0 · build cd0849195504eaf2

- Rate replay passed and Contact tests passed. All 207 tests passed in npm test on the final build, including the 30/60/120 Hz replay, jump, stair, 15° incline and corner tests. No physics or geographic source was changed in this pass.
- Soak passed. Two 72,000-step seeded runs completed with matching checkpoints. The comparison in node tests/physics-size.js --suite matched another 169,200 ticks across Training and the 27 districts, ran the same 207 tests and completed both soaks with the reduced browser engine. This comparison spans the label-only HUD correction during local development; engine, terrain and motion sources were identical. See the earlier measurement scope below.

## Earlier evidence · 3636a6549e6d8199

2026-12-27 · Node 24.24.0 · build 3636a6549e6d8199

- Rate replay passed. tests/motion.test.js runs the same player update function used in the frame loop with 30, 60 and 120 Hz intervals. The 600 simulation positions match exactly in all three traces. A long pause is bounded to nine catch-up steps.
- Contact tests passed. A 15-degree slope and four 15 cm steps were traversed. Tests cover an overhead obstruction, a sprint into a corner, wall clearance, short jump grace, input queued during initial descent, jump and landing, reset, and a fall outside an unbounded test world.
- Soak passed. npm run soak uses the current training colliders and a seeded movement stream with sprint and jump. An earlier run escaped the roof. After adding an explicit course boundary and rail, two passes of 72,000 steps checked finite motion, height, bounds, per-step displacement and collider clearance. The passes matched at all 3,000 checkpoints.
- Browser physics comparison passed. Run node tests/physics-size.js --suite on Node 24. The full and reduced engines produced the same positions and grounded states for 72,000 Training ticks plus 3,600 ticks per district across all 27 terrain sets. The script compares periodic ray, support, clearance and camera queries, exercises door and vehicle colliders, resets and origin shifts, then reruns 204 tests and both soak passes with the reduced module. The terrain comparison uses streamed terrain and test fixtures. It does not exercise every town prop.
- npm test passed all 204 tests on the final build. Both Chromium renderer smoke tests passed for the standalone file. The evidence verifies this scoped fixed-step player controller. It cannot establish animation quality, hardware performance, networking or collision correctness on future geographic terrain. Rerun and extend on terrain integration.

- The camera sweep now refreshes the physics index after vehicle movement even if the player controller is idle. The new tests cover an origin shift between updates, a disabled collider, a low ceiling and a second obstruction. After the camera retracts it recovers to the same position after 100 ms at 30, 60 and 120 Hz within 0.000001 m.

- On both engine variants tests/slopes.test.js verified that exiting a stationary car on ±20° inclines produces a free standing capsule that settles on the ground. Blocked sides, excessive drops and a 50° surface still prevent exit. The standing clearance includes the controller gap along the measured floor normal. The separate Naqoura fixture in tests/border-ride.js checks both playable masks and fixed match limits on a flat collider.
