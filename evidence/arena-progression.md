# LAST 961 arena progression and objective rounds

2026-12-28 · Linux · Node 24.24.0 · browser build a3a302e37d50dfd2

The candidate includes the Castavo title, intro and release versioning at 847224e. Windows integration 2b98a32 is an ancestor. The local source and test tree exported for both clean builds was 3d0887d30e426e5a8a2e2646443855c3a53c28e8.

## Implemented

- Three daily ranked missions reset at midnight UTC. A 28-day free season uses ranked match XP and awards a 40 XP bonus per completed daily mission. Coast and Dune unlock at 120 and 280 pass XP. Orchard requires 500 pass XP and five wins in the same season. Earned outfits and the selected outfit persist in the profile database. The same transaction settles match credits, daily progress, season progress and unlocks. Local practice and guest rounds remain separate.
- Control uses a fixed rooftop capture point. Circuit rotates it every 20 seconds. A team scores after holding alone for one full second. Either 30 points or the two-minute limit ends the round. Bots contest both modes and the arena and radar mark the active zone. Both modes work offline and over the room server.
- Join live fills balanced bot seats in public unranked team deathmatch, Control and Circuit rooms with more than 20 seconds left. The round and team totals carry over. Rank recipients are determined before play. Current admission scope covers those three team modes. District and Royale admission need separate drop and multiplayer work.
- Rooftop matches of up to 16 players can replay the last elimination from a bounded 3-second pose history and the authoritative final shot. The finished room sends the clip to participating clients until that result is acknowledged. Replay availability is specific to rooftop matches with an elimination. District replay and a reviewed browser sequence remain open.

## Verification

```sh
taskset -c 0-2 node --test --test-concurrency=3 tests/*.test.js
npm run preview:offline
node tests/production-package.js
node tests/arena-features-http.js
node tests/host.js
node tests/featured-http.js
BRL_FAULTS=1 node tests/load.js --clients=100
node tests/readiness.js
CHROME=/path/to/chromium node tests/arena-features-browser.js
```

The final retained source passed all 294 local tests. The tests cover 36 seeded objective rounds, continuous capture and contest resets, actual shot replay, clip acknowledgment and room isolation, late seat and rank eligibility, compact room snapshot delivery after live joining, profile storage, duplicate rank credit, daily and season rollover and permanent unlocks. The HTTP tests cover live players receiving the selected seat in the same running round, block and mode isolation, actual objective scoring, host restart and featured national worker startup. Initial fixture failures were retained. The ranked-room test first placed both accounts on the same team. The block test initially targeted somebody outside the room. Both fixtures were corrected and rerun.

The 100-client arena loopback fault run measured 602 ticks at 19.99 Hz, p95 53.84 ms against the existing <60 ms limit, drift +0.43 ms, 24,050 successful polls, 2,670 deliberate poll omissions and 64 kB/s per client. Reconnect, stale-input and room-isolation checks passed. One maximum arena sample hit 144 ms. Phase 23 still requires stable national-room timing, mixed real-browser endurance and internet qualification.

## Packaging and remaining acceptance

The combined feature and branding trial exceeded the unchanged South gzip cap by 1,062 bytes. BRL6 improves exact junction reuse with 511 prior points and position-aware coding. The encoded South map went from 595,129 to 593,777 bytes. All 1,136,977 decoded bytes match BRL5, SHA-256 bba883f89c20d0c8a8fd413ec4a0a7223c21b2174d8d1e5fb996aaf6d01f3991. Prior BRL3–5 inputs stay readable. The small bounded decoder arrays grow by 21,504 bytes. No terrain, roads or geometry changed.

Both clean installs produced the same HTML files and national data as the working build. The second build was killed during concurrent packaging and passed on an isolated retry. South passed at 1,258,020 bytes gzip (271 bytes of headroom), Training at 866,510 bytes gzip. Two real local package pairs (53bf09b90b8157a0 and a3a302e37d50dfd2) staged through intact checksum checks. A damaged candidate was rejected. An isolated database backup and restore preserved 670 pass XP and the equipped Orchard outfit.

The browser feature, brand intro and lifecycle commands all stopped before launch because /usr/lib/chromium/chromium was absent. The connected command service listed no computers. Browser visuals, physical-device validation, human audio and independent review remain open where required. Package and local-loopback verification leave the register at 20 scoped verified, nine implemented with acceptance open, one prototype. The existing Castavo release configuration is preserved.
