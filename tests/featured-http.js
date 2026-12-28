// Real loopback HTTP, including a started national authority worker.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {local} from '../server/local.js'
const slot=1200000
let time=slot-1
const server=local(0,undefined,':memory:',{now:()=>time})
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
const send=(data,origin=base)=>fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin},body:JSON.stringify(data)})
const request=async data=>{const r=await send(data);const value=await r.json();assert.equal(r.status,200,value.error);return value}
const schedule=async()=>{const r=await fetch(base+'/featured');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');return r.json()}
try{
 assert.equal((await fetch(base+'/featured',{headers:{Origin:'https://untrusted.example'}})).status,403)
 assert.equal((await fetch(base+'/featured',{method:'POST'})).status,404)
 const start=await schedule()
 assert.deepEqual(start,{area:200,next:201,remaining:1})
 const [a,b,c]=await Promise.all(Array.from({length:3},()=>request({op:'hello'})))
 const config={mode:'District',size:1,cap:16,area:9,skill:1}
 const room=await request({op:'queue',key:a.key,...config,featured:true})
 assert.equal(room.area,200)
 assert.deepEqual(room.waiting,{need:1,seconds:0})
 assert.equal((await request({op:'queue',key:b.key,...config,featured:true})).code,room.code)
 time=slot
 assert.deepEqual(await schedule(),{area:201,next:202,remaining:slot})
 const other=await request({op:'queue',key:c.key,...config,featured:true})
 assert.equal(other.area,201);assert.notEqual(other.code,room.code)
 let snapshot
 for(let i=0;i<100;i++){
   const first=await request({op:'poll',key:a.key,roster:true})
   const second=await request({op:'poll',key:b.key,roster:true})
   assert.equal(first.area,200);assert.equal(second.area,200)
   if(first.duty&&second.duty){snapshot=first;break}
   await wait(200)
 }
 assert.ok(snapshot?.duty,'National worker did not produce a snapshot')
 assert.equal(snapshot.waiting,undefined)
 assert.equal((await request({op:'poll',key:c.key})).area,201)
 await request({op:'leave',key:a.key});await request({op:'leave',key:b.key});await request({op:'leave',key:c.key})
 console.log('Featured HTTP: origin, no-store, exact boundary, cross-district isolation and two-client national worker snapshot passed')
}finally{server.close();server.closeAllConnections()}
