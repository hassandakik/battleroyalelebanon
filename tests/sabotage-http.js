// Two clients play one Sabotage round through the real loopback room
// endpoint: the server alone decides the plant, the fuse and the defuse.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {local} from '../server/local.js'
import {unpack} from '../src/wire.js'
import {waypoint,sites,sabotage as S,usable} from '../src/round.js'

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
 const {key,id}=await post({op:'hello'})
 return Object.assign((op,data={},status=200)=>post({key,op,...data},status),{id})
}
try{
 const a=await guest(),d=await guest(),cfg={mode:'Sabotage',size:1,cap:8}
 const {code}=await a('create',cfg)
 await d('join',{code})
 const started=await a('start'),round=started.round
 let state=unpack(started.game)
 assert.equal(state.mode,'Sabotage')
 assert.deepEqual(state.players.map(p=>[p.id,p.team,p.bot]),[[a.id,0,0],[d.id,1,0]])
 assert.equal(state.sabotage.charge.carrier,a.id)
 await a('poll',{round,seq:1,input:{dx:0,dz:0,yaw:0,use:'yes'}},400)
 await d('live',cfg,400)
 let seq=1
 // Walk to a goal with the shared route finder, then hold Use there.
 async function drive(who,goal,ready,done,limit){
   const end=performance.now()+limit
   while(performance.now()<end&&!done(state)){
     const me=state.players.find(p=>p.id===who.id)
     const use=ready(state,me),next=waypoint(me,goal(state)),dx=next.x-me.x,dz=next.z-me.z,len=Math.max(1,Math.hypot(dx,dz))
     state=unpack((await who('poll',{round,seq:++seq,input:{dx:use?0:dx/len,dz:use?0:dz/len,yaw:Math.atan2(dx,dz),use}})).game)
     await wait(40)
   }
   assert.ok(done(state),'Server did not confirm the action in '+limit/1000+' seconds')
 }
 const inside=(s,me)=>usable(s.sabotage,me)&&Math.hypot(me.x-sites[0].x,me.z-sites[0].z)<1.5
 await drive(a,()=>sites[0],inside,s=>s.sabotage.charge.planted,30000)
 const {charge,clock}=state.sabotage
 assert.deepEqual([charge.site,charge.carrier],[0,null])
 assert.ok(clock<=S.fuse&&clock>S.fuse-40,'fuse '+clock)
 assert.equal(state.events[0].note,a.id+' planted at A')
 console.log('Sabotage HTTP: server-confirmed plant at A on tick',state.t,'fuse',clock)
 // The attacker's own Use input cannot defuse. The defender's can.
 state=unpack((await a('poll',{round,seq:++seq,input:{dx:0,dz:0,yaw:0,use:true}})).game)
 await wait(300)
 state=unpack((await d('poll')).game)
 assert.equal(state.sabotage.progress,0)
 await drive(d,s=>s.sabotage.charge,(s,me)=>usable(s.sabotage,me),s=>s.sabotage.last!==null,S.fuse*50)
 assert.deepEqual([state.sabotage.last,state.scores,state.winner],[{team:1,how:'defused'},{0:0,1:1},null])
 console.log('Sabotage HTTP: server-confirmed defuse, round score',state.scores)
 // The same room moves on to round two by itself.
 const end=performance.now()+8000
 while(performance.now()<end&&state.sabotage.round<2){await wait(100);state=unpack((await a('poll')).game)}
 assert.deepEqual([state.sabotage.round,state.sabotage.charge.planted,state.sabotage.pause],[2,false,0])
 assert.ok(state.players.every(p=>p.hp===100))
 await a('leave');await d('leave')
 console.log('Sabotage HTTP: two clients, server-authoritative plant, fuse, defuse and next round passed')
}finally{
 host.close();host.closeAllConnections()
}
