# Phase 01 · Local packaging verification

2026-12-27 · Node 24.24.0 · build 80045eeee5b85dd6 · reopened

- Clean rebuild passed. Installed pinned dependencies with npm ci --no-fund --no-audit in an independent directory from the tracked tree. Ran npm run preview:offline and node tests/release.js and compared each HTML file with cmp against the working tree output from npm run preview:offline. Both matched. Dependency checks passed. 158 tests passed.
- The pinned Rapier WASM is compressed once at build time. tests/release.js checks the decompressed bytes, district and corridor archive, exact packaged road stream and byte-for-byte recovery of the complete original map. SHA-256 for Training is 7a914a22e9068fa66e0c3fea7307f40f315fbbe35dfbb49fd51584aa9db3900f and South is 2a6f4beb777f369efab354da1af296cab86c85425b055609708564d37e1fa86f.
- Production budget failed. Run node tests/production-package.js. Training is 2,024,054 bytes raw and 985,448 gzip. South is 2,949,535 bytes raw and 1,683,159 gzip. Both are under 3.5 MiB raw. South must shed another 424,868 bytes gzip to be strictly below 1.2 MiB. Its 5 MiB development check cannot close Phase 01.
- The local pair command in README.md with these hashes rejected South and left the empty temporary versions directory empty. Synthetic transaction tests check failure cleanup, mixed builds, role reversal and preservation of older versions. A successful paired rollback still requires two qualifying builds.

## Previous training-only verification

2026-12-26 · Node 24.24.0 · build 9ac741396c35df0f

- Clean rebuild passed. Exported the tracked tree to a separate directory without node_modules or dist, installed with npm ci --no-fund --no-audit, refreshed the tracked sources for this build and executed npm run preview:offline and node tests/release.js. Compared the resulting HTML byte for byte with the working tree build using cmp. Files matched.
- Bundle checks passed. npm run check:local passed 114 tests and produced 3,301,146 bytes standalone and 1,163,264 bytes gzip. The embedded build fingerprint matched the source. Runtime notices and embedded references passed. Vite warns about the large combined engine chunk. The single file remains below the standalone target. Actual startup latency remains to be tested on devices.
- Dependency checks passed. Pinned direct versions match the lock. Registry packages include integrity metadata.
- Module boundaries and local development instructions are documented in README.md and PRODUCTION.md. Hosted CI was not run. This evidence covers repository and build tooling only.
