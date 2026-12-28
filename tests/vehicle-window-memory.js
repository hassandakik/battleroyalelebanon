// Node retained heap for index objects only. Multiple copies amortize
// measurement noise; shared immutable geometry is allocated before sampling.
import assert from 'node:assert/strict'
import {terrain} from '../server/district-game.js'
import {collisionWindow} from '../server/collision-window.js'
assert.ok(global.gc,'run with --expose-gc')
const area=Number(process.env.AREA||212),{level:{solids}}=terrain(area)
const retained=()=>{for(let i=0;i<3;i++)global.gc();return process.memoryUsage().heapUsed}
const copies=24,before=retained(),windows=Array.from({length:copies},()=>collisionWindow(solids)),after=retained()
assert.ok(windows.every(w=>w.at({x:0,z:0}).length>0))
console.log(JSON.stringify({area,solids:solids.length,copies,retainedBytes:after-before,bytesPerIndex:(after-before)/copies}))
