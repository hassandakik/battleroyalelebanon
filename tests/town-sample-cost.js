// Fixed real terrain and mask queries around all districts and the coast.
// Report elapsed work without hashing or decoding in the timed loop.
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decode} from '../src/region.js'
const results=[]
for(const all of [false,true]){
 const data=decode(gunzipSync(readFileSync(all?'public/lebanon.bin':'public/south.bin')),all)
 const points=[]
 // Match fields use 5 m cells. Tile/feather queries include fractional edges.
 for(const t of data.spots)for(let j=-1000;j<=1000;j+=10)for(let i=-1000;i<=1000;i+=10)points.push(t.x+i+.5,t.z+j+.5)
 const townCount=points.length/2
 for(let z=-64;z<data.head.nz*data.head.cell+64;z+=61)for(let x=-64;x<4000;x+=67)points.push(x,z)
 const coords=Float64Array.from(points),samples=new Float64Array(points.length/2*3)
 const start=performance.now()
 for(let i=0,k=0;i<coords.length;i+=2){
   const x=coords[i],z=coords[i+1]
   samples[k++]=data.height(x,z);samples[k++]=+data.inside(x,z);samples[k++]=data.depth(x,z)
 }
 const ms=performance.now()-start
 results.push({map:all?'national':'south',townCount,points:coords.length/2,ms:+ms.toFixed(3),digest:createHash('sha256').update(Buffer.from(samples.buffer)).digest('hex')})
}
console.log(JSON.stringify(results))
