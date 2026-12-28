import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {country,decode} from '../src/region.js'
import assert from 'node:assert/strict'
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
const data=decode(gunzipSync(readFileSync('public/south.bin')))
const samples=[]
let boxes=0,groups=0,parts=0
const digest=createHash('sha256'),roofs=createHash('sha256')
for(const i of data.spots.keys()){
 const level=country(data,i)
 const start=performance.now()
 const walls=level.arena()
 samples.push(performance.now()-start)
 const body=walls.filter(b=>!b[7]),roof=walls.filter(b=>b[7])
 digest.update(JSON.stringify(body));roofs.update(JSON.stringify(roof))
 boxes+=body.length;groups+=roof.length;parts+=roof.reduce((n,b)=>n+b[7].length,0)
}
const hash=digest.digest('hex')
console.log({hash,boxes,groups,parts,roofHash:roofs.digest('hex'),total:samples.reduce((a,b)=>a+b,0),peak:Math.max(...samples)})
// The original body-only reference predates the added grouped roof surfaces.
// Keep that exact invariant; report the additional grouped geometry separately.
assert.equal(boxes,33702)
assert.equal(hash,'a92790ce588fcd2e066973d4c20f48c4fb0dd5d0dfaa09fe89467a18e3a0815e')
