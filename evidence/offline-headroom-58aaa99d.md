# South Lebanon package headroom

2026-12-29. Build `58aaa99d1ca37c0a` from live main `44e872811cffa0cf2de2b0666dae88dbe632f3f1`, with Windows integration ancestor `2b98a322ec24a8b213b3e9b1acf1e61f70517647`.

## Phase 01 · Packaging

The South standalone engine dictionary now uses all 1,275 code points in the existing format. Reverse alphabetical ordering within each code-width tier compressed this module better in local trials. The decoder still bounds the token count and output length and checks the restored module. The new last-code test exercises prefix 127, tail 255, adjacent Unicode and rejection of 1,276 entries.

- Two independent clean offline builds match byte for byte. With Node 24.24.0, run `npm ci --prefer-offline --no-audit --no-fund`, `npm run preview:offline` and `node tests/production-package.js` in two copies. Compare the full dist trees with `diff -qr`.
- Both standalone pages pass original production budgets. South is 1,707,597 raw and 1,257,690 gzip bytes, down 655 raw and 509 gzip bytes from main. The fixed 1,258,291-byte gzip cap now has 601 bytes of headroom. Training is 1,901,430 raw and 871,030 gzip bytes. The optional planner stays at 3,320 gzip bytes.
- Pinned dependency metadata and exact payload reconstruction checks passed. The parent and candidate yield identical engine module, district data and physics bytes when separated from the Training package, and identical embedded South terrain bytes. The release test verifies the packaged South streams reconstruct those exact bytes.
- South SHA-256 `6c54d46da8d94bb4a987b26ff48b372ece14d8fc2c21cf97c98f009374b30936`. Training SHA-256 `74b45e8cf3c9107f3c363fe17e5d618c32e02dd0bc5b630ffa4582ad46ceac29`.

## Local verification

- All 333 Node tests passed. The four dictionary tests also passed with the previous malformed-header fixture retained.
- With Chromium 143.0.7499.0 and SwiftShader, run `CHROME=/path/to/chromium GPU=0 node tests/packed-browser.js` and repeat with `GPU=1` and `VK_ICD_FILENAMES` for SwiftShader. All eight offline boots passed across the Training/South packages, native and fallback decoding and both renderer paths. The pinned embedded physics digest matched on every boot.
- `CHROME=/path/to/chromium node tests/map-recovery.js` recovered from seven cases, including a damaged engine, damaged inner module tokens, truncated maps and raw or legacy checksums. Each case led to playable rooftop training.

- `CHROME=/path/to/chromium node tests/south-browser.js /path/to/parent/Lebanon-South.html` exported all 59,387 road records and 381,250 heights from both builds with the same JSON digest `e8fdec6524df66f9f1435db2dd2cfb9b17a1f5e321098ec854d7b4b30cb1d3b1`. Reviewed both 800×480 Sidon captures for the street, storefront, original character and playable HUD. This is a scoped software visual check.

## Phase 23 · Two-client rooftop rematch

Run `CHROME=/path/to/chromium node tests/multiround.js --jitter` after packaging. A local room ran a full Royale round in two independent browser contexts, with a disconnect on the second client. The second client used deterministic 20–210 ms outgoing poll delays and dropped every eleventh poll. Both clients displayed Victory, kept the same room, entered the rematch and paused normally. The impaired client recorded 60 polls, five dropped, with 30 attempts during the rematch. The initial trial finished the round before the minimum sample and failed its sample assertion. The test now observes at least 30 attempts while both players are in the rematch. The result covers a local software-browser rooftop room. Internet timing and load remain open.

The register remains at 16 verified phases, 13 implemented with acceptance open and one prototype. Physical device qualification remains open and the final release check is blocked.
