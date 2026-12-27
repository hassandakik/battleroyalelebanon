// Probe the actual Naqoura masks with a controlled, flat shoulder. Isolate the
// boundary decision from terrain and check both local and server-owned cars.
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {decode,country} from '../src/region.js'
import {crewed,fleet} from '../src/fleet.js'
import {simulation,ready} from '../src/physics.js'
await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
for(const name of ['south','lebanon']){
 const data=decode(gunzipSync(readFileSync('public/'+name+'.bin')),name==='lebanon')
 const level=country(data,data.spots.findIndex(t=>t.place.name==='Naqoura'))
 let edge=0
 while(level.inside(0,edge)&&edge<20000)edge++
 assert.ok(edge>0&&edge<20000)
 for(const fixed of [false,true]){
   level.fixed=fixed
   const z=(fixed?1040:edge)-.5,y=level.ground(0,z)
   for(const server of [false,true]){
     const sim=simulation([[0,y-.5,z,40,1,40]])
     try{
       const parked=crewed('Car',0,y,z,Math.PI/2)
       const f=fleet({...level,garage:()=>[parked]},sim,noop,server?{shared:[parked]}:{})
       f.force(0,0);sim.teleport({x:0,y:y+1,z})
       f.exit()
       const p=sim.position()
       console.log(name,{server,fixed,edge,z,exit:p.z,inside:level.inside(p.x,p.z)})
       assert.equal(f.current,null)
       assert.ok(p.z<z&&level.inside(p.x,p.z))
     }finally{sim.dispose()}
   }
 }
}
