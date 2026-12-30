# Reuse roof and street texture coordinates

Reference `82afcb4411f8d65ef218fc45eca9016aaf63bd3f` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. Each interpolated noise octave now computes the wrapped source indices and weight once for each coordinate and reuses them along both axes. At 1,024 × 1,024 the two index arrays and weight array take 16 KiB of temporary CPU storage. The eight interpolated octaves use 8,192 coordinate calculations instead of 8,396,800. The finest octave still adds the original rounded samples directly.

## CPU measurements and texture parity

Node 24.24.0 on the local host. Each workload used six warm-up pairs and 15 measured pairs. Parent and candidate order alternated, with byte comparisons outside the timed section. These are CPU-side texture preparation timings, excluding texture upload and frame drawing.

| Texture | Parent median wall | Candidate median wall | Parent median thread CPU | Candidate median thread CPU |
| --- | ---: | ---: | ---: | ---: |
| 1,024² deck with albedo, roughness and height | 109.493 ms | 94.777 ms | 107.792 ms | 94.139 ms |
| 256² street height | 4.569 ms | 3.989 ms | 4.000 ms | 4.000 ms |

The threaded CPU timer did not separate the street results at its observed resolution. Packed albedo, roughness and height were byte-identical over all 22 combinations of width and height-only mode. The comparisons included widths 2, 4, 16, 17, 63, 64, 128, 192, 256, 512 and 1,024. The roof benchmark separately verified all 11 compressed BC4 levels. The deck payload with mips remains 4,565,673 bytes with R8 height and 3,866,636 bytes with BC4 height. Driver allocations require physical measurement.

## Offline packages

Build `d6f3e2a450b9bf2c` passed the original 3.5 MiB raw and 1.2 MiB gzip caps, notices and exact payload reconstruction. A second source export with a lockfile-matched dependency tree copied from a prior clean install reproduced the full `dist` directory byte for byte.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,899,011 | 865,532 | `31c391885338fd02efe9bed9d631532380f6526440f9c9ab40c2763d80016dff` |
| South | 1,700,255 | 1,249,461 | `dca6c35f229d0acc6407f14bb86c34032b9b063928b4dbe4d7413410c5fb874a` |

South has 8,830 gzip bytes of available space under the cap.

## Software browser checks

All 64 parent/candidate PNG pairs matched in Chromium 143.0.7499.0 using SwiftShader. Each backend rendered 22 rooftop views and 10 Downtown pavement views. Reviewed the WebGPU BC4 deck, WebGL 2 CPU-decoded BC4 deck, night guide lights and wet pavement. The texture tests passed for both R8 and BC4 paths. Training and South reached play offline on software WebGL 2 and WebGPU with both native and fallback decoding.

For the visual comparison, run the following commands on both checkouts with separate `OUT` directories. Compare corresponding roof and street trees with `diff -qr`.

```sh
OUT="$OUT/roof" GPU=0 node tests/render-matrix.js --lights --bc-review
OUT="$OUT/roof" GPU=1 node tests/render-matrix.js --lights
OUT="$OUT/street" GPU=0 node tests/render-matrix.js --wet-pavement
OUT="$OUT/street" GPU=1 node tests/render-matrix.js --wet-pavement
```

## Reproduce

With pinned dependencies available in each checkout, copy the parent's `src/surfaces.js` to `src/surfaces.mjs` and `src/compress.js` to `src/compress.mjs` beside their sibling imports. Run from the candidate checkout.

```sh
node tests/roof-bench.js ../aggregate-parent/src
npm run preview:offline
node tests/production-package.js
node tests/release.js
node --test --test-concurrency=2 tests/*.test.js
npm run soak
# Set CHROME to local Chromium and VK_ICD_FILENAMES to its SwiftShader ICD.
GPU=0 node tests/packed-browser.js
GPU=1 node tests/packed-browser.js
```

To reproduce the paired medians against the parent checkout, run this through `node --input-type=module` in the candidate root.

```js
import assert from 'node:assert/strict'
import {aggregate as before} from '../aggregate-parent/src/surfaces.js'
import {aggregate as after} from './src/surfaces.js'
const bytes=({packed,bump})=>[packed?.image.data,bump.image.data]
const dispose=({packed,bump})=>{packed?.dispose();bump.dispose()}
for(const [n,only] of [[1024,false],[256,true]]){
 const reference=before(n,only),times=[[],[]]
 for(let i=0;i<21;i++)for(const j of i%2?[1,0]:[0,1]){
   const cpu=process.threadCpuUsage(),start=performance.now()
   const maps=[before,after][j](n,only),wall=performance.now()-start
   const {user,system}=process.threadCpuUsage(cpu)
   if(i>=6)times[j].push({wall,cpu:(user+system)/1000})
   assert.deepEqual(bytes(maps),bytes(reference));dispose(maps)
 }
 const median=(samples,key)=>samples.map(s=>s[key]).sort((a,b)=>a-b)[7]
 console.log(n,times.map(samples=>({wall:median(samples,'wall'),cpu:median(samples,'cpu')})))
 dispose(reference)
}
```

All 348 Node tests and both 72,000-tick physics soak passes succeeded. The acceptance register reports 16 verified phases and the release check stays blocked. Phases 04 and 07 remain open. On the physical matrix, time cold texture preparation and first GPU upload separately, then compare R8 and BC4 allocations and sustained frame times at the documented graphics presets.
