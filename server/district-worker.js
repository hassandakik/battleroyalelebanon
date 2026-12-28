// One district match per thread. Building terrain never delays other rooms.
import {parentPort,workerData} from 'node:worker_threads'
import {PerformanceObserver} from 'node:perf_hooks'
import {districtGame} from './district-game.js'
const game=districtGame(workerData),loot={}
// Profile records are opt-in, bounded and never added to player reports.
const gc=[],collect=entries=>{
 for(const e of entries){
   if(gc.length<256)gc.push([e.startTime,e.startTime+e.duration])
   else gcOverflow++
 }
}
let gcOverflow=0,ordersMs=0,orderCount=0,lastSendMs=0
const observer=workerData.profile&&new PerformanceObserver(list=>collect(list.getEntries()))
if(observer)observer.observe({entryTypes:['gc']})
const publish=(start,profile)=>{
 const packing=profile&&performance.now()
 const frame={winner:game.state.winner,t:game.state.t,
   players:workerData.ids.map(id=>{const p=game.state.players.find(q=>q.id===id);return {id,team:p.team,x:p.x,z:p.z,hp:p.hp,kills:p.kills,bot:p.bot}}),
   reports:game.reports(id=>loot[id])}
 if(profile){
   collect(observer.takeRecords())
   const at=performance.now()
   frame.profile={...profile,at,cost:at-start,t:frame.t,packMs:at-packing,
     ordersMs,orderCount,previousSendMs:lastSendMs,gc:gc.splice(0),gcOverflow}
   gcOverflow=ordersMs=orderCount=0
 }
 parentPort.postMessage(frame)
 if(profile)lastSendMs=performance.now()-frame.profile.at
}
publish()
parentPort.on('message',([op,id,data])=>{
 if(op==='step'){
   if(observer){
     const start=performance.now(),profile={start,queueMs:start-id,humanMs:0,botMs:0}
     game.step(profile);publish(start,profile)
   }else{game.step();publish()}
 }
 else if(op==='release')game.release(id)
 else{
   const start=observer&&performance.now()
   loot[id]=data.loot;game.receive(id,data)
   if(observer){ordersMs+=performance.now()-start;orderCount++}
 }
})
