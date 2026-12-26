# Phase 01 · Local packaging verification

2026-12-26 · Node 24.24.0 · build fcfd0e16eec46d75

- Clean rebuild passed. Exported the tracked tree to a separate directory without node_modules or dist, installed with npm ci --offline --no-fund --no-audit using the package cache, then executed npm run preview:offline. Compared the resulting HTML byte for byte with the working tree build using cmp. Files matched.
- Bundle checks passed. npm run check:local passed 28 tests and produced 3,048,214 bytes standalone and 1,063,935 bytes gzip. The embedded build fingerprint matched the source. Runtime notices and embedded references passed. Vite warns about the large combined engine chunk. The single file remains below the standalone target. Actual startup latency remains to be tested on devices.
- Dependency checks passed. Pinned direct versions match the lock. Registry packages include integrity metadata. npm audit --omit=dev reported zero known production dependency vulnerabilities at this check.
- Module boundaries and local development instructions are documented in README.md and PRODUCTION.md. Hosted CI was not run. This evidence covers repository and build tooling only.
