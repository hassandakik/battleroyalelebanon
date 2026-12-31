import assert from 'node:assert/strict'
import test from 'node:test'
import {districtGame} from '../server/district-game.js'
import * as R from '@dimforge/rapier3d-compat'
import {solverProfile} from '../server/solver-profile.js'

test('measured authority counts catch-up and silent commands without changing match snapshots',()=>{
 const options={ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:13,count:20}
 const plain=districtGame(options),measured=districtGame(options)
 let serial=0,burst=false,silent=false
 try{
   for(let t=1;t<=65;t++){
     // Ten idle ticks build credit; a large arrival must still obey the
     // original 30-command cap, then consume three per subsequent tick.
     if(t===11){
       const commands=Array.from({length:45},()=>({n:++serial,a:.2,b:-.25,y:.3,f:0}))
       for(const g of [plain,measured])g.receive('P1',{commands,view:g.state.t})
     }
     const profile={}
     plain.step();measured.step(profile)
     assert.deepEqual(plain.reports(()=>undefined),measured.reports(()=>undefined))
     for(const k of ['humanMs','botMs'])assert.ok(Number.isFinite(profile[k])&&profile[k]>=0,k)
     for(const k of ['humanCpuMs','botCpuMs'])if(process.threadCpuUsage)assert.ok(Number.isFinite(profile[k])&&profile[k]>=0,k);else assert.equal(profile[k],null)
     assert.ok(profile.commandAttempts>=profile.peakAttempts&&profile.peakAttempts<=30)
     if(t===11){assert.equal(profile.commandAttempts,30);assert.equal(profile.peakAttempts,30);burst=true}
     if(t===12){assert.equal(profile.commandAttempts,3);assert.equal(profile.peakAttempts,3)}
     if(t===21){assert.equal(profile.commandAttempts,3);assert.equal(profile.peakAttempts,3);silent=true}
   }
   assert.ok(burst&&silent)
 }finally{plain.close();measured.close()}
})

test('optional physics profiling accounts for command stages while preserving every report',()=>{
 const options={ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:13,count:20}
 const plain=districtGame(options),measured=districtGame({...options,profilePhysics:true})
 let streamed=0,landed=false
 try{
   for(let t=1;t<=320;t++){
     const commands=Array.from({length:3},(_,j)=>({n:3*(t-1)+j+1,a:.4,b:-.7,y:.3,f:t%70===0?2:0}))
     for(const game of [plain,measured])game.receive('P1',{commands,view:game.state.t})
     const profile={}
     plain.step();measured.step(profile)
     assert.deepEqual(plain.reports(()=>undefined),measured.reports(()=>undefined))
     assert.ok(profile.physics)
     for(const v of Object.values(profile.physics)){
       assert.ok(Number.isInteger(v.calls)&&v.calls>=0)
       assert.ok(Number.isFinite(v.ms)&&v.ms>=0)
       if(!v.calls)assert.equal(v.ms,0)
     }
     assert.equal(profile.physics.doors.calls,2)
     assert.ok(profile.physics.vehicles.calls>=2)
     assert.ok(profile.physics.pose.calls>0)
     streamed+=profile.physics.stream.calls
     if(!measured.report('P1').me.falling){
       landed=true
       assert.ok(profile.physics.walk.calls>0||profile.physics.landing.calls>0)
     }else assert.ok(profile.physics.landing.calls>0&&profile.physics.ray.calls>0)
   }
   assert.ok(landed&&streamed>0)
   const normal={};plain.step(normal)
   assert.equal(normal.physics,undefined)
 }finally{plain.close();measured.close()}
})


