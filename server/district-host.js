import {Worker} from 'node:worker_threads'
import {places} from '../src/geo.js'
import {check} from '../src/orders.js'
// 0 to 26 are single districts. 100 to 111 start from a town on the connected south.
export const known=area=>Number.isInteger(area)&&(area>=0&&area<places.length||area>=100&&area<112||area>=200&&area<200+places.length)
// A shared UTC start schedule, independent of the local match clock.
const slotMs=20*60*1000
const stopGraceMs=10000
export function featured(now){
 const count=places.length,slot=Math.floor(now/slotMs)
 // A full cycle visits every national start in its original index order.
 const area=i=>200+i%count
 return {area:area(slot),next:area(slot+1),remaining:(slot+1)*slotMs-now}
}
// Same interface as districtGame, run in a separate thread.
export function districts(limit=6,WorkerImpl=Worker,measure=null,measureReplay=null){
 let running=0
 return {known,featured,available:()=>running<limit,count:area=>area>=100?40:20,start(cfg){
   if(running>=limit)throw Error('All district servers are busy')
   const state={mode:'District',t:0,winner:null,failed:false,places:{},players:cfg.ids.map((id,i)=>({id,team:cfg.teams[i],hp:0,kills:0,bot:false}))}
   const worker=new WorkerImpl(new URL('./district-worker.js',import.meta.url),{workerData:{...cfg,...(measure?{profile:true}:{}),...(measureReplay?{captureReplay:true}:{})}})
   running++
   const forwarded=new Map(),knownLoot=new WeakMap()
   let reports={},ready=false,due=0,open=true,stopTimer
   function close(){
     if(!open)return
     open=false
     // Let the worker finish module startup and dispose its own physics.
     // Bound the wait if a damaged worker cannot process the message.
     stopTimer=setTimeout(()=>worker.terminate(),stopGraceMs)
     stopTimer.unref()
     worker.postMessage(['close'])
   }
   worker.on('message',m=>{
     if(!open)return
     if(due)due--
     if(measure&&m.profile)measure(cfg.seed,m.profile,performance.now())
     if(measureReplay&&m.capture)measureReplay(m.capture)
     ready=true;reports=m.reports
     Object.assign(state,{t:m.t,winner:m.winner,players:m.players,teams:m.teams})
     // The order squads went out in, for ranked results. Sent when it changes.
     if(m.places)state.places=m.places
     // Keep the final report while the worker closes its physics worlds.
     if(m.winner!==null)open=false
   })
   worker.on('error',error=>{
     if(!open)return
     console.warn('District match stopped:',error.message)
     if(state.winner===null){state.winner=-1;state.failed=true}
     close()
   })
   worker.once('exit',code=>{
     clearTimeout(stopTimer)
     // A closing thread still owns its native memory and capacity slot.
     running--
     if(!open)return
     open=false
     console.warn('District match worker exited before reporting a result:',code)
     if(state.winner===null){state.winner=-1;state.failed=true}
   })
   return {state,close,
     // A thread that falls behind skips ticks instead of building a backlog.
     step(){if(ready&&open&&due<4){due++;worker.postMessage(measure?['step',performance.now()]:['step'])}},
     receive(id,data){
       if(data===undefined)return
       check(data)
       if(!ready||!open)return
       const {commands,view,loot}=data,ack=reports[id]?.me?.ack??0
       // The worker has already applied this prefix. Keep the intact
       // validated suffix and deliver view or loot changes even when
       // there are no new orders.
       let first=0
       while(first<commands.length&&commands[first].n<=ack)first++
       const prior=forwarded.get(id),same=prior&&prior.view===view&&prior.loot===loot
       if(same&&first===commands.length)return
       worker.postMessage(['orders',id,{commands:first?commands.slice(first):commands,view,loot}])
       if(!same)forwarded.set(id,{view,loot})
     },
     report(id,loot){
       const r=reports[id]
       if(!r||r.loot===undefined||r.lootVersion!==loot)return r
       let compact=knownLoot.get(r)
       if(!compact){compact={...r,loot:undefined};knownLoot.set(r,compact)}
       return compact
     },
     release(id){forwarded.delete(id);delete reports[id];const p=state.players.find(q=>q.id===id);if(p)p.bot=true;if(open)worker.postMessage(['release',id])},
     // A match with respawns seats a late arrival in a bot's place; the thread answers with their first report.
     ...(cfg.bout?{
       seat:()=>ready&&open&&state.winner===null&&state.players.filter(p=>!p.bot).length<(cfg.count||20),
       admit(id){
         const p=state.players.find(q=>q.id===id)
         if(p)p.bot=false;else state.players.push({id,team:null,hp:0,kills:0,bot:false})
         worker.postMessage(['admit',id])
       }
     }:{})
   }
 }}
}
