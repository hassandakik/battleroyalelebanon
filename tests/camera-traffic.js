// Isolate collision updates from rendering. Synthetic vehicles cross the
// spectator's line of sight on a stationary rooftop simulation.
import assert from 'node:assert/strict'
import * as R from '@dimforge/rapier3d-compat'
import {simulation,ready} from '../src/physics.js'
import {types} from '../src/motor.js'
import {city} from '../src/world.js'
await ready
const {solids,bounds}=city(),sim=simulation(solids,bounds)
const {w,h,l}=types.Truck
const cars=Array.from({length:6},()=>sim.vehicle(w,h,l))
const eye={x:0,y:1.7,z:8},back={x:0,y:0,z:1}
const position=sim.position(),counts=sim.counts()
const step=R.World.prototype.step
let updates=0
R.World.prototype.step=function(...args){updates++;return step.apply(this,args)}
function trace(moving){
 const times=[]
 let hits=0
 updates=0
 for(let i=0;i<4800;i++){
   const x=moving?Math.abs(i%80-40)*.25-5:5
   const start=performance.now()
   for(let j=0;j<cars.length;j++)cars[j]({x,y:h/2,z:11.5-j*5},Math.PI/2,true)
   const hit=sim.cameraSweep(eye,back,5)
   times.push(performance.now()-start)
   assert.equal(Number.isFinite(hit),Math.abs(x)<l/2+.16,'truck at x='+x)
   if(Number.isFinite(hit))hits++
   if(Math.abs(x)<=l/2)assert.ok(Math.abs(hit-(3.5-w/2-.16))<.002)
 }
 assert.equal(updates,moving?times.length:1)
 assert.deepEqual(sim.position(),position)
 assert.deepEqual(sim.counts(),counts)
 times.sort((a,b)=>a-b)
 console.log({moving,hits,updates,queries:times.length,p95ms:times[Math.ceil(times.length*.95)-1]})
}
try{
 trace(true)
 trace(false)
}finally{
 R.World.prototype.step=step
 sim.dispose()
}
