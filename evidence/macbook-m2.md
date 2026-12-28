# MacBook M2: Chrome and Safari

2026-12-28. Apple M2, 8 GB, macOS 27.0.1, Low Power Mode on throughout. Desktop evidence for Phase 02, Phase 04, Phase 05, Phase 24, Phase 26 and Phase 29. It closes none of them: no phone, no thermal reading, no independent review.

Final build `89baef3b38234b19`: 330 of 330 Node tests; Safari lobby, arena and district; Chrome national, South, Downtown (WebGPU), Sidon (WebGL 2), online district, lobby, rooftop round and release checks. Other rows below ran on the preceding candidates of the same day.

## Safari 27.0.1 (WebGPU, High) · `tests/safari.js`

- Lobby at 1280 and 600 px, no overflow or errors. Play to arena menu 0.7 to 0.8 s warm; 8.9 s on the first launch of Safari itself.
- Rooftop round with movement, fire, pause and resume. Downtown drop, landing, key and mouse fire under real pointer lock, Escape.
- One complete 20-player Downtown match to the result screen and a rematch.
- One private room shared by Safari and Chrome: join, chat both ways, live round.
- Safari holds even an empty page at 30 FPS in Low Power Mode. Against that cap: South 29.1 FPS during the drop and 30 on the ground, Tripoli 29.9 and 30. **Uncapped Safari frame rate is not measured.**

## Chrome 158 and 159

- `tests/browser-endurance.js`, WebGL 2, Low, 360x240, build `21716b920004eb1b`: 1,200 s uninterrupted, 59.99 FPS, p95 16.7 ms, one frame over 100 ms (267 ms). Used heap moved between 12 and 37 MB with collections returning to 12 to 18 MB; listeners 155 at both ends. Small viewport: not a High quality or thermal result.
- `tests/frame-pace.js`, 1440x900 at DPR 2, WebGL 2, Downtown ground: High 49.6 FPS, p95 33.4 ms; Medium 60 FPS, p95 16.8 ms. High misses the 58 FPS target on this path.
- First Downtown match, WebGPU: frames of 833 and 384 ms while shaders compiled. After `rehearse()` no frame over 60 ms. WebGL 2 keeps one 100 ms frame and stalls the menu for 450 ms once.

## Remaining

Physical iPhone and Android, real microphone, thermal reading, independent security review and any public room server. South package is 1,258,250 of 1,258,291 bytes: 41 bytes left.
