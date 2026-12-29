# Reduce cloud texture startup work

2026-12-29. Phase 04 candidate `7f36e7c86f295fa3` starts from live `59ddc3cad768f7b8671ad4566cd6a798402c5f27`, with Windows integration `2b98a322ec24a8b213b3e9b1acf1e61f70517647` in its ancestry.

The procedural cloud texture drives both the sky and the sea reflections. Each octave now computes wrapped sample indices and interpolation weights once per coordinate and reuses them in both directions. At 256 × 256, this reduces smoothstep evaluations in the bake from 917,504 to 1,536. The finest octave skips the 256 KiB grid by applying the same Float32 rounding directly. The reused coordinate tables take 4 KiB.

Cloud bytes matched the parent at 4, 17, 32, 63, 64, 128, 192, 256 and 512 texels per side. The runtime test pins the parent bytes at the shipped size and at 63 × 63 to cover the wrapped interpolation branch.

## Local CPU timing

In Node 24.24.0, 17 alternating measured pairs followed six warm-up pairs. Each call built a fresh 256 × 256 texture and every output matched the parent.

| Cloud texture bake | Minimum | Median | Maximum |
| --- | ---: | ---: | ---: |
| Parent | 14.60 ms | 25.42 ms | 81.56 ms |
| Candidate | 7.17 ms | 13.19 ms | 38.48 ms |

The observed warm median reduction was 48.1%. Nine alternating pairs of fresh Node processes measured the first call at a median of 104.90 ms on the parent and 54.28 ms on the candidate. Local regression tests were running during that second sample. Both tests isolate CPU texture creation after module imports. Frame time, texture upload and physical-device startup require separate evidence.

To reproduce, put the exact parent checkout at `../cloud-parent` with its pinned dependencies and run from the candidate checkout:

```js
// node --input-type=module, supplied through stdin
import assert from 'node:assert/strict'
import {cloudField as before} from '../cloud-parent/src/sky.js'
import {cloudField as after} from './src/sky.js'
const expected=before(),results=[[],[]]
for(let i=0;i<23;i++){
  for(const j of i%2?[1,0]:[0,1]){
    const start=performance.now()
    const texture=[before,after][j]()
    const ms=performance.now()-start
    assert.deepEqual(texture.image.data,expected.image.data)
    texture.dispose()
    if(i>=6)results[j].push(ms)
  }
}
expected.dispose()
console.log(results.map(row=>{
  row.sort((a,b)=>a-b)
  return {min:row[0],median:row[8],max:row.at(-1)}
}))
for(const n of [4,17,32,63,64,128,192,256,512]){
  const a=before(n),b=after(n)
  assert.deepEqual(a.image.data,b.image.data)
  a.dispose();b.dispose()
}
```

For the first-call measurement, start a new Node process for each sample and alternate parent/candidate order over nine pairs:

```sh
node --input-type=module -e 'import {cloudField} from "./src/sky.js"; const t=performance.now(); const tex=cloudField(); console.log(performance.now()-t); tex.dispose()'
```

## Browser comparisons

Run these on both checkouts with `OUT` pointing to different capture directories. Compare the two capture trees with `diff -qr`.

```sh
export CHROME=/path/to/chromium OUT=/path/to/checkout-specific-captures
node tests/render-matrix.js --shore
node tests/render-matrix.js --descent
export GPU=1 VK_ICD_FILENAMES=/path/to/vk_swiftshader_icd.json
node tests/render-matrix.js --shore
node tests/render-matrix.js --descent
```

All 64 paired PNGs matched in Chromium 143.0.7499.0 across software WebGL 2 and WebGPU. The fixtures cover shoreline edges, moving waves, rain, fog and offshore descent at 152 m, 68 m and 12 m. Reviewed the warm shoreline reflection, wet rooftop at noon, cloud silhouette in night fog and high-detail water during South descent. Both packages reached play with native and fallback decoding using `CHROME=/path/to/chromium node tests/packed-browser.js` on software WebGL 2.

| Reviewed frame | SHA-256 |
| --- | --- |
| WebGL 2 shoreline | `1c1eb89bb838c3ec71fe05445370536dafe70a528a54367c1a2f74a42857a6a6` |
| WebGL 2 rain | `f0b0ee3653013920147dca15664ab831528e96fb4be7f77a0a404aa312cac34a` |
| WebGPU fog | `97cfe2f3a049a93d66becf238ff421ac503b74aa190639280f79864f60b99427` |
| WebGPU South descent | `6805b49088759f4bb51a2550af97bd58b91339db8fb4e66ba384d9a8f2f550e1` |

## Package measurements

| Package | Raw bytes | Gzip bytes |
| --- | ---: | ---: |
| Training | 1,891,841 | 863,464 |
| South | 1,694,673 | 1,247,902 |
| Web lobby | 30,551 | 11,790 |

`npm run preview:offline` and `node tests/production-package.js` passed under the existing limits. A second clean install rebuilt the entire `dist` tree byte-for-byte. South has 10,389 gzip bytes of headroom. Training SHA-256 is `e3984c67feb75f2772196cc28a7c36f3a1b704daf7b5ad0c4332c79c7c3696b6`. South SHA-256 is `53c1f3cf90c86d4927150ec359429bb7b9b0847399bee1c9a486a09d75ab674f`.

Phase 04 remains open. Measure cold startup, the first GPU texture upload, sustained frame timing, memory and thermal behavior on the device matrix in PRODUCTION.md. Phase 01 retains its package verification.

`node --test --test-concurrency=1 tests/*.test.js` passed all 343 checks on retry after the first run hit the previously recorded native V8 `(location_) != nullptr` failure in `tests/worker-recovery.test.js`. All three worker checks passed in isolation. `node tests/readiness.js` still reports 16 verified phases and the release gate correctly blocks publication.
