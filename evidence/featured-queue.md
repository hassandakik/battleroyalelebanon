# Featured national deployment · supplemental phases 23 and 24

2026-12-28 · Linux / Node 24.24.0 · source base c77d76396c7dba9eae5b14df10853eade7bb8542 · browser build 53bf09b90b8157a0

The public Zaroub game lobby was inspected on 2026-12-28 (the original Netlify address redirects to its Pages address). Its announcements describe shared map rotation, queue improvements, national play, objective modes, final-kill replay, daily progression and combat/audio refinements. These are public announcements, not independently verified capacity results. The following is independent work on this game's existing national map and server. No third-party code, assets, levels, text, music or interface artwork were imported.

## Changes and scope

- Explicit separate featured search resolves the current national starting town on the server from UTC epoch slots (20 minutes each; 27 starts). The lobby receives current/next and a relative remaining time, refreshing while visible. At a boundary the request uses the server's current selection even if the displayed countdown is slightly delayed by transport. Existing rooms and matches retain their initial area. Same area/mode/skill/squad/capacity and existing bans/blocks still govern matching; direct selection can join a compatible waiting room. Missing national data disables the feature; normal search remains available.
- The room status shows the missing minimum players, countdown, preparing state and district capacity unavailability. Leaving below the required number resets readiness immediately even if another participant joins before the next tick. Original manual host launch is retained. No late join to active rounds, changes to authority movement, capacity, bot rules, or collision/graphics assets.
- GET /featured goes through existing Host/Origin validation, emits no account/session data and retains no-store. No new service, purchase, secrets, deployment or hosted checks.

## Reproducible checks

```sh
node --test tests/featured.test.js tests/featured-client.test.js tests/rooms.test.js
npm run check:local
node tests/featured-http.js
node tests/host.js
node tests/production-package.js
node tests/readiness.js
CHROME=/path/to/chromium node tests/featured-browser.js
```

Red: four new server tests failed on the original tree (no schedule method, no invalid feature rejection, no waiting state). Targeted green: 18 tests passed, including all prior room tests, four new server tests, two isolated DOM-controller tests. They cover all 27 starts through cycle rollover, stale client area/clock, mode/skill/squad constraints, invite/manual separation, pinned area, countdown cancellation and capacity. The DOM fixture checks wire action, cross-page URL and session handoff, and manual fallback, not rendering.

Full software suite: `taskset -c 0-2 npm run check:local` passed 284 tests and package release checks. A subsequent wider five-core concurrent rerun reported two native test-file exits (roof.test.js and royale.test.js), with no assertion details; both files passed all 21 checks in isolation. Final retained-source rerun `taskset -c 0-2 node --test --test-concurrency=3 tests/*.test.js` passed 284/284 (84.854 s). No assertions changed to obtain that result; resource contention is suspected, not proven. The initial and final passing summaries and failed attempt are retained in featured-queue-tests.txt.

Real HTTP: actual local() server fake UTC clock only for reproducible schedule, two clients received actual national authority worker snapshots at area 200 after the clock advanced to 201; third client remained in a separate waiting room at 201. Origin mismatch returned 403; wrong method 404; schedule no-store and raw host/profile security/restart/revalidation checks passed. This is not a scale/timing, heterogeneous real browser or internet qualification test.

Original limits on build 53bf09b90b8157a0: both pages passed package verification and two independent offline npm installs + builds + production package checks, six cmp comparisons against the working output. No source data or dependency changes. Training raw 1,877,636, gzip 863,609; South raw 1,701,144, gzip 1,256,023 (2,268 bytes below the 1.2 MiB limit); unchanged national map hash in foundation.md. Vite retains the existing large-chunk warning.

Browser attempt with CHROME=/usr/bin/chromium failed before launch: wrapper could not find /usr/lib/chromium/chromium (exit 127). The dedicated two-context desktop/touch test is provided but unexecuted past startup. Human/device visual review and browser behavior on the new build are pending. Existing acceptance remains 20/30 scoped verified, 9 implemented open, 1 prototype; no new phase acceptance and no regression threshold relaxed. Phase 23 remains open for the existing maximum-human timing/mixed browser and internet gates. Phase 24's historical verified scope remains, while this new optional queue has supplemental software-only evidence.
