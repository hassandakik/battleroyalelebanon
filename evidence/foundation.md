# Phase 01 · Local packaging verification

2026-12-27 · Node 24.24.0 · build 4ae881da4b6901a1 · reopened

- Clean rebuild passed. Installed pinned dependencies with npm ci --no-fund --no-audit in an independent directory from the tracked tree. Ran npm run preview:offline and node tests/release.js and compared each HTML file with cmp against the working tree output from npm run preview:offline. Both matched. Dependency checks passed. 148 tests passed.
- The pinned Rapier WASM is compressed once at build time. tests/release.js checks the decompressed bytes and the South binary. SHA-256 for Training is 090836a9283dabdacced1f12dd589d4ad74545e6da19297cfbfedb9b890e3351 and South is 3b2c3e5500275d84eef37a12f60ef3af7806626b7d7316f327d42d67d27373c8.
- Production budget failed. Run node tests/production-package.js. Training is 2,164,515 bytes raw and 1,008,964 gzip. South is 3,247,704 bytes raw and 1,824,573 gzip. Both are under 3.5 MiB raw. South must shed another 566,282 bytes gzip to be strictly below 1.2 MiB. Its 5 MiB development check cannot close Phase 01.
- The local pair command in README.md with these hashes rejected South and left the empty temporary versions directory empty. Synthetic transaction tests check failure cleanup, mixed builds, role reversal and preservation of older versions. A successful paired rollback still requires two qualifying builds.

## Previous training-only verification

2026-12-26 · Node 24.24.0 · build 9ac741396c35df0f

- Clean rebuild passed. Exported the tracked tree to a separate directory without node_modules or dist, installed with npm ci --no-fund --no-audit, refreshed the tracked sources for this build and executed npm run preview:offline and node tests/release.js. Compared the resulting HTML byte for byte with the working tree build using cmp. Files matched.
- Bundle checks passed. npm run check:local passed 114 tests and produced 3,301,146 bytes standalone and 1,163,264 bytes gzip. The embedded build fingerprint matched the source. Runtime notices and embedded references passed. Vite warns about the large combined engine chunk. The single file remains below the standalone target. Actual startup latency remains to be tested on devices.
- Dependency checks passed. Pinned direct versions match the lock. Registry packages include integrity metadata.
- Module boundaries and local development instructions are documented in README.md and PRODUCTION.md. Hosted CI was not run. This evidence covers repository and build tooling only.
