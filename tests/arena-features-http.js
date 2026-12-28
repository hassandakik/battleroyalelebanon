// Exercise the actual loopback room endpoint and compact snapshot transport.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {local} from '../server/local.js'
import {unpack} from '../src/wire.js'
import {waypoint} from '../src/round.js'

const host=local()
await once(host,'listening')
const origin='http://127.0.0.1:'+host.address().port
async function post(data,status=200){
 const response=await fetch(origin+'/match',{
   method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)
 })
 const value=await response.json()
 assert.equal(response.status,status,value.error)
 return value
}
async function guest(){
 const {key}=await post({op:'hello'})
 return (op,data={},status=200)=>post({key,op,...data},status)
}
try{
 const a=await guest(),b=await guest(),c=await guest(),d=await guest()
 const cfg={mode:'Control',size:2,cap:10}
 const pending=await a('queue',cfg)
 const initial=await a('start')
 assert.equal(initial.game.mode,'Control')
 await a('poll')
 let joined=await b('live',cfg)
 assert.equal(joined.code,pending.code)
 assert.equal(joined.round,initial.round)
 assert.equal(unpack(joined.game).players.find(p=>p.id===joined.id)?.bot,0)
 const blocked=await c('live',cfg)
 await a('block',{id:blocked.id})
 await c('leave')
 await c('live',cfg,400)
 await d('live',{...cfg,mode:'Circuit'},400)
 const second=await d('live',cfg)
 assert.equal(second.round,initial.round)
 assert.ok(unpack(second.game).players.some(p=>p.id===second.id))
 assert.equal((await a('poll')).round,initial.round)
 // Clear the other human seats, then drive toward the actual objective
 // through the command API. Remaining bots can contest or score.
 await b('leave');await d('leave')
 let state=unpack((await a('poll')).game)
 const end=performance.now()+16000
 for(let seq=1;performance.now()<end&&!Object.values(state.scores).some(Boolean);seq++){
   const me=state.players.find(p=>p.id===initial.id)
   const goal=waypoint(me,state.objective)
   const dx=goal.x-me.x,dz=goal.z-me.z,len=Math.max(1,Math.hypot(dx,dz))
   const result=await a('poll',{round:initial.round,seq,input:{dx:dx/len,dz:dz/len,yaw:Math.atan2(dx,dz)}})
   state=unpack(result.game)
   await wait(70)
 }
 assert.ok(Object.values(state.scores).some(Boolean),'No authority objective score in 16 seconds')
 console.log('Arena HTTP: published match, same-round live seats, block/mode isolation and real authority objective score',state.scores)
 await a('leave')
 // New unranked FFA room: a second client joins via the real endpoint.
 const e=await guest(),f=await guest(),ffa={mode:'FFA',size:1,cap:8}
 const queued=await e('queue',ffa),startedFFA=await e('start')
 const admitted=await f('live',ffa),live=unpack(admitted.game)
 assert.equal(admitted.code,queued.code)
 assert.equal(admitted.round,startedFFA.round)
 const entrant=live.players.find(p=>p.id===admitted.id)
 assert.ok(entrant&&!entrant.bot&&entrant.hp===100&&entrant.kills===0)
 assert.equal(live.scores[entrant.team],0)
 assert.equal((await e('poll')).round,startedFFA.round)
 await f('leave');await e('leave')
 console.log('FFA HTTP: same-round live admission with a fresh zero-score seat')
}finally{
 host.close();host.closeAllConnections()
}
