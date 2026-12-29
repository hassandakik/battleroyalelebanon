// True loopback room protocol, with the new flight capability.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {local} from '../server/local.js'
const server=local(0,undefined,':memory:');await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
const request=async data=>{
 const r=await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify(data)})
 const body=await r.json();assert.equal(r.status,200,body.error);return body
}
try{
 const [a,b]=await Promise.all([request({op:'hello'}),request({op:'hello'})])
 const room=await request({op:'create',key:a.key,mode:'District',size:1,cap:16,area:200,skill:1,transport:true})
 const legacy=await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({op:'join',key:b.key,code:room.code})})
 assert.equal(legacy.status,400)
 await request({op:'join',key:b.key,code:room.code,transport:true});await request({op:'start',key:a.key})
 let first,second
 for(let i=0;i<100;i++){
   first=await request({op:'poll',key:a.key});second=await request({op:'poll',key:b.key})
   if(first.duty&&second.duty)break
   await wait(100)
 }
 assert.ok(first.duty&&second.duty)
 assert.equal(first.duty.me.boarded,true);assert.equal(second.duty.me.boarded,true)
 assert.deepEqual(first.duty.plane,second.duty.plane)
 const version=first.duty.lootVersion
 const respond=(p,loot)=>request({op:'poll',key:p.key,round:first.round,duty:{commands:[],view:first.duty.t,loot}})
 const burst=await Promise.all([respond(a,version),respond(b,-1),respond(a,version),respond(b,-1)])
 for(const [i,r] of burst.entries()){
   assert.equal(r.id,i%2?b.id:a.id)
   assert.equal(r.round,first.round)
   assert.equal(r.duty.lootVersion,version)
   if(i%2)assert.ok(r.duty.loot.length>0)
   else assert.equal(r.duty.loot,undefined)
 }
 const input={commands:[{n:1,a:0,b:0,y:0,f:2}],view:first.duty.t,loot:first.duty.lootVersion}
 await request({op:'poll',key:a.key,round:first.round,duty:input})
 for(let i=0;i<50;i++){
   first=await request({op:'poll',key:a.key})
   if(!first.duty.me.boarded)break
   await wait(100)
 }
 assert.equal(first.duty.me.boarded,false);assert.equal(first.duty.me.falling,true);assert.equal(first.duty.me.chute,false)
 assert.equal((await request({op:'poll',key:b.key})).duty.me.boarded,true)
 for(let i=0;i<100;i++){
   second=await request({op:'poll',key:b.key})
   if(!second.duty.me.boarded)break
   await wait(200)
 }
 assert.equal(second.duty.me.boarded,false);assert.equal(second.duty.me.hp,100)
 await request({op:'leave',key:a.key});await request({op:'leave',key:b.key})
 console.log('Shared national flight, manual departure and silent deadline passed over loopback HTTP')
}finally{server.closeAllConnections();server.close()}
