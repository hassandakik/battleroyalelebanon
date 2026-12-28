// Retained navigation typed-array memory in one 400 × 400 field; not GPU
// memory, JS heap, total process memory or a physical-device measurement.
import assert from 'node:assert/strict'
import {field} from '../src/field.js'
assert.ok(global.gc,'run with node --expose-gc')
function bytes(){global.gc();return process.memoryUsage().arrayBuffers}
const before=bytes()
const g=field(()=>0,[],100,{half:1000,size:5,home:false,
  inside:(x,z)=>Math.abs(x)>100||Math.abs(z)<5})
const built=bytes()-before
const a={x:-802.5,z:2.5},b={x:802.5,z:2.5}
assert.deepEqual(g.path(a,b).at(-1),b)
const walked=bytes()-before
assert.deepEqual(g.path(a,b,true),[])
assert.ok(g.path(a,{x:-202.5,z:102.5},true).length)
const driven=bytes()-before
assert.ok(g.open.length>100000&&g.lanes.length>100000)
console.log({cells:160000,built,walked,driven})
