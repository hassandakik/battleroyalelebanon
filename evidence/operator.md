# Phase 10 · Rooftop operator

## Shared match operator resources · 1142297b18e5321c

2026-12-27 · exact baseline dc29e1a3495f3993e781e61cf1e7d0ab9cf6ed86 · Linux, Node 24, Chromium 143.0.7499.0 SwiftShader. Supplementary Phase 04 and 21 evidence, not physical-device qualification.

- A test-first 40-actor arena sample failed with 40 unique geometries instead of three. On the candidate it passes with three independent immutable palette geometries, one shared material and 40 independent skeletons. Checked exact attribute colors against independently constructed actors, team reassignment and pose isolation. A second regression checks one-time disposal of all three palette meshes and the single material, and isolation of a second pool and the full training actor. Full suite 225/225; both 72,000-tick physics soaks passed.
- Ran the real arena renderer fixture in the preceding tree and candidate following README. It draws 40 bodies at ground level, airborne with chutes, 27 in the reassign state (13 move outside the view), and 40 on return. All eight candidate PNGs match their corresponding baseline byte for byte. Reviewed the ground, airborne, reassignment and return captures: intact silhouettes, team rings and chutes; fixture chutes intentionally overlap due to the dense formation. No page or shader errors.
- In WebGL 2 unique operator index/attribute bytes after rendering fell from 9,011,360 to 675,852; in WebGPU from 10,805,920 to 810,444. Both reductions 92.5%. WebGPU uses widened indices. The counts exclude skeleton buffers, other scene geometry, renderer overhead and driver allocations. Three palette buffers are retained rather than generating a new mesh per body. First draw CPU setup samples fell from 209.8 to 25.4 ms (WebGL) and 136.1 to 21.2 ms (WebGPU); these are one-off diagnostic readings on shared software resources, not sustained device frame timing.
- Actual operator render callbacks and submitted triangles unchanged (80 calls and 277,440 triangles at ground, air and return; 54 and 187,272 on reassignment, including the shadow pass). Actual shadow callbacks unchanged (40 and 138,720; 27 and 93,636). Overhead mesh remains 3,468 triangles; full training operator and canopy geometry unchanged. The underlying map, gameplay rules and physics remain unchanged. No hardware allocation, thermal or FPS claim.

- Both `npm run matrix -- --operator` runs passed. Re-inspected the nine close-up/full-body captures and 24 moving views per backend (66 frames total) for all three outfits, equipment, limb connection and takeoff/landing. No obvious new clipping or garment separation in sampled poses; deterministic contact and camera tests passed in the full unit suite. Both actual packed `node tests/district-battle.js` runs passed on Low, including 20-player free fall, parachute, touchdown, ammo consumption, restart and exit without errors. Reviewed chute and landed captures. The earlier detailed contact thresholds below were unchanged. The actual local HTTP national browser test on WebGL 2 also loaded the on-demand map, explored Tripoli, launched a 40-player Baalbek battle in Rain, opened its chute automatically and landed with 100 HP, and recovered from a deliberately damaged map. Reviewed Tripoli, near-ground rain descent and touchdown images.

### Previous close-up and motion qualification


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
