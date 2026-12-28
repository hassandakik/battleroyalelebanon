// Isolate unchanged door synchronization and occasional shared flag changes.
// Use the real authority door layouts; no locomotion, FPS or HTTP gate claim.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as R from '@dimforge/rapier3d-compat'
import {terrain} from '../server/district-game.js'
import {simulation} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
const create=process.env.POSE_CACHE==='1'?clientSimulation:simulation
const areas=[0,1,100,200,208,212],original=R.Collider.prototype.isEnabled
const hash=createHash('sha256'),results=[]
let reads=0
R.Collider.prototype.isEnabled=function(...args){reads++;return original.apply(this,args)}
try{
 for(const area of areas){
   const doors=terrain(area).level.doors.map(d=>({shape:d.shape,open:false}))
   assert.ok(doors.length)
   const sims=Array.from({length:16},()=>create([],null,{doors}))
   const before=reads,rounds=5000
   let ms=0
   try{
     for(let i=0;i<rounds;i++){
       if(i%200===0){const d=doors[Math.floor(i/200)%doors.length];d.open=!d.open}
       const start=performance.now()
       for(const s of sims)s.doors()
       ms+=performance.now()-start
       if(i%200===0)for(const s of sims)for(const d of doors){
         const [x,y,z,w,,depth]=d.shape,alongZ=depth<w
         const p={x:x+(alongZ?0:w+1),y,z:z+(alongZ?depth+1:0)}
         const dir=alongZ?{x:0,y:0,z:-1}:{x:-1,y:0,z:0}
         hash.update(JSON.stringify([area,i,s.ray(p,dir,(alongZ?depth:w)+1.5)]))
       }
     }
     results.push({area,doors:doors.length,polls:rounds*sims.length,reads:reads-before,ms})
   }finally{for(const s of sims)s.dispose()}
 }
 console.log(JSON.stringify({facade:process.env.POSE_CACHE==='1',results,totalMs:results.reduce((s,r)=>s+r.ms,0),reads,digest:hash.digest('hex')}))
}finally{R.Collider.prototype.isEnabled=original}
