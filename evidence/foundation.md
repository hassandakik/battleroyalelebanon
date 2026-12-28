# Phase 01 · Local packaging verification

2026-12-28 · Linux · Node 24.24.0 · build 2441f99ab4ee5ba4

- Two independent offline installations/builds reproduced all seven artifacts and bundled assets. Training raw 1,897,914 / gzip 870,122; South raw 1,707,297 / gzip 1,257,510 (781-byte headroom), lobby 8,572 gzip, planner 3,280 gzip. Exact payload reconstruction, pinned dependency and map checks passed. BRL8 restores the unchanged South map, including full prior BRL7 compatibility. [Evidence, hashes and commands](touch-flight.md).

## Previous qualification · 2fcbd3ce71feda1f

2026-12-28 · Linux · Node 24.24.0 · build 2fcbd3ce71feda1f

- Two independent offline npm installations built seven exact artifacts (both browser HTML pages, standalone pair, South/national map and optional planner module). Training raw 1,895,141 / gzip 869,350; South raw 1,707,172 / gzip 1,258,166 (125 bytes headroom). Lobby 8,169 gzip and planner 3,280 gzip; original budgets retained. The local HTTP host injects the optional planner only into its served copy; standalone files have no external script. Hosted South HTML budget also passed. [Commands, hashes and limits](deployment-ui.md).

## Previous qualification · 0d14d5ddcd9a7ef8

2026-12-28 · Linux · Node 24.24.0 · build 0d14d5ddcd9a7ef8

- Both independent offline fresh installs passed production-package checks and six exact artifact comparisons to the working build. First attempt ran out of /tmp space; moved clean builds to workspace storage, and retried the second after a killed transformation. All successful comparisons and size checks passed. Training raw 1,894,914 / gzip 869,263; South raw 1,707,020 / gzip 1,258,058 (233-byte headroom). Original limits, map data and dependencies unchanged. See [aircraft evidence](aircraft.md) for commands, hashes and the compression extension.

## Previous qualification · 8e6ecf804db0642c

2026-12-28 · Linux · Node 24.24.0 · build 8e6ecf804db0642c

- Clean rebuild passed (two independent offline installs; index.html, game.html, both standalone HTML files, South and national map exact comparisons). Dependency checks passed, including original pinned dependencies, fingerprints, notices, references and decoded byte checks.
- Both standalone pages within the production budget: Training raw 1,889,078 / gzip 867,177, South raw 1,706,705 / gzip 1,258,076 (215-byte headroom). The independent web lobby is 16,667 raw / 7,064 gzip bytes, with no eager 3D import. BRL7 exactly restores the same South map; no threshold change. [Lobby, hash and local test evidence](lobby-upgrade.md).

## Previous qualification · a3a302e37d50dfd2

2026-12-28 · Linux · Node 24.24.0 · build a3a302e37d50dfd2

- Clean rebuild passed across two independent offline installs and the working copy. All six cmp comparisons passed for both standalone pages and the national asset. The second initial concurrent build was killed during Vite transformation and passed on an isolated retry. Dependency checks passed, including pinned versions, integrity metadata, source fingerprint, embedded notices, offline asset references and byte-exact restored content.
- Both standalone pages within the production budget. Training raw 1,887,182 and gzip 866,510, SHA-256 ddb83adf462f42e8664094528b4edab9c4722c80a7cfae3cb92554113d3b87ff. South raw 1,706,634 and gzip 1,258,020, SHA-256 5f9a792661487e9395cc678b4d7faabb77cd498ea6ddf43a5171c19ab9f4d420. South headroom 271 bytes, unchanged 3.5 MiB raw and 1.2 MiB gzip. National map SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107 remains exact.
- The initial integrated South trial was 1,259,353 gzip bytes. BRL6 changes the encoded data only, saving 1,352 bytes in the compressed map payload and matching all decoded bytes. No new dependencies. The device and brand checks stopped before Chromium launch. See [arena and packaging evidence](arena-progression.md).

## Previous qualification · 53bf09b90b8157a0

2026-12-28 · Linux · Node 24.24.0 · build 53bf09b90b8157a0

- Clean rebuild passed. Fresh main c77d763, Windows ancestor 2b98a32 verified. Exported staged source/test tree 0e29584958c871a82e919be24333673ea74f94d2 to two independent empty directories, each ran npm ci --offline --no-audit --no-fund, npm run preview:offline and node tests/production-package.js (includes tests/release.js). All six comparisons to the working build passed. Dependency checks passed (pinned packages, integrity metadata, source fingerprint, original notices, offline references, exact restored module/map and reduced physics).
- Both standalone pages within the production budget. Training 1,877,636 raw / 863,609 gzip, SHA-256 167be0aced1809b70b668a2129754e5a57acab0d33e2cbfce4ee2bd6e26f6e5a. South 1,701,144 raw / 1,256,023 gzip, SHA-256 7545076e735ca7d74003529d762c1358fc5f2c3a4c7a9b71b36f0b2b447c112c. South headroom 2,268 gzip bytes; unchanged 3.5 MiB raw and 1.2 MiB gzip. National map 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. No dependency, physical map, physics or graphics-asset change.
- New UI browser acceptance blocked before launch: /usr/bin/chromium could not execute /usr/lib/chromium/chromium (exit 127). No rendered review or physical evidence. No hosted CI or publication. See [featured queue evidence](featured-queue.md).

## Previous qualification · 283f4c95f64cd0f6

2026-12-28 · Linux · Node 24.24.0 · build 283f4c95f64cd0f6

