// CPU-only full operator pose on real locally streamed collision lists.
// No renderer, frame submission, GPU allocation or physical device claim.
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {actor} from '../src/actor.js'
import {district} from '../src/district.js'
import {prepare} from '../src/stream.js'
import {country,decode} from '../src/region.js'
import {simulation,ready} from '../src/physics.js'
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
await ready
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true),results=[],hash=createHash('sha256')
for(const area of [0,8,208,212]){
 const level=area<200?prepare(district(area,undefined,false),area):country(data,area-200)
 let sim
 if(area>=200){
   sim=simulation(level.solids,level.bounds,level)
   const view=level.viewer(sim)
   for(let i=0;i<60;i++)view({x:0,y:1,z:8},'High')
 }
 const a=actor(level.solids),times=[]
 for(let i=0;i<1800;i++){
   const scale=i%3===0?4:i%3===1?20:150
   const x=Math.sin(i*.11)*scale,z=Math.cos(i*.13)*scale
   a.rig.position.set(x,level.site.ground(x,z)+(i%7===0?3.25:0),z)
   a.rig.rotation.y=i*.037
   const start=performance.now()
   a.pose(1/60,i%7===0?0:4.5,false,i%60<30?1:-1,Math.sin(i*.07))
   times.push(performance.now()-start)
   for(const b of a.model.skeleton.bones)hash.update(JSON.stringify([b.position.toArray(),b.quaternion.toArray()]))
 }
 const ms=times.reduce((n,t)=>n+t,0),p95=times.sort((a,b)=>a-b)[Math.floor(times.length*.95)]
 results.push({area,solids:level.solids.length,poses:times.length,ms:+ms.toFixed(3),p95:+p95.toFixed(4)})
 a.model.geometry.dispose();a.model.material.dispose();a.model.skeleton.dispose();sim?.dispose()
}
console.log(JSON.stringify({results,totalMs:results.reduce((n,r)=>n+r.ms,0),digest:hash.digest('hex')}))
