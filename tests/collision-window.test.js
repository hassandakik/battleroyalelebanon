import test from 'node:test'
import assert from 'node:assert/strict'
import {collisionWindow} from '../server/collision-window.js'
import {ready,simulation} from '../src/physics.js'
import {overlaps,vehicle} from '../src/motor.js'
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
