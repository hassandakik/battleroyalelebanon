# Battle Royale Lebanon

An original browser game in development. The first playable slice is a solo rooftop movement course, with an illustrative skyline. The actual geographic map, combat and multiplayer are future milestones.

## Run locally

Use Node 22.12+ or Node 24. Run `npm ci` then `npm run dev` and open the printed localhost URL. Use HTTPS for WebGPU on remote devices. The renderer falls back to WebGL 2. A WebGPU device loss reloads the course with #webgl. No credentials, server account, external CDN or paid API required.

- WASD moves, Shift sprints, Space jumps. Move the mouse to look, or drag when pointer lock is unavailable. Escape pauses.
- Touch uses a left pad and right drag. Full deflection sprints. Tap Jump or the pause icon. Change input mode, sensitivity, resolution preset or FPS display in Settings.
- `npm test` runs deterministic physics and quality tests. `npm run build` emits the site in dist. `npm run preview:offline` also builds a standalone HTML file with bundled runtime notices.
- With the site running, set CHROME to a Chromium executable and URL to the local page. Run `npm run smoke` for WebGL 2 with touch emulation and `GPU=1 npm run smoke` for WebGPU. Headless Linux may need VK_ICD_FILENAMES pointing to the SwiftShader Vulkan JSON. These switches are for local test processes only.

## Development

Keep scene construction in src/world.js, fixed-step movement in physics.js, input in input.js, graphics policy in quality.js and app lifecycle in main.js. One world unit is one metre. Add tests with changes. Document evidence, limitations and next work in ROADMAP.md. Only ship original or properly licensed content and preserve notices. Keep all services free and avoid metered overages. Defer hosted CI until final validation. Never force push or overwrite parallel changes.
