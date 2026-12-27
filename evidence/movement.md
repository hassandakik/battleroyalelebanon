# Phase 03 · Training movement

2026-12-27 · Node 24.24.0 · build d5a29e6333d85341

- Rate replay passed. tests/motion.test.js runs the same player update function used in the frame loop with 30, 60 and 120 Hz intervals. The 600 simulation positions match exactly in all three traces. A long pause is bounded to nine catch-up steps.
- Contact tests passed. A 15-degree slope and four 15 cm steps were traversed. Tests cover an overhead obstruction, a sprint into a corner, wall clearance, short jump grace, input queued during initial descent, jump and landing, reset, and a fall outside an unbounded test world.
- Soak passed. npm run soak uses the current training colliders and a seeded movement stream with sprint and jump. An earlier run escaped the roof. After adding an explicit course boundary and rail, two passes of 72,000 steps checked finite motion, height, bounds, per-step displacement and collider clearance. The passes matched at all 3,000 checkpoints.
- npm test passed all 168 tests on the final build. Both Chromium renderer smoke tests passed for the standalone file. The evidence verifies this scoped fixed-step player controller. It cannot establish animation quality, hardware performance, networking or collision correctness on future geographic terrain. Rerun and extend on terrain integration.
