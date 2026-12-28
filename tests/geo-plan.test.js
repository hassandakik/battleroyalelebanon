import test from 'node:test'
import assert from 'node:assert/strict'
import {places,plan,distance} from '../src/geo.js'

test('all district origins and verge clearance match exact exhaustive road projections',()=>{
 for(const place of places){
   const site=plan(place),{segments,landmarks}=site
   const clear=(x,z,r)=>landmarks.every(m=>Math.hypot(m.x-x,m.z-z)>m.r+r)
     &&segments.every(s=>distance(x,z,s)>r+s.width/2)
   let origin,score=Infinity
   for(let z=-120;z<=120;z+=6)for(let x=-120;x<=120;x+=6){
     const d=Math.hypot(x,z)
     if(d>=score||!clear(x,z-3,12)||!clear(x,z+8,3))continue
     const cost=d+2*Math.min(...segments.map(s=>distance(x,z+10,s)))
     if(cost<score){origin={x,z};score=cost}
   }
   assert.deepEqual(site.origin,origin,place.name)
   for(let z=-350;z<=350;z+=23)for(let x=-350;x<=350;x+=23)for(const r of [.55,3,10,12,45])
     assert.equal(site.clear(x,z,r),clear(x,z,r),JSON.stringify({place:place.name,x,z,r}))
   // Include exact clearance contacts and either side of the verge on
   // both normals, including wide roads, grades and nearly axial roads.
   for(let i=0;i<segments.length;i+=13){
     const s=segments[i],{a,b}=s,dx=b.x-a.x,dz=b.z-a.z,n=Math.hypot(dx,dz)
     for(const side of [-1,1])for(const r of [.55,12])for(const delta of [-1e-8,0,1e-8]){
       const u=side*(r+s.width/2+delta),x=(a.x+b.x)/2-u*dz/n,z=(a.z+b.z)/2+u*dx/n
       assert.equal(site.clear(x,z,r),clear(x,z,r),JSON.stringify({place:place.name,i,x,z,r,delta}))
     }
   }
 }
})
