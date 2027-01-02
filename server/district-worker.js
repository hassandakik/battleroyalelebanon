// One district match per thread. Building terrain never delays other rooms.
import {parentPort,workerData} from 'node:worker_threads'
import {PerformanceObserver} from 'node:perf_hooks'
import {districtGame} from './district-game.js'
import {threadTime,cpuSince} from './thread-time.js'
import {solverProfile} from './solver-profile.js'
import {districtCapture} from './district-replay.js'
const measureSolver=!!workerData.profile&&process.env.BRL_SOLVER_PROFILE==='1'
const game=districtGame({...workerData,profilePhysics:!!workerData.profile&&process.env.BRL_PHYSICS_PROFILE==='1'}),loot={}
// Profile records are opt-in, bounded and never added to player reports.
const capture=workerData.captureReplay?districtCapture(workerData):null
const gc=[],collect=entries=>{
 for(const e of entries){
   if(gc.length<256)gc.push([e.startTime,e.startTime+e.duration])
   else gcOverflow++
 }
}
let gcOverflow=0,ordersMs=0,orderCount=0,lastSendMs=0
const observer=workerData.profile&&new PerformanceObserver(list=>collect(list.getEntries()))
if(observer)observer.observe({entryTypes:['gc']})
function shutdown(){
 parentPort.off('message',receive)
 if(observer)observer.disconnect()
 try{game.close()}finally{parentPort.close()}
}
// Everybody the host hears about: those who started, and whoever arrived late.
const ids=[...workerData.ids]
// Squad places go to the host only when one more squad has been placed.
let placed=-1
const publish=(start,profile)=>{
 const packing=profile&&performance.now(),packCpu=profile&&threadTime()
 const frame={winner:game.state.winner,t:game.state.t,teams:game.state.teams,
   players:ids.flatMap(id=>{const p=game.state.players.find(q=>q.id===id);return p?[{id,team:p.team,x:p.x,z:p.z,hp:p.hp,kills:p.kills,bot:p.bot}]:[]}),
   reports:game.reports(id=>loot[id])}
 const places=game.state.places,count=places?Object.keys(places).length:placed
 if(count!==placed){placed=count;frame.places={...places}}
 if(profile){
   collect(observer.takeRecords())
   const at=performance.now(),cpu=cpuSince(packCpu)
   frame.profile={...profile,at,cost:at-start,t:frame.t,packMs:at-packing,packCpuMs:cpu,
     ordersMs,orderCount,previousSendMs:lastSendMs,gc:gc.splice(0),gcOverflow}
   gcOverflow=ordersMs=orderCount=0
 }
 if(capture)frame.capture=frame.t===0?capture.start(frame.reports):capture.step(frame.t,frame.reports)
 parentPort.postMessage(frame)
 if(profile)lastSendMs=performance.now()-frame.profile.at
 if(frame.winner!==null)shutdown()
}
function receive([op,id,data]){
 if(game.state.winner!==null)return
 if(op==='close')return shutdown()
 if(op==='step'){
   if(observer){
     const start=performance.now(),profile={start,queueMs:start-id,humanMs:0,botMs:0,humanCpuMs:0,botCpuMs:0,commandAttempts:0,peakAttempts:0}
     if(measureSolver)profile.solver=solverProfile(()=>game.step(profile))
     else game.step(profile)
     publish(start,profile)
   }else{game.step();publish()}
 }
 else if(op==='release'){game.release(id);capture?.release(id)}
 else if(op==='admit'){if(game.admit(id)!==null){capture?.admit();if(!ids.includes(id))ids.push(id)}}
 else{
   const start=observer&&performance.now()
   loot[id]=data.loot;game.receive(id,data);capture?.receive(id,data)
   if(observer){ordersMs+=performance.now()-start;orderCount++}
 }
}
// The host can cancel as soon as it sees tick zero. Publish it after
// asynchronous module evaluation has finished and the listener is ready.
setImmediate(()=>{
 parentPort.on('message',receive)
 publish()
})
