import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {decode} from '../src/region.js'

const raw=gunzipSync(readFileSync('public/south.bin'))
function used(){
 global.gc()
 const {heapUsed,arrayBuffers}=process.memoryUsage()
 return heapUsed+arrayBuffers
}
const before=used(),start=performance.now(),data=decode(raw),ms=performance.now()-start
const retained=used()-before
const hash=createHash('sha256')
let entries=0
for(let i=-1;i<=236;i++)for(let j=-1;j<=230;j++){
 const roads=data.roads(i,j)
 if(!roads.length)continue
 hash.update(JSON.stringify([i,j,roads]))
 entries+=roads.length
}
hash.update(JSON.stringify(data.ways))
const digest=hash.digest('hex')
console.log({ms,retained,entries,digest})
// Every ordered tile list and the downloadable ways on 970d2a8.
assert.equal(entries,333496)
assert.equal(digest,'405965ee873a4a6aa4b835dda6f6642ea7416b0f6f3ec945fc921b570841b6f4')
assert.ok(retained>0&&retained<10*1024**2,'Retained South data exceeded 10 MiB')
