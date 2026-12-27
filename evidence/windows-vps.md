# Windows VPS qualification, 27 December 2026

The delivered Windows build is [d3f3a5fe6c786488](#windows-build-d3f3a5fe6c786488). The first sections retain measurements from the earlier build for comparison. No hardware qualification is claimed.

## Earlier candidate 288d34f79e2841bd

Scope is local software testing from main 293c19836850e699b36ac19bd9ead83dba29869a. The candidate reports build 288d34f79e2841bd. This ID fingerprints the browser inputs, including both maps. The server and tests are identified by the accompanying source patch. The previous Windows build was 3366eb76f053abbd. Windows Git line endings affect this source fingerprint. Use the delivered HTML hashes to identify the tested bytes.

## Phase 01

Clean rebuild passed. Node 24.24.0, npm 11.6.2 and package-lock.json. Two directories with separate npm ci installations (second using npm's offline cache) and npm run check:local produced identical SHA-256 values. Dependency checks passed. Both standalone pages within the production budget. node tests/production-package.js checked notices, packaging, compression, embedded engine, districts and map restoration.

| Standalone | Bytes | Gzip | SHA-256 |
|---|---:|---:|---|
| Training | 1855143 | 854880 | 875c6c579737b646e9129c5f30e7f2f8e5efa583a6431b8a914e1599103eb417 |
| South | 1699239 | 1254703 | 452edc93bad96a9c506276080cfeb61bc17efc1f3a8ee28fc95d4a71b2f55b16 |

The additional 2,758,290 byte national data file is served over HTTP on selection. Its SHA-256 is 3b900b23c78a1a24f9eeab3e7ea1cb86672c931b746c7d2b86ae302cbb198107. Neither standalone contains the national file.

## L5 and multiplayer

The second installation passed 183 tests without skips. All 27 connected national starts completed seeded 40-player battles with a winner, 24 parked vehicles and at least 240 loot items. National town boundaries passed the terrain checks. A sampled route between Tripoli, Bsharri, Baalbek, Zahle, Downtown, Sidon, Tyre and Naqoura and back used teleports, 14 origin shifts and at most 15 surrounding chunks. The route checks ground, nearest town and collider residency at stops. It does not show uninterrupted driving on every road. Tripoli and Baalbek passed the client prediction comparison. South retained 6,570,168 bytes for 333,496 ordered entries in node --expose-gc tests/region-memory.js. node tests/region-cost.js reproduced 33,702 boxes.

## Phase 23 timing and Phase 28 defensive tests

Windows VPS with two logical processors and about 6 GiB RAM. Tests use actual loopback HTTP sessions in the rooftop FFA mode. District matches are separate. The first run failed at 8, 16 and 32 clients with p95 intervals 63.34, 63.14 and 61.99 ms. Windows now wakes early and yields through setImmediate in the last timer quantum while a room exists. This trades CPU time for precision. The 60 ms p95 and 50 ms absolute drift limits remain unchanged. The ordinary rerun was isolated. Other work overlapped some fault rows. Maximums include real outliers.

| Clients | Ordinary p95 ms | Fault p95 ms | Ordinary max ms | Fault max ms | Ordinary / fault kB/s per client |
|---:|---:|---:|---:|---:|---:|
| 8 | 50.10 | 51.11 | 76 | 298 | 9 / 9 |
| 16 | 50.10 | 50.18 | 159 | 231 | 15 / 15 |
| 32 | 50.12 | 54.84 | 99 | 214 | 25 / 24 |
| 50 | 50.12 | 50.62 | 57 | 183 | 36 / 37 |
| 100 | 50.14 | 52.64 | 56 | 207 | 69 / 67 |

Run node tests/load.js twice, first with BRL_FAULTS unset and then with BRL_FAULTS=1. Each row runs for 30 seconds. Repeat with BRL_FAULTS=1 and --endurance for 120 seconds at 100 clients. That run achieved 20 Hz with 2,402 ticks, p95 50.16 ms, maximum 150 ms, −32.29 ms drift, 101,419 responses, 11,261 skipped polls, a resumed identity and 25 delayed command and room isolation checks. Application-level loss and delay do not establish WAN performance.

node tests/clock.js recovered a forced stall. node tests/network.js recovered an interrupted sequence and checked that a late command could not steer earlier ticks. node tests/host.js exercised a killed and restarted server with a temporary profile, expired sessions, origin checks, request limits and replay rejection. The unit suite includes ranking access, room ownership, forged movement rejection, authentication, sanctions, restart persistence and forced settlement failure. Independent review remains required.

## Phases 02, 04–07 and 29

Windows Basic and Remote Display adapters. Chromium 145.0.7632.6 reported Microsoft Basic Render Driver and ANGLE SwiftShader. WebGPU adapter requests failed, including explicit fallback requests. GPU=1 smoke fell back to WebGL and failed the WebGPU assertion. Firefox 146.0.1 reported a WebGPU blocklist error. No physical GPU pass.

node tests/browser-endurance.js ran Low, noon, 360 × 240, WebGL 2 for 1,202.14 seconds. It reported 15.77 FPS, p95 83.3 ms, maximum 233.4 ms and 41 frames above 100 ms. No page errors or crashes. Across 41 samples, used JS heap ranged from 11,206,468 to 14,032,200 bytes. Backing storage ranged from 13,450,660 to 13,994,711 bytes. Listeners stayed at 145. Other processes competed for memory. This measures a stationary training scene and sampled V8 memory only. Device frame, thermal, total memory, GPU allocation and mobile gates remain open.

## Integrated candidate f00a9c7fed2c6fe6

Hourly development advanced from 293c198 to 3d1a56f. Applied the VPS changes to that commit in an isolated checkout. No shared branch, scheduled prompt or external service was modified. Earlier observations in this report apply to the build named there. Linux WebGPU results in older reports do not establish Windows WebGPU support.

### Map, graphics and controls

The integrated run of npm run check:local passed 185 tests, with no skips. Training was 1,856,822 bytes (855,518 gzip) and South 1,700,177 bytes (1,255,334 gzip). The separate national map is unchanged. The geography chapter identifies its inputs. node tests/sea-allocation.js measured 12,320 bytes for the initial and Low mesh and 1,634,336 bytes for detailed waves. The software WebGL 2 pass at 800 × 480 reported the following short samples. Each measures eight intervals. They are unsuitable for device qualification.

| Scene | ms/frame |
|---|---:|
| High, sunset, clear | 285.4 |
| Medium, noon, rain | 320.8 |
| Low, night, fog | 179.2 |
| Low, sunset, clear | 179.2 |

The rain image shows wet paving and visible targets behind cover. The near supply box and targets remain readable against the low sunset sky. The national atlas selection landed in Tripoli at 34.4363 / 35.8382. The browser check counted zero national requests before selecting a start, one at Tripoli and one additional request for Baalbek. It observed 40 alive during descent and returned to Training from deliberately truncated input. node tests/field-layout.js passed all 432 layouts. These are emulated viewports.

### Worker failure and recovery

A new regression terminates a real Tripoli match worker after it has delivered a playable snapshot. The previous hub still listed the dead room after advancing the clock. It now releases the room on the next tick without settlement. Both existing sessions successfully create or join another match. A real worker test and six failure and credit tests passed. One initial run during memory pressure terminated in a native V8 check. It did not recur in the isolated run or the merged suite. The stale-room assertion did reproduce separately and was corrected. A killed worker is distinct from a full server restart, which invalidates sessions. Account data persists on disk.

### Reproduction on Windows

Use Node 24, npm ci and npm run preview:offline. Set CHROME to the local Playwright chromium_headless_shell-1208 executable for the lightweight browser checks. Set OUT to a writable result directory. Use tools/windows-browser.ps1 -Test travel or replace travel with another test basename. The launcher checks its own browser child processes and reduces an AboveNormal GPU process to BelowNormal. The default checks use GPU=0. GPU=1 requests WebGPU and must fail if the expected renderer is absent.

On this two-processor VPS, the software GPU child ran at AboveNormal and consumed 489.7 CPU seconds in under five minutes. It delayed browser actions and competing local processes. The initial full Chromium travel, combat and online tests timed out. The first headless-shell travel and play tests also timed out. The same renderer with reduced scheduling priority completed the district invite, squad drop, shot, ping, pause and exit. The first national rerun reached a shot but timed out looking for the guest notification while the guest took fire. An observer now starts before the keypress and still requires the guest to receive the actual notification within ten seconds. These issues are recorded separately from hardware gates.

### Phase 01 repeat build and Phase 30 local recovery

Clean rebuild passed. Dependency checks passed. Both standalone pages within the production budget. A separate npm ci --offline installation from the locked cache, npm run preview:offline and node tests/production-package.js agreed on build f00a9c7fed2c6fe6. SHA-256 values for Training and South respectively follow.

- 48543cc232b72718915c48603924a2c5cfd88598bde6ad3387cc12fa98da4b7b
- 772b0131fb1fcf5117d4d87ed4b5660528aac302c2d8d748cae3421a1bfe5dd1

The national file was identical to public/lebanon.bin. The three-file staging option checks trusted hashes before installing into a new directory. Temporary tests rejected incomplete, reversed and mixed versions, a missing or altered national file, extra runtime files and a changed manifest. node tests/rollback.js exercised 288d34f79e2841bd → f00a9c7fed2c6fe6 → 288d34f79e2841bd and restored a profile with 123 XP without overwriting an existing database. The local launcher verified the runtime inventory and started on 127.0.0.1 only. Its health, Tripoli route and national index returned HTTP 200. This was an isolated smoke test using a temporary profile directory. The test stopped the server. An adjacent checksum cannot establish publisher identity. Keep a trusted hash separately.

### Phases 02, 04–07, 16 and L5

WebGL fallback, unsupported startup, forced context loss, a restart with voice off and 20 lifecycle iterations passed. Native and fallback offline decoding, five damaged asset paths and the source download were checked separately. Low startup time to Start for South was 1939, 1896 and 1923 ms. Post-collection backing storage was 28,624,304 bytes. Sampling gaps reached 1831 ms, so the samples cannot give a reliable peak. The South road index retained 7,383,318 bytes and reproduced the expected ordered digest. The route showed 16 tiles at the sampled stops and the South collision digest matched all 33,702 boxes.

The terrain coverage diagnostic (node --expose-gc tests/national-coverage.js) reached every national start by four-way flood fill, with 1,106,143 cells covering about 10,194 square kilometres of the raster mask. National data retained about 36.1 MB after collection on Node. Of 74,589 measured major road segments at least eight metres long, 27 exceeded a 0.55 rise/run ratio, under the existing one percent test limit. There are 719,754 road segments in total. The mask is approximate. This check does not guarantee every route is traversable.

Reviewed the Low and High coastal descent, Night with and without ambient occlusion, the fog lane, boot contacts and the sunset edge. The sea highlights and lane lights remain visible in the selected frames. The lighting restoration, street markings, contact, operator, motion, deck and shore checks passed. The incline case uses AREA=14 and sampled a 12.52° slope. Its initial invocation with no district had no slope fixture. The command now selects district 14 by default for this option. Two complete weather cycles ended near noon with nine textures and 19 geometries. No physical thermal or frame qualification is implied.

### Phases 23–28

Seven two-context matches completed in the local browser tests, covering FFA, team deathmatch, solo, duo and squads of three to five. A 3.8 second interruption retained room identity and returned with voice off. The signed-in standings survived guest switch and reload. The Sidon invite test joined from another town, landed, fired, pinged, paused and left. Two local practice tabs recorded 20 unique awards and 1,700 XP. Aborting a transaction left persistent storage unchanged. Stereo signal, reload, pause, practice persistence and mute paths passed. Installed TTS voices were English only. Local Lebanese speech quality requires a listening test on a machine with ar-LB. The server worker recovery regression passed five additional real termination and restart trials. No external traffic or public matchmaking was used for these tests.

### Integrated timing and physics

The Windows schedule passed the ordinary and fault matrices with the original 60 ms p95 and 50 ms drift limits. These are HTTP clients on loopback. The 30-second trials used the same five sizes in each run.

| Clients | Ordinary p95 ms | Fault p95 ms | Ordinary max ms | Fault max ms | Ordinary / fault kB/s per client |
|---:|---:|---:|---:|---:|---:|
| 8 | 50.06 | 50.14 | 55 | 78 | 10 / 9 |
| 16 | 50.07 | 50.14 | 56 | 55 | 15 / 15 |
| 32 | 50.10 | 50.13 | 56 | 52 | 25 / 25 |
| 50 | 50.13 | 50.16 | 57 | 56 | 36 / 37 |
| 100 | 50.14 | 50.20 | 62 | 61 | 69 / 69 |

The 120-second injected-fault repeat at 100 clients delivered 103,683 responses, skipped 11,514 polls and passed 25 delayed-command and 25 room isolation checks. It resumed one identity, advanced 2,403 ticks at 20 Hz and measured p95 50.14 ms, max 62 ms, 0.23 ms drift and 68 kB/s per client. Separately, a forced stall reached 327.35 ms with final drift 1.06 ms. The full server restart test passed login after restart, replay rejection, session expiry, origin checks and UTF-8 request limits.

The packaged physics comparison matched 169,200 ticks. Both engines completed two 72,000-tick soaks each. The browser physics module passed 186 tests, including the new runtime inventory regression, with no failures or skips.
## Windows build d3f3a5fe6c786488

The final local branch merges d9369f17db49a57cf325a78fd39a1100275c7a21 from the hourly developer. It preserves the shoreline, early elimination, spectator and HUD changes, plus the national map, local server and measurement fixes. This is the frozen candidate. No remote write was used.

### Phase 01 and Phase 30

Clean rebuild passed. Dependency checks passed. Both standalone pages within the production budget. The main checkout and a second fresh npm ci --offline tree produced matching files with Node 24.24.0 and npm 11.6.2. Both passed node tests/production-package.js. The national map matched the earlier digest.

| Page | Bytes | Gzip | SHA-256 |
|---|---:|---:|---|
| Training | 1858304 | 856116 | 425665031049627fda50e4f3ebaeab014d399b48af8d9302e9265089d9055203 |
| South | 1700945 | 1255879 | d71a2947a050131ee002e410dcedf4ff85c173ec1e822b8d9991a3c5cef9ba80 |

The extracted Windows ZIP verified against inventory digest 214f86f301405f82dcb1b3c66272523899aa9ffda4dd2e7f8b159270cf33e9c6. Play Lebanon.cmd ran with an isolated LOCALAPPDATA, returning HTTP 200 on health, Tripoli and lebanon.bin. The test stopped the server and exercised backup and restore on its disposable profile.

### L5 and Phase 16

In the merged code, the latest South coastal taper assumed the map started at 33.61° N. National starts at 34.72° N. The code now projects the original cutoff into each grid so that the beach taper reaches Sidon, Tyre and Naqoura on both. The new regression checks those towns, the border and the shared latitude.

Run node --expose-gc tests/national-route.js. A four-neighbour traversal of land cells from Tripoli visited all 27 starts and returned. It moved a Rapier probe above the terrain in smaller increments along the route, checked world coordinates after origin changes, cast downward and verified the expected town on arrival. Over 794,210 m, 16,587 probes and 115 origin changes, the peak was 24 streamed physics tiles and 16 surrounding scenery chunks. No missing collision at those probes. Node resident memory grew from 226 MB to 566 MB after visiting all the towns. The game retains visited town state. Heap used went from 25.1 MB to 48.0 MB. The test stubs the canvas and cannot measure video memory. It does not simulate driving through obstacles.

The district invite from Baalbek into Tripoli passed on c2f8782612bbf1a2 before the coastal latitude correction. The host fired and pinged, the guest saw “P1 marked a spot”, paused, returned and left. The host continued. Two previous trials on f00a9c7fed2c6fe6 failed on a missed notification and early elimination under load. A separate South invite and four-person squad drop passed. These were local browser contexts.

### Phase 29 regression

After the first 20-minute stationary run, the script was extended to collect the game's own Device test exports. To repeat the stationary version use --stationary. On f00a9c7fed2c6fe6 the changing weather route completed 1,200.06 measured seconds at 15.36 FPS with p95 83.4 ms, max 450 ms and 186 stalls over 100 ms. All 243 resource samples had zero draw calls and triangles. The subsequent weather test overlapped other jobs and also missed checkpoints, including a 17-second stall. Discard these exports for qualification.

The standalone renderer has its own animation loop. Three.js reset frame statistics before the next checkpoint. tests/device-counters.js reproduced the fault at 0, 5 and 10 seconds on the old build. The fix turns off automatic reset and clears counters immediately before each scene submission. It preserves the last completed frame between submissions. The first corrected attempt had a startup timeout under contention. On retry, build 6142ef0f79a5ffbb recorded 16 draws and 16,047 triangles on the first frame and 16 draws and 30,739 triangles at ten seconds.
### Phases 02, 04–07 and 29 on the final candidate

Windows Chromium headless shell 145.0.7632.6, SwiftShader WebGL 2. On build d3f3a5fe6c786488 the lifecycle script completed 20 passes, three emulated touches, partial export and unsupported startup. Context loss reached recovery. Reload returned to a battle with microphone off. Switching High and Medium back to Low worked. At 800 × 480 short samples were 318.7 ms/frame on High sunset, 306.2 on Medium rain, 195.8 on Low night fog and 200.0 on Low sunset. In the reviewed images the cover, targets and supply prompt remained distinguishable. National selection, free travel startup, battle descent and damaged map recovery passed. Native and fallback offline decoding agreed.

Run node tests/browser-endurance.js with CHROME and OUT as above. The default script downloads both unmodified reports. The following table uses the game clock after warmup. The viewport was 360 × 240 at pixel ratio 1, Low, R8, with AO and shadows selected. Low reduces effects. These measurements do not certify a phone.

| Stage | Seconds | Frames | FPS | p95 ms | Maximum ms | Frames above 100 ms |
|---|---:|---:|---:|---:|---:|---:|
| Clear | 120.03 | 1596 | 13.30 | 100.1 | 416.6 | 88 |
| Rain | 120.04 | 1622 | 13.51 | 100.0 | 166.8 | 77 |
| Fog | 120.03 | 1609 | 13.41 | 116.6 | 216.6 | 105 |
| Changing | 1200.06 | 15679 | 13.07 | 116.6 | 833.2 | 1118 |

All 81 weather and 243 endurance resource records passed the structure and timing checks. **Every stage missed both physical performance budgets and the stall limit on this software renderer.** Running tools/device-review.js with the mobile and capable thresholds produces those failures. The browser test checks valid capture and failed on the earlier zero counters. Its zero exit on the corrected build says nothing about meeting a frame budget.

No crash or page errors. In 41 browser samples, JS heap used ranged from 10,869,372 to 14,289,236 bytes. Backing storage ranged from 13,224,786 to 13,227,760 bytes. The event listener count held at 145. Each of the 243 endurance checkpoints reported nine textures, 15–17 geometries, 9–17 draws and 16,047–30,739 triangles. These samples exclude physical GPU memory and external thermal readings.

### Phase 23, 24, 25 and 28 retests

The two-context rooms test verified friendship, consent, chat, two-way synthetic RTP, track shutdown, opt-out, denial, offline recovery without automatic microphone restart, reporting, a visible combat feed ping, removal and leaving. A prior run missed the transient ping. The test now observes the feed before the action and requires the actual text. The travel and play retries passed the shop, source export, firing, reload, crouch, first person, throttle, braking, seat, exit and engine sound checks.

The first Windows mixed trial used tools/windows-mixed.ps1, with two browser contexts playing against one loopback server and HTTP traffic on another. The first suite played FFA, team deathmatch and duo, then the second played solo and squads of three to five. Both browser suites passed. Without CPU separation, HTTP p95 intervals at 8, 16, 32, 50 and 100 were 50.27, 50.52, 52.44, 53.40 and 50.74 ms. At 16 the final drift of 219.31 ms exceeded the 50 ms limit. The simultaneous 100-client endurance run recorded p95 60.34 ms and a 507 ms maximum, failing the 60 ms p95 requirement. Retain these failures alongside the isolated results. There are only two logical CPUs for rendering, server and HTTP clients. The Linux three-way taskset setup cannot run here.
### Final local checks and remaining review

Both normal and reduced physics suites passed all 190 tests without skips. The packaged engine matched the ordinary one for 169,200 ticks. Both ran two 72,000-tick soaks. The final national two-browser invite passed again on d3f3a5fe6c786488. All 432 emulated layouts passed, as did survivor switching and restart. In the reviewed Tyre and Naqoura frames the beach and water were visible. The 6,144 m wave shift comparison found zero changed pixels over tolerance at both locations on Low and High. The parachute screenshot showed the survivor and full canopy with an unobstructed view.

To repeat the visual texture diagnostic run node tests/render-matrix.js --lights --bc-review on GPU=0. The test produced 699,064 encoded bytes across 11 BC4 levels, decoded the base on the CPU and let WebGL regenerate its mips. The mean RGB difference in the rendered 480 × 300 comparison was 0.000111 levels with a peak of one. Native BC4 texture sampling is still open. Earlier measurements for the same texture code found 4,565,673 R8 versus 3,866,636 BC4 payload bytes including shared layers. These are byte counts before driver allocation overhead. Neither Windows WebGPU request reached the required renderer on the final build.

Training and South rollback checked f00a9c7fed2c6fe6 → d3f3a5fe6c786488 → f00a9c7fed2c6fe6. All three visits completed the Training, South, Training path. Damaged archives were rejected, the test database was restored with 123 XP and the original was preserved. The fresh launcher snapshot and restored database had identical SHA-256 values.

With tools/windows-mixed.ps1 -SeparateCpus, the HTTP driver used CPU 0 and the browser driver CPU 1. At 8, 16, 32, 50 and 100 clients the p95 intervals were 50.07, 50.11, 50.06, 50.09 and 50.09 ms. Peak absolute drift was 2.36 ms. Both browser suites passed. The first 120-second HTTP result was lost at IPC shutdown. Node reported an unsettled await at the final message. The load worker now keeps the channel open until the driver has consumed the trace. The driver asserts receipt before disconnecting and reports a premature worker exit. This change only affects test instrumentation.
The separated repeat with -EnduranceOnly passed the HTTP and four browser match cases. In 120 seconds at 100 clients the driver received 98,360 responses, skipped 10,928 polls and observed 2,402 ticks, 20 Hz, p95 50.05 ms, max 69 ms, −3 ms drift and 66 kB/s per client. CPU assignment is limited to the test processes. Running a server alongside a saturated unpinned software renderer remains a risk.

The application test evidence is frozen at d3f3a5fe6c786488. A separate local merge of hourly commit 0c5e730 produced 026a399f51142777. Its npm ci --offline, package limits, readiness consistency, 190 tests, rear vehicle geometry, spectating and paused squad scenarios passed. The 20-minute timing report and full matrices do not apply to that separate merge. Neither candidate was published.
