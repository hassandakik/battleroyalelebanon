import test from 'node:test'
import assert from 'node:assert/strict'
import {collisionWindow} from '../server/collision-window.js'
import {ready,simulation} from '../src/physics.js'
import {overlaps,vehicle} from '../src/motor.js'
import {fleet,crewed} from '../src/fleet.js'
import {terrain} from '../server/district-game.js'
await ready

test('fixed collision window retains every original nearby solid and vehicle obstruction in source order',()=>{
 for(const area of [0,208,212]){
   const {level}=terrain(area),boxes=level.solids,window=level.solidWindow
   assert.ok(window)
   let candidates=0,probes=0
   for(let x=-960;x<=960;x+=80)for(let z=-960;z<=960;z+=80){
     const p={x,z},near=b=>Math.abs(x-b[0])<120+b[3]/2&&Math.abs(z-b[2])<120+b[5]/2
     const actual=window.at(p)
     assert.deepEqual(actual.filter(near),boxes.filter(near))
     assert.ok(actual.every((b,i)=>!i||window.order.get(actual[i-1])<window.order.get(b)))
     for(const kind of ['Car','Bike','Truck']){
       const v=vehicle(kind,x,level.site.ground(x,z),z,(x+z)/23)
       assert.equal(actual.some(b=>overlaps(v,b)),boxes.some(b=>overlaps(v,b)))
     }
     candidates+=actual.length;probes++
   }
   console.log({area,boxes:boxes.length,probes,meanCandidates:candidates/probes,ratio:candidates/(probes*boxes.length)})
   if(area>=200)assert.ok(candidates<probes*boxes.length/4,'national window should avoid most distant props')
 }
})

test('ordered collider updates and cached roof buffers match live-array contact across boundary return trips',t=>{
 const boxes=[]
 for(let x=-360;x<=360;x+=30)for(let z=-360;z<=360;z+=30){
   boxes.push([x,-1,z,29,2,29],[x+7,2,z,4,4,7],
      [x+7,4,z,6,1,8,0,[[0,.4,0,5.6,1.5,7.5,0]]])
 }
 const roofMeshes=new Map(),options={streaming:true,solidWindow:collisionWindow(boxes),roofMeshes}
 const all=[simulation(boxes,null,{streaming:true}),simulation(boxes,null,options),simulation(boxes,null,options)]
 t.after(()=>all.forEach(s=>s.dispose()))
 const equal=(op,...args)=>{
   const [before,...after]=all.map(s=>structuredClone(s[op](...args)))
   after.forEach(value=>assert.deepEqual(value,before,op));return before
 }
 const tiles=new Set()
 for(const [x,z] of [[0,0],[119.9,-120],[120,-120.1],[-231.2,260],[301,302],[0,0],[-100.5,-242.1],[0,0]]){
   const p={x,y:15,z}
   equal('stream',tiles,p);equal('counts');equal('teleport',p)
   for(let dx=-10;dx<=10;dx+=5)for(let dz=-10;dz<=10;dz+=5){
     const from={x:x+dx,y:15,z:z+dz}
     equal('ray',from,{x:0,y:-1,z:0},25);equal('landing',from,25)
   }
   for(let i=0;i<120;i++){
     equal('tick',2*Math.sin(i/30),-3*Math.cos(i/40),i===101)
     equal('position');equal('grounded')
   }
 }
 assert.ok(roofMeshes.size>0&&roofMeshes.size<=boxes.length/3)
 const bytes=[...roofMeshes.values()].reduce((n,[v,i])=>n+v.byteLength+i.byteLength,0)
 assert.ok(bytes>0)
})

test('tight vehicle windows preserve collision outcomes and avoid distant road props',()=>{
 // Query exact bin boundaries, corners, elevated and sloping streets, and
 // all supported shapes and steering angles. The broad index is the oracle.
 for(const area of [0,1,100,200,208,212]){
   const {level}=terrain(area),{solidWindow:window,solids}=level
   let broad=0,tight=0,blocked=0,clear=0
   for(let x=-624;x<=624;x+=48)for(let z=-624;z<=624;z+=48){
     for(const [kind,yaw] of [['Car',.37],['Bike',-1.28],['Truck',2.42]]){
       for(const offset of [-.001,0,.001]){
         const u=x+offset,w=z-offset
         const v=vehicle(kind,u,level.site.ground(u,w),w,yaw)
         const expected=window.at(v),actual=window.vehicleAt(v)
         assert.equal(new Set(actual).size,actual.length)
         assert.ok(actual.every((b,i)=>!i||window.order.get(actual[i-1])<window.order.get(b)))
         const hit=expected.some(b=>overlaps(v,b))
         assert.equal(actual.some(b=>overlaps(v,b)),hit,JSON.stringify({area,kind,u,w}))
         // Require all intersecting descriptors, not just the first hit.
         assert.deepEqual(actual.filter(b=>overlaps(v,b)),expected.filter(b=>overlaps(v,b)))
         if(hit)blocked++;else clear++
         broad+=expected.length;tight+=actual.length
       }
     }
   }
   assert.ok(blocked>0&&clear>0,JSON.stringify({area,blocked,clear}))
   assert.ok(tight*4<broad,JSON.stringify({area,tight,broad}))
   // Unsupported dimensions must not be silently treated as a normal truck.
   const oversized={...vehicle('Truck',0,level.site.ground(0,0),0),w:400,l:800}
   assert.equal(window.vehicleAt(oversized),solids)
   console.log({area,blocked,clear,broad,tight})
 }
})


test('authoritative fleet drives across traffic bins and stops at the same wall with either index',t=>{
 const solids=[[0,-.5,0,100,1,100],[0,2,-26,12,4,.25],
   ...Array.from({length:80},(_,i)=>[20+i%8,2,20+Math.floor(i/8),.8,4,.8])]
 const index=collisionWindow(solids)
 let calls=0
 for(const kind of ['Car','Bike','Truck']){
   const worlds=[{at:index.at},{...index,vehicleAt(v){calls++;return index.vehicleAt(v)}}].map(solidWindow=>{
     const sim=simulation(solids),v=crewed(kind,0,0,5,0),damage=[]
     t.after(()=>sim.dispose())
     const cars=fleet({solids,solidWindow},sim,()=>{},{shared:[v],me:'Player'})
     cars.force(0,0);sim.teleport({x:0,y:1,z:5});v.speed=10
     return {sim,v,cars,damage,state:{hurt:n=>damage.push(n)}}
   })
   let impact=false
   for(let i=0;i<240;i++){
     for(const w of worlds)w.cars.tick(1,0,false,w.state)
     assert.deepEqual(worlds[0].v,worlds[1].v)
     assert.deepEqual(worlds[0].sim.position(),worlds[1].sim.position())
     assert.deepEqual(worlds[0].damage,worlds[1].damage)
     if(worlds[0].damage.length){impact=true;break}
   }
   assert.ok(impact,kind+' never reached the wall')
   assert.ok(worlds[0].v.z< -20&&worlds[0].v.z> -26,kind)
 }
 assert.ok(calls>0,'fleet must actually query the tight index')
})
