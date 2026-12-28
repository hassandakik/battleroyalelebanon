import assert from 'node:assert/strict'
import test from 'node:test'
import * as R from '@dimforge/rapier3d-compat'
import {ready,simulation} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
await ready

test('physics pose reads share one post-step sample, but callers never receive the cached vector',()=>{
 const sim=clientSimulation([[0,-.5,0,100,1,100]],null)
 const translation=R.RigidBody.prototype.translation
 let reads=0
 R.RigidBody.prototype.translation=function(...args){reads++;return translation.apply(this,args)}
 try{
   sim.teleport({x:1,y:2,z:3})
   const first=sim.position(),before=reads
   for(let i=0;i<100;i++){
     const p=sim.position();assert.deepEqual(p,first)
     assert.notEqual(p,first);p.y=-99
   }
   assert.equal(reads,before,'no repeated WASM pose read before another world step')
   sim.nudge({x:.01,y:0,z:.02})
   assert.ok(sim.position().x>first.x)
   assert.ok(reads>before)
   const used=reads
   sim.crouch(true);assert.ok(sim.position().y<2)
   assert.ok(reads>used)
   sim.shift(256,-256)
   assert.ok(sim.position().x<-250&&sim.position().z>250)
   sim.reset();assert.deepEqual(sim.position(),new R.Vector3(0,1,8))
   const old=sim.position()
   sim.tick(1,0,false);assert.notDeepEqual(sim.position(),old)
 }finally{R.RigidBody.prototype.translation=translation;sim.dispose()}
})

test('uncached authority keeps direct WASM pose reads and matches opt-in client motion',()=>{
 const boxes=[[0,-.5,0,1000,1,1000],[8,1,0,2,2,40]]
 const a=simulation(boxes,{x:200,z:200}),b=clientSimulation(boxes,{x:200,z:200})
 const translation=R.RigidBody.prototype.translation
 let reads=0
 R.RigidBody.prototype.translation=function(...args){reads++;return translation.apply(this,args)}
 try{
   const start=reads
   assert.deepEqual(a.position(),a.position());assert.equal(reads-start,2,'default must remain direct, not cached')
   for(let i=0;i<3600;i++){
     if(i%600===0)for(const s of [a,b])s.reset()
     if(i%180===0)assert.equal(a.crouch(i%360===0),b.crouch(i%360===0))
     if(i%120===0)assert.equal(a.vault(0),b.vault(0))
     if(i===300||i===301)for(const s of [a,b])s.shift(i===300?100:-100,0)
     for(const s of [a,b])s.tick(3*Math.sin(i/60),-4*Math.cos(i/85),i%77===0)
     assert.deepEqual(a.position(),b.position())
     assert.equal(a.grounded(),b.grounded())
     assert.equal(a.clearance(),b.clearance())
     if(i%20===0)assert.deepEqual(a.support(),b.support())
   }
 }finally{R.RigidBody.prototype.translation=translation;a.dispose();b.dispose()}
})

test('client facade invalidates for contact-affecting calls, keeps read-only queries safe',()=>{
 const a=simulation([[0,-.5,0,40,1,40]]),b=clientSimulation([[0,-.5,0,40,1,40]])
 const translation=R.RigidBody.prototype.translation
 let reads=0
 R.RigidBody.prototype.translation=function(...args){reads++;return translation.apply(this,args)}
 try{
   for(const s of [a,b])s.teleport({x:0,y:1,z:0})
   const pose=b.position(),seen=reads
   assert.equal(b.ray(pose,{x:0,y:-1,z:0},10),a.ray(pose,{x:0,y:-1,z:0},10))
   assert.deepEqual(b.position(),pose);assert.equal(reads,seen)
   const cars=[a,b].map(s=>s.vehicle(2,2,4))
   for(const move of cars)move({x:2,y:1,z:0},0,true)
   assert.deepEqual(a.position(),b.position())
   const prior=reads
   const sweep={x:0,y:1,z:0},right={x:1,y:0,z:0}
   assert.equal(a.cameraSweep(sweep,right,5),b.cameraSweep(sweep,right,5))
   b.position();assert.ok(reads>prior,'camera sweep may step after moving vehicle; cached pose must be invalidated')
   assert.deepEqual(a.position(),b.position())
 }finally{R.RigidBody.prototype.translation=translation;a.dispose();b.dispose()}
})
