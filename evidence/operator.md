# Phase 10 · Rooftop operator

2026-12-26 · build 64c545bba251fe36 · Chromium 143.0.7499.0 on Linux with SwiftShader · Node 24.24.0

Scope is the original stylized, helmeted training character and current course. The three outfits share a rig and equipment with different fabric palettes. No external assets or services are needed.

## Visual inspection passed

Set CHROME to Chromium and run npm run matrix -- --operator separately with GPU=0 and GPU=1. Inspect detail and route PNGs in /tmp/BRL-gl and /tmp/BRL-gpu. Each backend rendered nine equipment and full-body views and 24 moving views with no reported page or shader errors. The sequence uses scripted root positions to examine the silhouette, not to measure shoe slip.

Reviewed the mask, helmet, chest webbing, pack, flag, gloves and boots on Cedar, Coast and Dune. A central vest fastener was partly obscured in the first close-up. After spacing the fasteners to follow the curved vest, all three were visible. The moving views showed connected limbs and equipment through forward movement, takeoff, landing, lateral movement and reverse. No conspicuous garment separation or breakthrough was visible in these samples. The face is covered by design.

## Contact and camera tests passed

Run npm run check:local. All 40 tests passed. See tests/operator.test.js, tests/device.test.js and tests/visuals.test.js.

- The Rapier route crossed four 15 cm steps in both directions, sprinted, jumped and landed. More than 650 grounded toe and heel samples were checked with a 3 mm penetration tolerance. A single-foot test checks independent 8, 15 and 24 cm steps. Wall clearance was sampled through 120 sprint poses.
- Reversal tests checked both boots at 30, 60 and 120 Hz. Steady planted contact on the reference boot stayed within 4 mm per adjacent 60 Hz sample across five directions at two speeds. Both idle soles stayed within 2 mm of a 15-degree slope in four orientations.
- The chase camera shortened against cover, hid the character at close obstructions and recovered after starting inside a blocked volume. The animation uses the distance to the surface during descent. The clearance query was compared with a physics jump trace.
- Both standalone browser smoke runs, the clean rebuild comparison, two 72,000-tick physics runs and the WebGL loss recovery test passed.

This sign-off covers the current model and motion set. Recheck other terrain, animated equipment, new outfits or movement mechanics when introduced. No real phone, hardware GPU, sustained performance or thermal qualification is implied. Those gates remain open.
