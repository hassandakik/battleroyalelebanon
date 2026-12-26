# Phase 01 · Local packaging verification

2026-12-27 · Node 24.24.0 · build f45dd79bc09ee0f5 · reopened

- Clean rebuild passed. Installed pinned dependencies with npm ci --no-fund --no-audit in an independent directory from the tracked tree. Ran npm run preview:offline and node tests/release.js and compared each HTML file with cmp against the working tree output from npm run preview:offline. Both matched. Dependency checks passed. 153 tests passed.
- The pinned Rapier WASM is compressed once at build time. tests/release.js checks the decompressed bytes, exact packaged road stream and byte-for-byte recovery of the complete original map. SHA-256 for Training is 9a8cae0b2aa5cc8d35326d4b1599582f287af829175df50331ada103d26f9c99 and South is 307fdb1177cd8e5dd1f887b7b51ef50aa5fb54283322902ecce3979a044e0971.
- Production budget failed. Run node tests/production-package.js. Training is 2,167,107 bytes raw and 1,010,481 gzip. South is 3,092,588 bytes raw and 1,707,534 gzip. Both are under 3.5 MiB raw. South must shed another 449,243 bytes gzip to be strictly below 1.2 MiB. Its 5 MiB development check cannot close Phase 01.
- The local pair command in README.md with these hashes rejected South and left the empty temporary versions directory empty. Synthetic transaction tests check failure cleanup, mixed builds, role reversal and preservation of older versions. A successful paired rollback still requires two qualifying builds.

## Previous training-only verification

2026-12-26 · Node 24.24.0 · build 9ac741396c35df0f

- Clean rebuild passed. Exported the tracked tree to a separate directory without node_modules or dist, installed with npm ci --no-fund --no-audit, refreshed the tracked sources for this build and executed npm run preview:offline and node tests/release.js. Compared the resulting HTML byte for byte with the working tree build using cmp. Files matched.
- Bundle checks passed. npm run check:local passed 114 tests and produced 3,301,146 bytes standalone and 1,163,264 bytes gzip. The embedded build fingerprint matched the source. Runtime notices and embedded references passed. Vite warns about the large combined engine chunk. The single file remains below the standalone target. Actual startup latency remains to be tested on devices.
- Dependency checks passed. Pinned direct versions match the lock. Registry packages include integrity metadata.
- Module boundaries and local development instructions are documented in README.md and PRODUCTION.md. Hosted CI was not run. This evidence covers repository and build tooling only.