- Fresh main 2b48ef7, Windows ancestor 2b98a32 verified. Exact retained staged source/test tree 3deb3abe7227d19081c8c7b5d498c157b43cda95 exported into two independent empty directories. Both ran npm ci --offline --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Six cmp comparisons of the two HTML pages and lebanon.bin against the working build passed. Dependency pins/integrity metadata, notices, offline asset references, source fingerprint, restored module/map and reduced physics checks passed.
- Training 1,876,062 raw / 863,152 gzip bytes, SHA-256 a5c8baefac4aff712ca2e031ca85390fb837f820f22107cd58ef0697045d232f. South 1,700,333 raw / 1,255,478 gzip bytes, SHA-256 f4a1069390f4d7f90ecfc88227c01884f04e6186746a651dc795822a97dc768a (2,813 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip limits. National map unchanged SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Original reduced Rapier 447,967 gzip bytes.
- Browser-only optimization; shared physics source, authoritative soldier and district game byte-for-byte unchanged from parent. No dependency or asset change. Existing large engine chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on retained build; executable /usr/lib/chromium/chromium missing (exit 127), AF_UNIX socket creation denied (EPERM). No new renderer scene, visual review or physical evidence. No hosted CI or publication.

## Previous qualification · b638b34707d9f4d2

2026-12-28 · Linux · Node 24.24.0 · build b638b34707d9f4d2

- Fresh main 680eaaf, Windows ancestor 2b98a32 verified. Clean rebuild passed. Exported exact staged source tree d11cb97a96c7f27d076b63e58113f68be7b4d1f1 into two independent empty directories. Both ran npm ci --offline --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Six cmp comparisons (two offline pages and lebanon.bin against working) passed. Dependency checks passed including pins and integrity metadata, original notices, offline asset references, source fingerprint, exact loader, reduced physics and restored map/module bytes. No dependency or asset changes.
- Both standalone pages within the production budget. Training 1,875,354 raw / 862,825 gzip bytes, SHA-256 abcb90e9523945d2d4cba0d673cf2c8ac1d7b3859cddf6f41ea25da1ae26d822. South 1,700,028 raw / 1,255,215 gzip bytes, SHA-256 f8b677b260f414c97a2fc032e74fcc9e8164539ea3db5923d2c25f3f17954331 (3,076 gzip bytes headroom). Same strict 3.5 MiB raw / 1.2 MiB gzip limits. National map exact SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Original reduced Rapier gzip 447,967 bytes.
- CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on the matching working build. Chromium wrapper could not execute /usr/lib/chromium/chromium (exit 127); AF_UNIX socket creation denied (EPERM). No new browser scene, visual review or physical acceptance. Existing large-engine-chunk warning remains. No hosted CI or deployment.

## Previous qualification · 0544cd30aca6ef6f

2026-12-28 · Linux · Node 24.24.0 · build 0544cd30aca6ef6f

- Fresh main eccbf2a, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged source exports each ran npm ci --no-audit --no-fund --offline, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both standalone HTML files and lebanon.bin match each other and the working build byte for byte (cmp passed). Dependency checks passed including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,875,296 raw / 862,815 gzip bytes, SHA-256 0ffad4f99b74fa867ed6501c7a65d36daa28a2128265bf54fa14de01e07f85e4. South 1,699,950 raw / 1,255,162 gzip bytes, SHA-256 e054945cadf45caa1a5f57ed265ccd630889c66b838284027cd87e32c651ae1c (3,129 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged 447,967 gzip bytes.
- Earlier shared-source experiments were withheld because of adverse room timing: [combined trial](air-pose-trial.md), [intermediate opt-in trial](shared-pose-trial.md). Final build isolates the cache in a browser-only facade and restores src/physics.js exactly. No dependency or asset change; existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on first clean final candidate: executable /usr/lib/chromium/chromium missing, exit 127. AF_UNIX socket creation denied (EPERM). No new browser scene, reviewed visuals or physical-device evidence. No hosted CI or publication.

## Previous qualification · 1c27360f3ab88f4d

2026-12-28 · Linux · Node 24.24.0 · build 1c27360f3ab88f4d

- Fresh main 1098e16, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged source exports ran npm ci --no-audit --no-fund --offline using the existing lockfile cache, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both standalone HTML files and lebanon.bin match each other and the working build byte for byte. Dependency checks passed including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,874,900 raw / 862,633 gzip bytes, SHA-256 63424d2df0d8bf05c21759f9c52b80efda86de02c7875d9ef5714528eebf9127. South 1,699,846 raw / 1,255,068 gzip bytes, SHA-256 1ff9487c1676d19e786c0c1ce045baa1f42f4b8d5826cb97678be766ead4161c (3,223 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged 447,967 gzip bytes.
- No new dependency or asset; existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on the first clean candidate: missing executable /usr/lib/chromium/chromium, exit 127. AF_UNIX probe returned EPERM. No browser scene, reviewed images or physical-device evidence on this build. No hosted CI or publication.

## Previous qualification · 33d1e104e4ccaacf

2026-12-28 · Linux · Node 24.24.0 · build 33d1e104e4ccaacf

- Fresh main 1a39097, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged-tree exports ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both HTML files and lebanon.bin match each other and the working build byte for byte. Dependency checks passed including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,874,630 raw / 862,548 gzip bytes, SHA-256 ea209c8f2ea0c600e34f016e4fb64eba29ac361313064a3bceb7d1683379301f. South 1,699,634 raw / 1,254,924 gzip bytes, SHA-256 f1b9a7efc5430da332ff1c78e557be468780240df7641622192d780fbc9db3b6 (3,367 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged 447,967 gzip bytes.
- No dependency or asset change. Existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on the first clean candidate: executable /usr/lib/chromium/chromium missing, exit 127. AF_UNIX probe returned EPERM. No new browser, screenshot review or physical-device evidence; previous reports below apply to their own builds. No hosted CI or publication.

## Previous qualification · c3f52fcd65d1cc85

2026-12-28 · Linux · Node 24.24.0 · build c3f52fcd65d1cc85

- Fresh main af6b957, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged-tree exports ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both HTML files and lebanon.bin match each other and the working build byte for byte. Dependency checks passed including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,874,059 raw / 862,217 gzip bytes, SHA-256 58896c4f5c28d31314d9c52c2cf2afbbb994145588b497f16dd81f07f9c74a24. South 1,699,398 raw / 1,254,755 gzip bytes, SHA-256 c072bb26566788d26d6ac803ea05d81ecbeceaf366512fa79758a4c7f856f919 (3,536 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged 447,967 gzip bytes.
- No new dependencies or assets. Existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js on the first clean candidate failed before a page opened: wrapper points to missing /usr/lib/chromium/chromium, exit 127. AF_UNIX probe still returned EPERM. No new browser or physical-device evidence; prior reports below apply to their recorded builds. No hosted CI or publication.

## Previous qualification · ce5921f04c9f387d

2026-12-28 · Linux · Node 24.24.0 · build ce5921f04c9f387d

- Fresh main 460fefd, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged-tree exports ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both HTML files and lebanon.bin match each other and the working build byte for byte. Dependency checks passed, including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,873,631 raw / 862,106 gzip bytes, SHA-256 55ade00692c18346a69a09710faf2ee1f2ad08ffa7beec81101d9fd518575e63. South 1,699,230 raw / 1,254,637 gzip bytes, SHA-256 fd73031ae7d9251b524b46a4dcb2887a40de874abcd5728ac1407b21369b3d4d (3,654 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged at 447,967 gzip bytes.
- No new dependencies or assets; existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on the first clean candidate; installed wrapper points to missing /usr/lib/chromium/chromium and exits 127. Playwright executable also absent, AF_UNIX probe returned EPERM. No new browser, raster or device evidence; prior reports below remain on their recorded builds. No hosted CI or publication.

## Previous qualification · 83bed981b875fb06

2026-12-28 · Linux · Node 24.24.0 · build 83bed981b875fb06

- Fresh main 082f160, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged-tree exports ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both HTML files and lebanon.bin match each other and the working build byte for byte. Dependency checks passed, including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,872,521 raw / 861,758 gzip bytes, SHA-256 2d9b230205009378c51eb03d1b8f89b53ad82ad0134da193c8ac17074fff2dd3. South 1,698,650 raw / 1,254,185 gzip bytes, SHA-256 a4c80e48d8e7c6775d3dcbec16686f98cb0cbc822720318197c8b80ef182c2fd (4,106 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged at 447,967 gzip bytes.
- No new dependencies or assets; existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js attempted on the first clean candidate; installed wrapper points to missing /usr/lib/chromium/chromium and exits 127. Independent AF_UNIX socket probe returned EPERM. No new browser, raster or device evidence; prior reports below remain on their recorded builds. No hosted CI or publication.

## Previous qualification · c16bd7696695f77c

2026-12-28 · Linux · Node 24.24.0 · build c16bd7696695f77c

- Fresh main 5e5753c, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged-tree exports each ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both HTML files and lebanon.bin matched each other and the working build byte for byte. Dependency checks passed, including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,872,370 raw / 861,723 gzip bytes, SHA-256 8f46c6d16e74d9cfe651e9492930c50d7653e2126a21030982d9b881adebf934. South 1,698,535 raw / 1,254,102 gzip bytes, SHA-256 06501a2387487c5ef9c79a811c362c566a86b9924cb33b4d252854e87df2e82e (4,189 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier unchanged at 447,967 gzip bytes.
- No new dependencies or assets; existing large-engine-chunk warning remains. CHROME=/usr/bin/chromium node tests/packed-browser.js failed before launch: installed wrapper points to a missing executable. Independent AF_UNIX socket probe still returns EPERM. No new renderer or decoder browser check, screenshot review or physical qualification; older software-browser reports remain on their respective builds. No hosted CI or publication.

## Previous qualification · f71a0381cdadbb6a

2026-12-28 · Linux · Node 24.24.0 · build f71a0381cdadbb6a

- Fresh main dcd52b1, Windows ancestor 2b98a32 verified. Clean rebuild passed: two independent staged source installs with npm ci --no-audit --no-fund, npm run preview:offline and node tests/production-package.js produced identical standalone HTML and national map bytes to the working build. Dependency checks passed, including integrity metadata, notices, offline references, source fingerprint, restored module and map.
- Both standalone pages within the production budget. Training 1,871,884 raw / 861,576 gzip bytes, SHA-256 3c2d7bcc84b1d1dafa21e1b461130adf0650c2725893010fb6ccaa8fd92c23e0. South 1,698,468 raw / 1,254,036 gzip bytes, SHA-256 4146afb57e9c45c83b037d199fddc37605b1df4c79ac88671029b28816efc901 (4,255 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip limits. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Reduced Rapier still 447,967 gzip bytes and exact existing digest.
- No new project dependency or assets; existing large-engine-chunk warning remains. Attempted an actual standalone Chromium launch (free Chromium 156.0.8078.159); the executable aborted before opening a game page because the environment denies AF_UNIX socket creation (EPERM, process_singleton_posix.cc). Neither renderer nor the offline decoder browser checks were rerun on this build. The previous software-browser evidence below remains attached to its own build; no new visual or physical qualification. No hosted CI or publication.

## Previous qualification · e42c3092507f75d2


2026-12-28 · Linux · Node 24.24.0 · build e42c3092507f75d2

- Fresh main 954c454, Windows ancestor 2b98a32 verified. Two independent staged source exports ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Both standalone HTML files and lebanon.bin matched the working build and each other byte for byte.
- Both standalone pages within the production budget. Training 1,870,924 raw / 861,135 gzip bytes, SHA-256 ebe900c89bde85957b0cf54f764cdde9e50458be8b44701f0fbc1ea8c7c6f9fd. South 1,697,934 raw / 1,253,647 gzip bytes, SHA-256 d74523eb5ad3a3daeeadb3c093014570b097d89ea5d816c59b2091a047da443a (4,644 gzip bytes headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed including integrity metadata, offline references, notices, fingerprint, restored module and map. No new dependency or assets; existing large-engine-chunk warning remains. All eight packed native/fallback startup cases passed on Chromium 143.0.7499.0 SwiftShader across both backends with monotonic South progress, no HTTP requests and unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc. Both standalone smokes passed. No hosted CI or publication.

## Previous qualification · 413121b817cb9466


2026-12-28 · Linux · Node 24.24.0 · build 413121b817cb9466

- Fresh main 3dca920, Windows integration 2b98a32 verified. Two independent staged-tree exports each ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Clean rebuild passed: both HTML files and lebanon.bin were identical to each other across the two builds and to the working build.
- Both standalone pages within the production budget. Training 1,868,684 raw / 860,320 gzip bytes, SHA-256 d2eb4d648ac799ccaaed686235979db116e8405f5fc2dbbb4fb6dcb39bafc90b. South 1,696,922 raw / 1,252,841 gzip bytes, SHA-256 15abaefbc9cd80e9e71f5ea5f8e2742d1f61e8dd8000e7b1a66cc8120bc43a74 (5,450 gzip bytes headroom); unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map stays 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed including integrity metadata, offline references, notices, fingerprint, restored module and map. No new dependency or assets; existing large-engine-chunk warning remains. All eight packed native/fallback startup cases passed on Chromium 143.0.7499.0 SwiftShader across both backends with monotonic South map progress, no HTTP requests and unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc. Both standalone smoke runs passed. No hosted CI or publication.

## Previous qualification · 39f644cd31dd41a3


2026-12-27 · Linux · Node 24.24.0 · build 39f644cd31dd41a3

- Fresh main 9b71e02, Windows integration 2b98a32 verified. Two independent staged-tree exports each ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Clean rebuild passed: all three output files byte-identical to one another and the working build.
- Both standalone pages within the production budget. Training 1,867,349 raw / 859,809 gzip bytes, SHA-256 a3650087db544229ff40c14e9e1d2f9aa44eb195f605d419e465be68ed52380a. South 1,696,366 raw / 1,252,351 gzip bytes, SHA-256 109fe3fd52c24dbd5f40620e4d2fbd6ac97e4d44557b532e82fd6eb46c594ec4 (5,940 gzip bytes headroom); unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map remains 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed, including integrity metadata, notices, offline references, fingerprint, restored module and map. No new project dependency or assets. Existing large-engine-chunk warning remains. All eight packed native/fallback startup cases passed across both Chromium 143.0.7499.0 SwiftShader backends with unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic South map progress and no HTTP requests. Both standalone smoke checks passed. No hosted CI or publication.

## Previous qualification · 1142297b18e5321c

2026-12-27 · Linux · Node 24.24.0 · build 1142297b18e5321c

- Fresh main dc29e1a, Windows integration 2b98a32 verified. Two independent exports of staged code and locked dependencies each ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Clean rebuild passed: all three output files identical to each other and the working build.
- Both standalone pages within the production budget. Training 1,867,058 raw / 859,745 gzip bytes, SHA-256 dd696e9deddfb271001a754aa05f666fadbda4725ca70e937c7d82fef3f170d3. South 1,696,178 raw / 1,252,180 gzip bytes, SHA-256 91275005e4810d702e83d83c078ff9f6bac18170b23e00df4e054ea6c985167e (6,111 gzip bytes of headroom); unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map remains 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed, including integrity metadata, notices, offline references, fingerprint, restored module and map. No new project dependency or asset. Existing large-engine-chunk warning remains. All eight packed native/fallback startup cases passed on both Chromium 143.0.7499.0 SwiftShader renderers with unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic South map progress and no HTTP requests. Both standalone smoke checks passed with explicit Training file URL. No hosted CI or publication.

## Previous qualification · e27cff2260153c6e


2026-12-27 · Linux · Node 24.24.0 · build e27cff2260153c6e

- Fresh main 6f50196, Windows integration 2b98a32 verified. Two independent exports of the staged files each ran npm ci --no-audit --no-fund, npm run preview:offline, node tests/release.js and node tests/production-package.js. Clean rebuild passed; both standalone pages and lebanon.bin matched across both clean builds and the working build byte for byte.
- Both standalone pages within the production budget. Training 1,866,499 raw / 859,576 gzip bytes, SHA-256 ffaf8241f721458210082d99909fe8dbaa63379447c518d7fbc3f4dcdc32ea2d. South 1,695,950 raw / 1,252,018 gzip bytes, SHA-256 c566a7b6b9d07bdaabcd35f84aa08f66ce4c01708d2762fe937ad5ec843e98eb (6,273 gzip bytes of headroom), unchanged 3.5 MiB raw / 1.2 MiB gzip limits. National map remains 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed, including integrity metadata, embedded notices, offline references, fingerprint, restored module and map. No new project dependency or asset changes. Existing large-engine-chunk warning remains. All eight packed-browser startup cases (both pages and native/fallback decoders on both software backends) passed with unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic South map progress and no HTTP requests. Both standalone smoke checks passed with explicit Training file URL. No hosted CI or publication.

## Previous qualification · 3ba97c0bfa23b7a1

2026-12-27 · Linux · Node 24.24.0 · build 3ba97c0bfa23b7a1

- Fresh main 404b3bb, Windows integration 2b98a32 verified. Two separate exports of the staged production files independently ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js. Clean rebuild passed: both standalone pages and lebanon.bin are byte-identical to each other and the working build.
- Both standalone pages within the production budget. Training 1,866,263 raw / 859,444 gzip bytes, SHA-256 18b8b7a220c9fcb02278846e614139c64808774a11bc0d7465a20c189bc4e07d. South 1,695,786 raw / 1,251,879 gzip bytes, SHA-256 83796e6f60d3f9c3ac17b64a9fbabd47aa1958fb2814f6d41375305105d89839 (6,412 gzip bytes of headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map unchanged: 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed, including integrity metadata, notices, offline references, fingerprint and restored module/map. No new project dependencies or assets. Existing large-engine-chunk warning remains. All eight packed-browser native/fallback startup cases (Training/South, both software backends) passed with unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic map progress and no HTTP requests. Both standalone smoke checks passed with explicit Training file URL. No hosted CI or publication.

## Previous qualification · 407b81f02052f69c

2026-12-27 · Linux · Node 24.24.0 · build 407b81f02052f69c

- Fresh main c2badba, Windows integration 2b98a32 verified. Two independent exports via git checkout-index each ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js. Clean rebuild passed. Both standalone pages and lebanon.bin matched each other and the working build byte for byte.
- Both standalone pages within the production budget. Training 1,865,775 raw / 859,307 gzip bytes, SHA-256 1beffc41e35a002961af9121e094e4a524855b4cc970bf073e4667d8bfe33840. South 1,695,633 raw / 1,251,756 gzip bytes, SHA-256 13f1d489e916dceeac450b69918582b6dbc3e05be87c0702e5dd1863c02cf654 (6,535 gzip bytes of headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map remains 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. No new dependencies or assets; the existing large-engine-chunk warning remains.
- Dependency checks passed, including integrity metadata, notices, offline references, fingerprint and restored module/map. All eight packed-browser native/fallback startup cases passed on Chromium 143.0.7499.0 SwiftShader, GPU=0 and GPU=1; unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic South progress, no HTTP requests. Both standalone smoke checks passed after supplying URL=file://<absolute dist Training path>; initial invocations without URL attempted the absent localhost dev server and failed before loading the page. No hosted CI or publication.

## Previous qualification · 84fc73e88c284e8f

2026-12-27 · Linux · Node 24.24.0 · build 84fc73e88c284e8f

- Fresh main 9c7c52f and Windows integration 2b98a32 verified. The exact staged production files were exported via git checkout-index to two empty directories. Both independently ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js. All three files (Training, South and lebanon.bin) were byte-identical across the working copy and both fresh builds. Test-only fixture extensions and evidence do not affect the shipped fingerprint.
- Training 1,865,088 raw / 859,036 gzip bytes, SHA-256 1801df07daafc2c5e271ad5e7a7933b4873a5c00e42b786d65ab9c8b07132d81. South 1,695,402 raw / 1,251,562 gzip bytes, SHA-256 6c8f79bfddeab1d00913f27d5d9de8b63fb1186aba456081815d1fddd6525d53 (6,729 gzip bytes of headroom). Unchanged 3.5 MiB raw / 1.2 MiB gzip thresholds. National map remains 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. No new project dependencies or assets; existing large-engine-chunk warning remains.
- Dependency and local release gates passed (integrity metadata, notices, offline references, fingerprint, restored module and map). All eight packed-browser native/fallback startup cases passed on Chromium 143.0.7499.0 SwiftShader with GPU=0 and GPU=1; unchanged Rapier digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic South progress, no HTTP requests. Both standalone smoke checks passed (keyboard and touch emulation). No hosted CI or publication.

## Previous qualification · 61d47935f20ae6f7

2026-12-27 · Linux · Node 24.24.0 · build 61d47935f20ae6f7

- Clean rebuild passed. Started on fresh main 84d8c19, ancestor 2b98a32 verified. Exported the staged production sources to two empty directories, independently ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js. Both offline pages and lebanon.bin matched the working build byte for byte in both copies. The final strengthened seam test is test-only and does not affect the fingerprint.
- Both standalone pages within the production budget. Training 1,863,718 raw / 858,655 gzip bytes, SHA-256 8415d42c77de61a972b8211c995c0e1ed40e6264d56905eb1a16ea4f4e55b587. South 1,694,912 raw / 1,251,139 gzip bytes, SHA-256 05baffc06468ab157fa6ba65cdf35a8e2dd0e63db854b7db1eb4fce30f32d6a5. South retains 7,152 gzip bytes of headroom against the unchanged 3.5 MiB raw and 1.2 MiB gzip limits. National map SHA-256 unchanged: 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed. No new packages, asset or physics changes. The existing Vite large-engine-chunk warning remains. Local release checks passed for integrity, pinned dependencies, notices, offline references, fingerprint and restored engine/map payloads. All eight node tests/packed-browser.js cases passed (Training and South, native and fallback decoders, both Chromium 143.0.7499.0 SwiftShader backends), with unchanged physics digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc, monotonic map progress and no HTTP requests. Both standalone smoke runs passed. No hosted CI or publication.

## Previous qualification · 8e782f0234f6e9cf

2026-12-27 · Linux · Node 24.24.0 · build 8e782f0234f6e9cf

- Clean rebuild passed. From live 7941cb9 (Windows integration 2b98a32 present), exported staged production sources with git checkout-index to two empty directories. Independently ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js. Both HTML files and lebanon.bin matched each other and the working build byte for byte. Browser-test-only extensions were staged afterward and do not change the build.
- Both standalone pages within the production budget. Training 1,862,114 raw / 857,964 gzip bytes, SHA-256 5410d91368cff262ef4daf3bb0a82d934ce9f36427a1409e6758b15dedc3523f. South 1,694,142 raw / 1,250,491 gzip bytes, SHA-256 e2e60bd2461a1a440c479916070123b3c0590ad9d7200a2705a818b1013a47b4. South saves 6,974 gzip bytes compared with 547735c2218fc81f, and now has 7,800 bytes of headroom (was 826). Limits unchanged: 3.5 MiB raw and 1.2 MiB gzip. National map SHA-256 unchanged, 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107.
- Dependency checks passed. No dependency, asset, physics subset or map-data changes. The large-engine-chunk Vite warning remains. The release gate rebuilds the exact South package, compares the decoded districts, existing Rapier digest and restored module bytes against Training, and checks locks, fingerprint, notices, offline references and size limits.
- Lossless module dictionary. `tools/south-tokens.js` deterministically chooses up to 127 identifier-byte tokens, escapes high UTF-8 bytes and stores the original size and checksum. The LZMA decoder already present in the standalone page expands the transformed stream; the new bounded decoder restores the exact module before import. Unit tests cover multibyte Arabic/emoji, CRLF, deterministic bytes, malformed/truncated records, duplicate entries, output bombs, invalid codes and checksums. The packed stream has an independent outer checksum; whole-file release hashes remain the security/integrity boundary, not the noncryptographic checksums. No runtime compression, new library or modified JS semantics.
- On the final module, compare `separate(Training).raw[2]` with `packTokens` on the same 1,145,564 module bytes. Tokenization reduces it to 927,929 bytes; pinned lzma1 with level 9, lc 3, pb 0, lp 0, 2 MiB dictionary and niceLen 128 yields 274,204 before vs 267,200 after (7,004 bytes saved before loader/HTML overhead). Twenty Node restores matched original bytes; median 9.56 ms, p95 44.89 ms under concurrent local test load. That CPU diagnostic is not a physical-device startup or memory qualification; restoration temporarily allocates the bounded original module buffer.
- All eight `node tests/packed-browser.js` startup cases passed on Chromium 143.0.7499.0 SwiftShader (GPU=0 and GPU=1; Training and South with native and fallback decoding, no HTTP requests). Exact existing physics digest 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc in every case. Map progress monotonic in all four South cases. Both standalone smoke runs passed. With CHROME set, node tests/map-recovery.js passed six damaged-package recovery scenarios, including an inner token-stream checksum altered while its LZMA data and outer checksums remained valid. Neither broken engine started a canvas or physics; every damaged package returned to playable Training. No hosted CI or publication.

## Previous qualification · 547735c2218fc81f

2026-12-27 · Linux · Node 24.24.0 · build 547735c2218fc81f

- Clean rebuild passed. Exported the staged production sources based on 462a737 with git checkout-index into two empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently in each. Both HTML pages and lebanon.bin matched the working build byte for byte. Only the national browser test was extended afterward; it is not part of either shipped page.
- Both standalone pages within the production budget. Training 1,861,946 raw / 857,917 gzip bytes, SHA-256 5440391f34b3cb87a368eb2b897c311439adc288f9f942ce1c67323160d5a815. South 1,702,720 raw / 1,257,465 gzip bytes, SHA-256 01c0c440909f49c5d7d75ff71bb2720e763ff0f42ee520663c40ae145cd56c28. South leaves 826 bytes before the largest allowed gzip size. The Vite large-engine-chunk warning remains.
- Dependency checks passed. Pinned dependencies, lockfile integrity, notices, embedded physics and map checks, fingerprint, offline references and original package thresholds passed. lebanon.bin is unchanged at 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. All eight `node tests/packed-browser.js` startup cases passed, Training and South with native and fallback decoding on Chromium 143 SwiftShader (GPU=0 and GPU=1), without HTTP requests. All physics digests matched 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc. Both npm run smoke checks passed. No publication or hosted CI.

## Previous qualification · e232c49887160c60

2026-12-27 · Linux · Node 24.24.0 · build e232c49887160c60

- Clean rebuild passed. Exported the staged code based on 631a589 into two empty directories with git checkout-index. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js separately in each. Both offline pages and lebanon.bin matched each other and the final working copy byte for byte.
- Both standalone pages within the production budget. Training 1,861,732 raw / 857,808 gzip bytes, SHA-256 f1c2df0ae2e03ee339a052f4a6ecc86caf9969f8025d5b1027716bc99d07008f. South 1,702,597 raw / 1,257,362 gzip bytes, SHA-256 eeaa22f702bd8ae2bc3a63a726c974a1b33b3fd96e58e83c7f9c5cd9391ea855. South retains 929 bytes of headroom under the original gzip threshold.
- Dependency checks passed. Pinned versions, lockfile integrity, notices, embedded map and engine checks, source fingerprint, no external asset references and package limits all passed. The Vite large-engine-chunk warning remains. lebanon.bin unchanged (2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107). Both npm run smoke runs and all eight node tests/packed-browser.js standalone checks passed on Chromium 143 SwiftShader: Training and South, native and fallback decoders, WebGL 2 and WebGPU, no HTTP requests. All physics digests matched 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc. No deployment or hosted CI.

## Previous qualification · cd0849195504eaf2

2026-12-27 · Linux · Node 24.24.0 · build cd0849195504eaf2

- Clean rebuild passed. Exported the staged tree based on 69c18d1 to two empty directories with git checkout-index. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently, and cmp verified both HTML files plus lebanon.bin byte for byte against the working build.
- Both standalone pages within the production budget. Training 1,861,450 bytes raw / 857,652 gzip, SHA-256 e55e951caf5c93bcb160ff63e8c91d17fa14ca34115ed6403371b34c538afaad. South 1,702,386 bytes raw / 1,257,231 gzip, SHA-256 ce0b00a35105785591bc5c98e32cc501f430f1ee96684a590b246588eb547078. South retains 1,060 bytes before the greatest permitted gzip size.
- Dependency checks passed. The pinned engine and integrity checks, notices, map/physics payload checks and offline references passed. The Vite large engine chunk warning remains. The on-demand national map is unchanged, 2,758,290 bytes, SHA-256 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. On both Chromium SwiftShader paths, node tests/packed-browser.js loaded Training and South with native and fallback decoders using no HTTP requests. All eight physics fingerprints matched 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc. Map progress was monotonic; every scenario started play. npm run smoke passed on both paths. No publication or hosted CI.

## Previous qualification · 3636a6549e6d8199

2026-12-27 · Linux · Node 24.24.0 · build 3636a6549e6d8199

- Clean rebuild passed. From the integrated tree based on 2b98a32, export twice with git checkout-index into empty directories. Run npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js in each. Both HTML files and the national map matched the working build byte for byte in both copies.
- Both standalone pages within the production budget. Each is below 3.5 MiB raw and 1.2 MiB gzip. South has 1,089 bytes to the largest allowed integer gzip size.
- Training 1,861,374 raw / 857,623 gzip. SHA-256 `519852faf47dc5150730193d30f438dca8b7dd367f4dbc8a1b49ebd2ef7205dc`.
- South 1,702,338 raw / 1,257,202 gzip. SHA-256 `07323f72540552be0d247c7bcf042a8dfcc5eb36d7f595a6808e64cec092c21e`.
- Dependency checks passed. The package test runs tests/release.js for pins, lock integrity, embedded notices, offline references, source fingerprint, physics and map payloads. Vite still warns about the large engine chunk.
- The separate on-demand lebanon.bin remains 2,758,290 bytes. SHA-256 `3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107`. Ran node tools/recovery.js pair with the three expected hashes for each version into one private temporary directory. Verified staging of the unmodified 2b98a32 build 74487a0a2e663c42 and the new build. The older pair hashes in Training then South order are `b16bda58facb1a69280fec74350ac7479862cae2e25583dfdec82c4c04aa084e` and `a46fd3115b8cc2509ea03f4b9d3777f10ebee53ae0cb8600b1063a9c49436cc8`.
- With CHROME set to Chromium 143.0.7499.0, node tests/packed-browser.js passed both pages with native and fallback decoding under both SwiftShader backends. With PREVIOUS_DIST set to the 2b98a32 build directory and PAIR_HASHES set to the four HTML hashes in old Training, old South, new Training, new South order, node tests/rollback-both.js passed the damaged archive and database restoration tests. The paired browser drill loaded Training → South → Training on the old, new and then old build. No deployed installation or live profile store was used.

## Earlier South and Training pair

2026-12-27 · Linux · Node 24.24.0 · build ae75096b0d50ea95

- Clean rebuild passed. Exported the staged sources twice with git checkout-index into empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently in both. All four cmp comparisons against the working build passed.
- Both standalone pages within the production budget. Both are strictly below 3.5 MiB raw and 1.2 MiB gzip. The larger gzip leaves 1,921 bytes to the largest allowed integer size.
- Training 1,858,983 raw / 856,671 gzip. SHA-256 `9c25b1ed922927bff041115f5b260b53a1ca5c86fc4fdef90b63d6a688fb2966`.
- South 1,701,245 raw / 1,256,370 gzip. SHA-256 `bda70bcec47d97fdf651abe84dd7683bed25e6abee1b35291b332e1468907c2e`.
- Dependency checks passed. The included tests/release.js covers pins, lock integrity, offline references, vendor notices, build fingerprint, loader, physics, district payload and the rebuilt BRL5 archive. Module ownership is in README.md. With CHROME pointing to Chromium 143.0.7499.0, node tests/packed-browser.js entered both pages with native and fallback decoding on GPU=0 and GPU=1. This was SwiftShader on Linux. Keep physical performance gates separate.

## Previous pair for local rollback

2026-12-27 · Linux · Node 24.24.0 · build cddb242f16c69ecd

- Clean rebuild passed. Exported the staged sources twice with git checkout-index into empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently in both. All four cmp comparisons against the working build passed.
- Both standalone pages within the production budget. Both are strictly below 3.5 MiB raw and 1.2 MiB gzip. The larger gzip leaves 2,311 bytes to the largest allowed integer size.
- Training 1,858,182 raw / 856,256 gzip. SHA-256 `de030359de4a2eef3b812394e5932948ac4ecc489b229a4b44ad931c84e70383`.
- South 1,700,694 raw / 1,255,980 gzip. SHA-256 `84c052ce99c7dce0076abb646caba2874296ecd59b7ee7a58a4fbd7e14a421ef`.
- Dependency checks passed. The included tests/release.js covers pins, lock integrity, offline references, vendor notices, build fingerprint, loader, physics, district payload and the rebuilt BRL5 archive. Module ownership is in README.md. With CHROME pointing to Chromium 143.0.7499.0, node tests/packed-browser.js entered both pages with native and fallback decoding on GPU=0 and GPU=1. This was SwiftShader on Linux. Keep physical performance gates separate.

## Earlier rollback pair · cddb242f16c69ecd

2026-12-27 · Linux · Node 24.24.0 · build fe35535c92c202af

- Clean rebuild passed. Exported the staged sources twice with git checkout-index into empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently in both. All four cmp comparisons against the working build passed.
- Both standalone pages within the production budget. Both are strictly below 3.5 MiB raw and 1.2 MiB gzip. The larger gzip leaves 2,763 bytes to the largest allowed integer size.
- Training 1,856,754 raw / 855,728 gzip. SHA-256 `19d05b877e08016fa46c3bfd4776958713e8cd5e4d9aded7e5bba5bab1353076`.
- South 1,700,134 raw / 1,255,528 gzip. SHA-256 `5c95ac09e4fca0e48e081d3a79d5acea3b04463b793c3668fa7805b121932b0e`.
- Dependency checks passed. The included tests/release.js covers pins, lock integrity, offline references, vendor notices, build fingerprint, loader, physics, district payload and the rebuilt BRL5 archive. Module ownership is in README.md. With CHROME pointing to Chromium 143.0.7499.0, node tests/packed-browser.js entered both pages with native and fallback decoding on GPU=0 and GPU=1. This was SwiftShader on Linux. Keep physical performance gates separate.

## Earlier rollback pair · b0c8ac16a1467ede

2026-12-27 · Linux · Node 24.24.0 · build b0c8ac16a1467ede

- Clean rebuild passed. Exported the staged sources twice with git checkout-index into empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently in both. All four cmp comparisons against the working build passed.
- Both standalone pages within the production budget. Both are strictly below 3.5 MiB raw and 1.2 MiB gzip. The larger gzip leaves 3,302 bytes to the largest allowed integer size.
- Training 1,855,374 raw / 855,166 gzip. SHA-256 `2231ea1247c8a53b7170505a1cc8e277c680217225c932c4b58048164eff07ef`.
- South 1,699,356 raw / 1,254,989 gzip. SHA-256 `3f12945e19b70831911e4c5f93757bcc100615810959d7c82fcccfe8cf8a7b25`.
- Dependency checks passed. The included tests/release.js covers pins, lock integrity, offline references, vendor notices, build fingerprint, loader, physics, district payload and the rebuilt BRL5 archive. Module ownership is in README.md. With CHROME pointing to Chromium 143.0.7499.0, node tests/packed-browser.js entered both pages with native and fallback decoding on GPU=0 and GPU=1. This was SwiftShader on Linux. Keep physical performance gates separate.

## Earlier rollback pair · 7f34b103300311d4

2026-12-27 · Linux · Node 24.24.0 · build 7f34b103300311d4

- Clean rebuild passed. Exported the staged sources twice with git checkout-index into empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js independently in both. All four cmp comparisons against the working build passed.
- Both standalone pages within the production budget. Both are strictly below 3.5 MiB raw and 1.2 MiB gzip. The larger gzip leaves 3,889 bytes to the largest allowed integer size.
- Training 1,853,691 raw / 854,455 gzip. SHA-256 `da7ce95b5733a605e68d4dbb06edb2e8bcf1b8c587b3cab76ccf772d560bd1d3`.
- South 1,698,441 raw / 1,254,402 gzip. SHA-256 `fc9cc545aae1f85e811fe98b203f9049b6e502d00935c5c9f9613a772b4d3ad6`.
- Dependency checks passed. The included tests/release.js covers pins, lock integrity, offline references, vendor notices, build fingerprint, loader, physics, district payload and the rebuilt BRL5 archive. Module ownership is in README.md. With CHROME pointing to Chromium 143.0.7499.0, node tests/packed-browser.js entered both pages with native and fallback decoding on GPU=0 and GPU=1. This was SwiftShader on Linux. Keep physical performance gates separate.

## Earlier rollback pair · 1d84fc3c193a83b8

2026-12-27 · Linux · Node 24.24.0 · build 1d84fc3c193a83b8

- Clean rebuild passed. Exported the staged game sources with git checkout-index into two empty directories. Ran npm ci --no-fund --no-audit, npm run preview:offline and node tests/production-package.js in both. All four cmp comparisons against the working build passed.
- Both standalone pages within the production budget. Raw limit 3.5 MiB and gzip limit 1.2 MiB, strict. South has 4,624 bytes left to the largest permitted compressed size.
- Training 1,851,402 raw / 853,649 gzip. SHA-256 `77146672e569ae2441210cab59c2038b05a095218fe6be71ee38093eaafd32a5`.
- South 1,696,985 raw / 1,253,667 gzip. SHA-256 `c4eac9ae0da44a25412dceeff0683305d62242bbf9ab11f967e92e3060e300d7`.
- Dependency checks passed. The included tests/release.js checked the pins, integrity records, offline references, notices, build fingerprint, exact loader, physics, district payload and rebuilt BRL5 archive. With CHROME set to Chromium 143.0.7499.0, GPU=0 and GPU=1 node tests/packed-browser.js entered play offline on both pages using native and fallback decoding on SwiftShader. Hardware gates remain separate.

## Earlier rollback pair

2026-12-27 · Linux · Node 24.24.0 · build 3305a6bdcce35e19

- Clean rebuild passed. Export the same tracked tree to two empty directories. In each, run npm ci --no-audit --no-fund, npm run preview:offline and node tests/production-package.js. Both clean installs produced byte-identical standalone files, also matching the working build with cmp.
- Dependency checks passed. tests/release.js checked exact direct versions, lockfile integrity metadata, embedded notices, no external asset references and the build fingerprint. README.md documents module ownership. The encoder and browser decoder use lzma1 0.8.0. No Python, external server or downloaded library is required at play time.
- Both standalone pages within the production budget. Both HTML files are strictly smaller than 3.5 MiB raw and 1.2 MiB after Node gzip. South has 3,286 bytes of gzip headroom to the largest permitted integer size. Reopen on drift or a broken offline boot.
- Training 1,849,222 raw / 853,060 gzip. SHA-256 `4c581005fdaa91f61ba1e88ef9b5fbf501475632d19a4a2a28f668e9e5c70e19`.
- South 1,697,392 raw / 1,255,005 gzip. SHA-256 `c10a16b07247f610f0e39e0434851efb9e7329a9afe785d32a57ff7bc83f5a8c`.
- The release test decodes the actual archive, checks district and physics bytes independently, compares the wrapped module against the common Vite output, verifies the exact loader, repacks the entire South page and restores every original map byte. node tests/packed-browser.js passed offline on Chromium 143.0.7499.0 SwiftShader with GPU=0 and GPU=1. Each backend loaded both pages with native and fallback decompression, instantiated the pinned physics digest and entered play. This qualifies packaging only. Hardware performance, supported device matrix and release approval remain separate.

## Earlier result before packing the common module

2026-12-27 · Node 24.24.0 · build dff673de2abbcc3d · reopened

- Clean rebuild passed. Installed pinned dependencies with npm ci --no-fund --no-audit in an independent directory from the tracked tree. Ran npm run preview:offline and node tests/release.js and compared each HTML file with cmp against the working tree output from npm run preview:offline. Both matched. Dependency checks passed. 172 tests passed.
- The browser uses the reduced Rapier module. Source SHA-256 c8cf07035996629dbf6156c82fec836ddc1c6cff78cf6afde726c30585da2bfd, reduced SHA-256 6ed3ca2adc87da84a7711cb59049f83239eb960c34cd01fcbb18a2d04d61d0dc. The build checks both before embedding. tests/release.js checks the decompressed bytes, district and corridor archive, exact packaged road stream and byte-for-byte recovery of the complete original map. SHA-256 for Training is ce4a181b32ab6a29175f6ec05f8cf640d22fa379b1023cf0c48f89f2b2c98371 and South is 628246a50c358fba84a5e6dc475065c99229bba2ed052120aca529779ef90218.
- Production budget failed. Run node tests/production-package.js. Training is 1,846,810 bytes raw and 852,432 gzip. South is 2,646,239 bytes raw and 1,453,504 gzip. Both are under 3.5 MiB raw. South must shed another 195,213 bytes gzip to be strictly below 1.2 MiB. Its 5 MiB development check cannot close Phase 01.
- The local pair command in README.md with these hashes rejected South and left the empty temporary versions directory empty. Synthetic transaction tests check failure cleanup, mixed builds, role reversal and preservation of older versions. A successful paired rollback still requires two qualifying builds.

## Previous training-only verification

2026-12-26 · Node 24.24.0 · build 9ac741396c35df0f

- Clean rebuild passed. Exported the tracked tree to a separate directory without node_modules or dist, installed with npm ci --no-fund --no-audit, refreshed the tracked sources for this build and executed npm run preview:offline and node tests/release.js. Compared the resulting HTML byte for byte with the working tree build using cmp. Files matched.
- Bundle checks passed. npm run check:local passed 114 tests and produced 3,301,146 bytes standalone and 1,163,264 bytes gzip. The embedded build fingerprint matched the source. Runtime notices and embedded references passed. Vite warns about the large combined engine chunk. The single file remains below the standalone target. Actual startup latency remains to be tested on devices.
- Dependency checks passed. Pinned direct versions match the lock. Registry packages include integrity metadata.
- Module boundaries and local development instructions are documented in README.md and PRODUCTION.md. Hosted CI was not run. This evidence covers repository and build tooling only.
