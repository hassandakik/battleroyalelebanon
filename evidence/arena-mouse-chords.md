# Rooftop mouse button transitions

2026-12-29. Started from live main `62fa417146173d2d4f52b2a0af65e756913a43df` and confirmed Windows ancestry `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Phase 05 remains open.

Rooftop mouse fire ends when the left button is released, even while the right button is held. A new left press during a right hold fires, and releasing right while left remains held continues firing. Context menus are suppressed on the active rooftop canvas and trigger. Existing touch pointer ownership, cancellation, queued taps, rotation and pause logic use the same paths.

Reproduce with Node 24.24.0, `npm run preview:offline`, and `CHROME=/path/to/chromium OUT=/path/to/existing/capture-directory node tests/arena-input.js`. The extended packaged browser test ran against the exact parent build first. It saw 8 rounds immediately after releasing left, followed by 5 while only right remained held. It failed the stop-firing assertion. The test also checks the reverse press order and continuing fire when right is released first.

The candidate passed both mouse button orders in Chromium 143.0.7499.0, with software WebGL 2 and browser-generated input. The same test passed reload, simultaneous touch movement and firing, release on touch cancellation, focus pause, and resume after rotation. A separate packaged Sidon field test (`node tests/field-input.js` with the same CHROME and OUT settings) also passed two-thumb aim, cancellation, rotation and independent look. I reviewed the 320×568 rooftop capture after rotation, including the arena, movement and fire controls, reload, ammo, radar and pause HUD.

Build `01bdf0aa3766f642` passed all 341 Node tests, the package release inspection and the existing standalone size limits. South is 1,257,875 gzip bytes, 416 below the cap. Training is 871,277 gzip bytes. Physical mouse, touch, device focus and safe-area acceptance still needs the target device matrix.

The field pointer-lock smoke test (`node tests/mouse-chord.js`) passed both button orders as well. The four software WebGPU package starts (`GPU=1 node tests/packed-browser.js` with Chromium and SwiftShader) passed across Training and South with native and fallback decoders. These checks use software rendering.
