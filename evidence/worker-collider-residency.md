# District collider refresh and terrain replay

2026-12-29. Started from live main `9ca2b93063bf135b04e80c9a12fbaea26548f3ac` with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Phase 23 remains implemented with acceptance open.

## Eliminated players and other collision worlds

Each active district player has a private physics world. After elimination, movement and actions already stop, but that world continued checking doors and synchronizing shared vehicle colliders each server tick. The district worker now skips those refreshes for eliminated players. It continues acknowledging queued commands and publishing the last position; living players and their colliders keep their normal update path.

Run `node --test tests/worker-workload.test.js`. The parent refreshed three door groups after one of three players was eliminated. The candidate refreshes two, with vehicle updates dropping from three to two fleets in that fixture. The defeated player acknowledges order 6, retains the same position and has no vehicle seat. The replay profiling test also checks one create and one remove operation in each of the three collider categories.

## Replay and residency diagnosis

Use the pinned packages and Node 24.24.0. Decompress the tracked capture with `xz -dc evidence/baalbek-generated-replay.json.xz > /tmp/baalbek.json` and run `node tests/replay-room.js /tmp/baalbek.json`. The candidate matched all 1,206 snapshot digests. The separate 903-tick area 212 capture from the prior run also matched every digest. To generate another trace, run `AREA=212 DURATION=45 BRL_REPLAY_FILE=/tmp/area212.json node tests/national-room-load.js`. Add `BRL_REPLAY_DETAIL=1` to the replay command to classify collider calls by terrain geometry, roofs and other solids using the existing vertex buffers. The classification is replay-only and materializes the lazy terrain vertex buffers before timing. The measured creation calls therefore include Rapier mesh construction even with those height buffers already available.

The new detailed run of the same 903-tick command stream found the following samples. Timing varies across runs.

| Tick | Residency wall time | Terrain collider creation | Roof creation | Other solid creation |
| ---: | ---: | ---: | ---: | ---: |
| 714 | 30.59 ms | 29.66 ms, 3 calls | 0.44 ms, 4 calls | 0.05 ms, 5 calls |
| 313 | 10.74 ms | 10.62 ms, 2 calls | 0 calls | 0 calls |
| 701 | 15.70 ms | 15.50 ms, 3 calls | 0 calls | 0.03 ms, 4 calls |

These samples place the recurring residency cost in creating Rapier terrain meshes. The samples come from intrusive replay measurements. Terrain geometry, collider order, residency radius and clock gates are the same. Next test a terrain-cooking strategy against exact contact, frame and memory budgets before changing the terrain on the live match path.

## Local build verification

Build `56effbd9e994fdc2` passed all 338 Node tests and the release-payload check via `npm run check:local`. Both standalone package limits passed. Training is 871,129 gzip bytes and South is 1,257,828 gzip bytes, leaving 463 bytes below the South cap. Nine output artifacts match build `8ca7f4b486cfe72d` after substituting the build fingerprint in the four HTML files. The build reused the existing pinned dependency installation.

Run `AREA=212 DURATION=30 JITTER=1 CHROME=/path/to/chromium OUT=/path/to/captures node tests/national-browser-load.js` with the packaged build. Two Chromium 143.0.7499.0 software WebGL 2 clients and six scripted clients played with 32 bots on the national map. Both browsers landed and sent active commands in 267 and 270 measured polls. The impaired client had 269 attempts with 24 intentional drops. Hub p95 was 51.69 ms, worker p95 52.89 ms with 602 contiguous intervals and +0.98 ms drift. The 1,848 sampled scripted replies averaged 31.90 kB/s per scripted client. Reviewed the 480×320 landing capture: the operator, radar, ring timer, squad health and touch controls were visible. The software viewport is supplemental. The physical-device and internet-scale gates remain open.

The separate `AREA=212 DURATION=45 node tests/national-room-load.js` run passed with 16 scripted clients and 24 bots. All sixteen landed. There were 900 contiguous worker intervals, 52.95 ms p95, +1.04 ms drift, no final worker debt, and 7,384 response samples averaging 28.34 kB/s per client. The longest live interval was 80.89 ms, at worker tick 714. No before-and-after room-speed claim is made from these samples.
