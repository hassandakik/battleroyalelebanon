// Targeted CPU-only sample of repeated independent camera/gameplay pose reads.
// Time reads, not simulation steps or hashing; no GPU or frame-time claim.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as R from '@dimforge/rapier3d-compat'
import {ready,simulation} from '../src/physics.js'
await ready

const create=process.env.POSE_CACHE==='1'?(await import('../src/client-physics.js')).clientSimulation:simulation
const sim=create([[0,-.5,0,1000,1,1000],[8,1,0,2,2,40]],{x:200,z:200})
const hash=createHash('sha256'),old=R.RigidBody.prototype.translation
let reads=0,ms=0
R.RigidBody.prototype.translation=function(...a){reads++;return old.apply(this,a)}
try{
 for(let i=0;i<24000;i++){
   if(i%1200===0)sim.reset()
   if(i%180===0)sim.crouch(i%360===0)
   sim.tick(3*Math.sin(i/60),-4*Math.cos(i/85),i%77===0)
   const poses=[]
   const start=performance.now()
   for(let k=0;k<8;k++)poses.push(sim.position())
   ms+=performance.now()-start
   for(const p of poses)assert.deepEqual(p,poses[0])
   poses[0].x+=99;assert.notEqual(poses[0].x,poses[1].x)
   hash.update(JSON.stringify(poses.slice(1)))
 }
 console.log(JSON.stringify({ticks:24000,externalReads:192000,bodyReads:reads,readMs:ms,digest:hash.digest('hex')}))
}finally{R.RigidBody.prototype.translation=old;sim.dispose()}
