// Diagnostic: actual authoritative district step + all human snapshots
// with generated commands at the maximum supported human room capacity.
// Not the HTTP clock/load gate and not a physical-device performance test.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import * as R from '@dimforge/rapier3d-compat'
import {districtGame,terrain} from '../server/district-game.js'
const area=Number(process.env.AREA||208),ids=Array.from({length:16},(_,i)=>'P'+(i+1))
const game=districtGame({ids,teams:ids.map((_,i)=>i>>2),size:4,area,seed:82,count:40})
const loot=new Map(),times=[],air=[],ground=[],hash=process.env.DIGEST?createHash('sha256'):null
const original=R.World.prototype.step
const queries={},methods=new Map()
if(process.env.QUERIES)for(const name of ['castRay','castShape','intersectionWithShape']){
 const saved=R.World.prototype[name]
 methods.set(name,saved);queries[name]=0
 R.World.prototype[name]=function(...args){queries[name]++;return saved.apply(this,args)}
}
const translation=R.RigidBody.prototype.translation
if(process.env.QUERIES){queries.translation=0;R.RigidBody.prototype.translation=function(...args){queries.translation++;return translation.apply(this,args)}}
let steps=0,airSteps=0
R.World.prototype.step=function(...args){steps++;return original.apply(this,args)}
const solver={},solverMethods=[]
// Opt-in only: wall time inside the two public Rapier operations, not thread
// CPU. It may include scheduler pauses and profiler overhead.
if(process.env.SOLVER_PROFILE==='1')for(const [proto,name] of [
 [R.World.prototype,'step'],[R.KinematicCharacterController.prototype,'computeColliderMovement']
]){
 const saved=proto[name],data=solver[name]={calls:0,ms:0,tick:0,air:[],ground:[]}
 solverMethods.push([proto,name,saved])
 proto[name]=function(...args){const start=performance.now();try{return saved.apply(this,args)}finally{const ms=performance.now()-start;data.calls++;data.ms+=ms;data.tick+=ms}}
}
const enabled=R.Collider.prototype.isEnabled
if(process.env.QUERIES){queries.isEnabled=0;R.Collider.prototype.isEnabled=function(...args){queries.isEnabled++;return enabled.apply(this,args)}}
const cpu=process.env.PROFILE?process.threadCpuUsage():null
try{
 for(let t=0;t<600;t++){
   const start=performance.now(),priorSteps=steps,reports=[]
   let falling=0
   for(const [i,id] of ids.entries()){
     const commands=Array.from({length:3},(_,j)=>({n:t*3+j+1,a:.45*Math.sin(t/60+i),b:-.3,y:i*Math.PI/8,f:t%120===0?2:0}))
     game.receive(id,{commands,view:game.state.t,loot:loot.get(id)})
   }
   game.step()
   const batch=process.env.BATCH&&game.reports?.(id=>loot.get(id))
   for(const id of ids){
     const r=batch?batch[id]:game.report(id,loot.get(id))
     assert.equal(r.players.length,40)
     assert.ok(r.me.at.every(Number.isFinite))
     assert.equal(r.me.ack,3*(t+1))
     loot.set(id,r.lootVersion)
     if(r.me.falling)falling++
     if(hash)reports.push(r)
   }
   const elapsed=performance.now()-start
   times.push(elapsed);(falling?air:ground).push(elapsed)
   if(falling)airSteps+=steps-priorSteps
   for(const data of Object.values(solver)){(falling?data.air:data.ground).push(data.tick);data.tick=0}
   if(hash)hash.update(JSON.stringify(reports))
 }
 assert.equal(game.state.t,600,'round must run through the measurement window')
 const usage=cpu&&process.threadCpuUsage(cpu)
 const cpuMs=usage&&+( (usage.user+usage.system)/1000 ).toFixed(3)
 const roofs=terrain(area).level.roofMeshes
 const meshBytes=roofs&&[...roofs.values()].reduce((n,[v,i])=>n+v.byteLength+i.byteLength,0)
 const p=(a,q)=>a.length?+a.slice().sort((x,y)=>x-y)[Math.floor(a.length*q)].toFixed(3):null,r=v=>+v.toFixed(3)
 console.log(JSON.stringify({area,humans:ids.length,bots:40-ids.length,ticks:times.length,alive:game.state.alive,
   totalMs:r(times.reduce((a,b)=>a+b,0)),p50:p(times,.5),p95:p(times,.95),max:r(Math.max(...times)),
   airTicks:air.length,airP95:p(air,.95),groundP95:p(ground,.95),steps,airSteps,cpuMs:cpuMs??undefined,roofGroups:roofs?.size,roofMeshBytes:meshBytes,digest:hash?.digest('hex'),...(methods.size?{queries}:{}),...(solverMethods.length?{solver:Object.fromEntries(Object.entries(solver).map(([name,d])=>[name,{calls:d.calls,totalMs:r(d.ms),airP95:p(d.air,.95),groundP95:p(d.ground,.95),groundMax:d.ground.length?r(Math.max(...d.ground)):null}]))}:{})}))
}finally{for(const [proto,name,saved] of solverMethods)proto[name]=saved;R.World.prototype.step=original;for(const [name,method] of methods)R.World.prototype[name]=method;R.RigidBody.prototype.translation=translation;R.Collider.prototype.isEnabled=enabled;game.close()}
