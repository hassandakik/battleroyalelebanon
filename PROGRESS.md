# Progress register

Working checkpoint for resuming after an interruption. ROADMAP.md and acceptance.json stay authoritative for phase status. A row says "passed" only when the command ran and exited 0 on the named machine.

## How to resume on the MacBook

- Apple M2, 8 GB, macOS. Node 24 through nvm (`nvm use 24`; the machine default stays 20). `CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"`.
- Browser suites on the real GPU: `node --import ./tests/hardware.js tests/<suite>.js`. macOS Chrome ignores `--disable-webgpu`, so the preload selects the requested backend and refuses software rendering.
- New visitor check, local or live: `URL=https://battleroyalelebanon.pages.dev/ node tests/visitor.js`.
- Never put a CI skip marker in a commit that reaches main: Cloudflare then leaves the public site stale.

## Fixed

| Date | Problem | Resolution |
|---|---|---|
| 2026-12-28 | Public game (build a3a302e37d50dfd2) stopped at boot in every fresh browser: two elements shared `id="outfit"` | Fixed in 8674bcd but not deployed because of its skip marker. Regression test in tests/markup.test.js |
| 2026-12-28 | brand-intro suite clicked after the 2.4 s ident ended on fast hardware | Test freezes the ident while sending input |
| 2026-12-28 | arena-features suite matched two account summaries | Uses the account summary id |

## Hardware browser results · Chrome 158, Apple M2 (Metal)

| Suite | WebGL 2 | WebGPU |
|---|---|---|
| tests/browser.js (smoke) | passed | passed |
| tests/brand-intro.js | passed | not run |
| tests/battle.js (offline round, audio, practice record) | passed | passed |
| tests/battle.js --rooms (two clients, voice, reconnect, reports) | not run | not run |
| tests/arena-features-browser.js | passed | not run |
| tests/district-battle.js, Downtown | passed | pending |
| tests/play.js (training) | passed | pending |
| tests/lobby-browser.js | no 3D on lobby; passed | – |
| tests/visitor.js (new visitor, desktop and phone layout) | – | passed |

## Next

1. Finish the remaining hardware suites and fix failures (tests/touch-layout.js failed on first run, not yet diagnosed).
2. Frame time, memory and load time on the M2.
3. Safari: needs "Allow remote automation" enabled by the owner.
4. Public multiplayer needs a hosted room server and the owner's approval. Pages is static.
