import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {decode,townWindow,country} from '../src/region.js'
const radii=[128,226,256,268,304,384,426]
function check(spots,near,x,z){
 const got=near(x,z)
 for(const r of radii){
   const selected=t=>Math.abs(x-t.x)<=r&&Math.abs(z-t.z)<=r
   assert.deepEqual(got.filter(selected),spots.filter(selected),JSON.stringify({x,z,r}))
 }
}
test('town buckets preserve overlapping influences in source order at both sides of boundaries',()=>{
 const spots=[{x:512,z:0,id:1},{x:0,z:-512,id:2},{x:0,z:0,id:3},{x:1,z:2,id:4},{x:1024,z:512,id:5}]
 const near=townWindow(spots)
 for(const x of [-938,-512,-426,-1e-8,0,1e-8,425.9999,426,511.9999,512,512.0001,938,1024,1500])
 for(const z of [-938,-512,-426,-1e-8,0,1e-8,426,512,938])check(spots,near,x,z)
 assert.deepEqual(near(NaN,0),spots)
 // Even malformed map coordinates must not produce unbounded bin loops.
 const huge=[...spots,{x:Number.MAX_VALUE,z:-Number.MAX_VALUE,id:6}]
 assert.deepEqual(townWindow(huge)(0,0),huge)
})
test('all actual town bounds, seams and re-entry preserve exact shortlist membership',()=>{
 for(const all of [false,true]){
   const data=decode(gunzipSync(readFileSync(all?'public/lebanon.bin':'public/south.bin')),all)
   for(const t of data.spots){
     for(const r of radii)for(const e of [-1e-8,0,1e-8]){
       for(const s of [-1,1])for(const u of [-1,0,1]){
         check(data.spots,data.nearby,t.x+s*(r+e),t.z+u*r)
         check(data.spots,data.nearby,t.x+u*r,t.z+s*(r+e))
       }
     }
     for(let j=-600;j<=600;j+=96)for(let i=-600;i<=600;i+=96)check(data.spots,data.nearby,t.x+i,t.z+j)
   }
   // Country construction shares read-only plans, not mutable physics or
   // translated scene/door state. A second level must reproduce the first.
   const before=data.spots.map(({x,z,site})=>[x,z,site.origin.x,site.origin.z,site.base])
   const a=country(data,0,false).server(),b=country(data,0,false).server()
   assert.deepEqual(a.solids,b.solids);assert.notEqual(a.solids[0],b.solids[0])
   assert.deepEqual(a.doors,b.doors);assert.notEqual(a.doors[0],b.doors[0])
   assert.deepEqual(before,data.spots.map(({x,z,site})=>[x,z,site.origin.x,site.origin.z,site.base]))
 }
})