test('worker solver instrumentation is synchronous, scoped and preserves actual command replay',()=>{
 const options={ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:13,count:20}
 const plain=districtGame(options),measured=districtGame(options)
 const step=R.World.prototype.step,controller=R.KinematicCharacterController.prototype.computeColliderMovement
 let walks=0,steps=0
 try{
   assert.throws(()=>solverProfile(()=>{throw Error('test failure')}),/test failure/)
   assert.equal(R.World.prototype.step,step)
   assert.equal(R.KinematicCharacterController.prototype.computeColliderMovement,controller)
   for(let t=0;t<320;t++){
     const commands=Array.from({length:3},(_,j)=>({n:t*3+j+1,a:.4,b:-.7,y:.3,f:t%70===0?2:0}))
     for(const g of [plain,measured])g.receive('P1',{commands,view:g.state.t})
     plain.step()
     const data=solverProfile(()=>measured.step({}))
     assert.deepEqual(measured.reports(()=>undefined),plain.reports(()=>undefined))
     for(const v of Object.values(data)){
       assert.ok(Number.isSafeInteger(v.calls)&&v.calls>=0&&v.ms>=v.maxMs&&v.maxMs>=0)
       if(!v.calls){assert.equal(v.ms,0);assert.equal(v.maxMs,0)}
       if(process.threadCpuUsage)assert.ok(Number.isFinite(v.cpuMs)&&v.cpuMs>=0);else assert.equal(v.cpuMs,null)
     }
     walks+=data.controller.calls;steps+=data.worldStep.calls
     assert.equal(R.World.prototype.step,step)
     assert.equal(R.KinematicCharacterController.prototype.computeColliderMovement,controller)
   }
   assert.ok(walks>0&&steps>=walks)
 }finally{plain.close();measured.close()}
})

test('detailed solver wrappers are restored even after an injected exception',()=>{
 const methods=[[R.World.prototype,'step'],[R.World.prototype,'createCollider'],[R.World.prototype,'removeCollider'],
   [R.RigidBody.prototype,'translation'],[R.RigidBody.prototype,'setNextKinematicTranslation'],
   [R.KinematicCharacterController.prototype,'computeColliderMovement'],
   [R.KinematicCharacterController.prototype,'computedMovement'],[R.KinematicCharacterController.prototype,'computedGrounded']]
 const originals=methods.map(([proto,name])=>proto[name])
 assert.ok(originals.every(fn=>typeof fn==='function'))
 assert.throws(()=>solverProfile(()=>{
   methods.forEach(([proto,name],i)=>assert.notEqual(proto[name],originals[i]))
   throw Error('injected replay step failure')
 },true),/injected replay step failure/)
 methods.forEach(([proto,name],i)=>assert.equal(proto[name],originals[i]))
})

test('eliminated players acknowledge queued orders without refreshing their collision world',()=>{
 const game=districtGame({ids:['P1','P2','P3'],teams:[0,0,1],size:2,area:9,seed:21,count:3,profilePhysics:true})
 try{
   for(let i=0;i<450&&game.report('P1').me.falling;i++)game.step()
   const player=game.people.get('P1')
   assert.equal(player.report().falling,false)
   // Once down beside a standing mate, then out.
   player.state.hurt(100)
   game.step()
   player.state.hurt(100)
   game.step()
   const prior=game.report('P1')
   assert.equal(prior.me.hp,0)
   const commands=Array.from({length:6},(_,i)=>({n:i+1,a:0,b:-1,y:.2,f:1,k:['ride']}))
   game.receive('P1',{commands,view:prior.t})
   const profile={}
   game.step(profile)
   const next=game.report('P1')
   assert.equal(next.me.ack,6)
   assert.deepEqual(next.me.at,prior.me.at)
   assert.equal(next.me.ride,null)
   assert.equal(profile.physics.doors.calls,2,'only living players refresh door colliders')
   assert.equal(profile.physics.vehicles.calls,2*game.state.vehicles.length,'only living players refresh vehicle colliders')
 }finally{game.close()}
})

test('detailed replay separates terrain, roof and solid collider operations',()=>{
 const world=new R.World({x:0,y:0,z:0})
 const terrain=new Float32Array([0,0,0,0,0,1,1,0,0])
 const roof=terrain.slice(),indices=new Uint32Array([0,1,2])
 const shapes=[R.ColliderDesc.trimesh(terrain,indices),R.ColliderDesc.trimesh(roof,indices),R.ColliderDesc.cuboid(1,1,1)]
 const meshes=new WeakSet([terrain]),colliders=[]
 try{
   const created=solverProfile(()=>{for(const s of shapes)colliders.push(world.createCollider(s))},true,meshes)
   const removed=solverProfile(()=>{for(const c of colliders)world.removeCollider(c,true)},true,meshes)
   for(const kind of ['terrain','roof','solid']){
     assert.equal(created[kind+'Create'].calls,1)
     assert.equal(removed[kind+'Remove'].calls,1)
   }
   assert.equal(created.createCollider.calls,3)
   assert.equal(removed.removeCollider.calls,3)
 }finally{world.free()}
})
