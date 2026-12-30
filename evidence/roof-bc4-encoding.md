# Reduce rooftop BC4 encoding time

Reference `47b4ebeb2eff98a45a6e2d62a7b2e623046a3aff` contains Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647`. The rooftop height encoder reuses clamped columns across each 4 × 4 block. It replaces per-texel division with an integer multiply and shift using a 1 KiB reciprocal table. The rounding remains exact for all 32,896 possible span and delta values, including flat blocks. The table and sample block are temporary CPU storage.

## CPU comparison

Node 24.24.0 encoded the actual 1,024² roof height map into all 11 BC4 levels. Warm samples used seven discarded warm-up pairs and 17 measured pairs in alternating order. First-call samples used 11 alternating pairs of fresh processes, with imports and height-map generation before the timer.

| Workload | Parent median wall | Candidate median wall | Parent median thread CPU | Candidate median thread CPU |
| --- | ---: | ---: | ---: | ---: |
| First call | 43.703 ms | 39.242 ms | 44.000 ms | 39.957 ms |
| Warm call | 18.569 ms | 15.787 ms | 19.703 ms | 16.027 ms |

An earlier 64 KiB index-table candidate improved warm timings but regressed first-call timings. The smaller reciprocal table improved both isolated measurements. These measurements cover local CPU texture encoding. GPU upload, drivers and frame timing require physical-device measurements.

The rooftop mip chain, 198 mip levels from 33 flat, alternating and seeded test inputs, and a 1,024² input covering every legal span and delta matched the reference byte for byte. The 699,064-byte BC4 height chain and 3,866,636-byte full deck texture payload remain within the existing budgets. The R8 deck payload is 4,565,673 bytes. These counts exclude graphics driver overhead.

## Browser and package checks

All 44 rooftop PNG pairs matched across software WebGL 2 and WebGPU in Chromium 143.0.7499.0 with SwiftShader. Reviewed the native BC4 WebGPU deck, CPU-decoded BC4 WebGL 2 deck and the wet roof. The renderer checks covered all four time presets, shadows and ambient shading toggles, paving repetition, rain pools and night guide lights. Training and South started offline on both software backends with native and fallback package decoding.

Build `3a05717895b11ef9` passed the original 3.5 MiB raw and 1.2 MiB gzip caps, embedded notices and payload integrity. A separate source export using a lockfile-matched dependency tree copied from a prior install reproduced the full `dist` directory byte for byte.

| Package | Raw bytes | Gzip bytes | SHA-256 |
| --- | ---: | ---: | --- |
| Training | 1,899,315 | 865,654 | `5a4fc81f298b75192e1c7127ace26edd5cbc1dcfed3b6822cfa65405990cf0e2` |
| South | 1,700,447 | 1,249,543 | `b44752cf3b4bc4840d6953a17d08ad84e7e086f6ea6daf18065c0162cd165513` |

South has 8,748 gzip bytes of headroom.

## Reproduce

Use the exact parent checkout at `../bc4-parent` and the pinned dependencies in both checkouts. For the existing roof benchmark, copy `surfaces.js` and `compress.js` in the parent's `src` directory to `surfaces.mjs` and `compress.mjs` beside their sibling modules.

```sh
node tests/roof-bench.js ../bc4-parent/src
node --test --test-concurrency=2 tests/*.test.js
npm run soak
npm run preview:offline
node tests/production-package.js
node tests/release.js
```

Set `CHROME` to local Chromium and `VK_ICD_FILENAMES` to its SwiftShader ICD. Run the roof matrix on both revisions with a separate `OUT` directory per revision. Compare the capture trees with `diff -qr`.

```sh
GPU=0 node tests/render-matrix.js --lights --bc-review
GPU=1 node tests/render-matrix.js --lights
GPU=0 node tests/packed-browser.js
GPU=1 node tests/packed-browser.js
```

For the timing and byte comparison, run this as `node --input-type=module` from the candidate root. To remeasure first call, run one iteration per process and alternate the encoder in 11 pairs of fresh processes.

```js
import assert from 'node:assert/strict'
import {bc4 as before} from '../bc4-parent/src/compress.js'
import {bc4 as after} from './src/compress.js'
import {aggregate} from './src/surfaces.js'
const {bump}=aggregate(1024,true),source=bump.image.data
const times=[[],[]]
for(let pair=0;pair<24;pair++){
 const outputs=[]
 for(const j of pair%2?[1,0]:[0,1]){
   const cpu=process.threadCpuUsage(),start=performance.now()
   outputs[j]=[before,after][j](source,1024)
   const wall=performance.now()-start,{user,system}=process.threadCpuUsage(cpu)
   if(pair>=7)times[j].push({wall,cpu:(user+system)/1000})
 }
 assert.deepEqual(outputs[0],outputs[1])
}
const median=(samples,k)=>samples.map(v=>v[k]).sort((a,b)=>a-b)[8]
console.log(times.map(r=>({wall:median(r,'wall'),cpu:median(r,'cpu')})))
```

For the exhaustive check, use the same imports and pack every pair into a separate 4 × 4 block. The first two samples pin the endpoints and the remaining samples exercise the requested delta.

```js
const size=1024,source=new Uint8Array(size**2)
let block=0
for(let span=0;span<256;span++)for(let delta=0;delta<=span;delta++){
 const x=(block%256)*4,y=(block>>8)*4
 for(let row=0;row<4;row++)source.fill(255-delta,(y+row)*size+x,(y+row)*size+x+4)
 source[y*size+x]=255;source[y*size+x+1]=255-span
 block++
}
assert.deepEqual(after(source,size),before(source,size))
```

All 348 Node tests and both 72,000-tick physics soak passes succeeded. The acceptance register reports 16 verified phases and the release check still blocks.

Phases 04 and 07 remain open. Measure first texture upload and sustained frame times on the physical device matrix and compare native BC4 and fallback R8 driver allocations there.
