// Loopback application-level fault injection. No outside connections.
import {local} from '../server/local.js'
import {unpack} from '../src/wire.js'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import assert from 'node:assert/strict'
const server=local()
await once(server,'listening')
async function post(command){
 const r=await fetch('http://127.0.0.1:'+server.address().port+'/match',{
   method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)
 })
 assert.equal(r.status,200)
 return r.json()
}
try{
 const a=await post({op:'hello'}),b=await post({op:'hello'})
 const {code}=await post({op:'create',key:a.key,size:1,mode:'FFA',cap:8})
 await post({op:'join',code,key:b.key})
 const {round}=await post({op:'start',key:a.key})
 let latest=0,delayed=0,skipped=0,lost=0,received=0
 async function move(seq,dx){
   if(seq%10===0){skipped++;return}
   await sleep(seq%5===1?280:40)
   const r=await post({op:'poll',round,key:a.key,seq,input:{dx,dz:0,yaw:1,fire:false}})
   if(seq%11===0){lost++;return}
   await sleep(40)
   if(r.ack>seq)delayed++
   assert.ok(r.ack>=latest)
   latest=r.ack;received++
 }
 const inflight=[]
 for(let seq=1;seq<=100;seq++){
   inflight.push(move(seq,Math.sign(Math.cos(seq/12))))
   await sleep(100)
 }
 await Promise.all(inflight)
 assert.equal(skipped,10);assert.equal(lost,9);assert.equal(received,81)
 assert.ok(delayed>0)
 await sleep(600)
 const read=async()=>unpack((await post({op:'poll',key:b.key})).game).players.find(q=>q.id===a.id)
 const idle=await read()
 await sleep(800)
 const next=await read()
 assert.equal(next.x,idle.x);assert.equal(next.z,idle.z)
 const recovered=await post({op:'poll',round,key:a.key,seq:101,input:{dx:0,dz:1,yaw:0,fire:false}})
 assert.equal(recovered.ack,101)
 assert.equal(recovered.code,code)
 const p=unpack(recovered.game).players.find(q=>q.id===a.id)
 assert.deepEqual([p.x,p.z,p.hp],[next.x,next.z,next.hp])
 // A freshly arrived input cannot be applied retroactively, even when
 // a long synchronous host task spans more than five simulation ticks.
 await sleep(600)
 const before=await post({op:'poll',key:b.key})
 const actor=r=>unpack(r.game).players.find(q=>q.id===a.id)
 server.prependOnceListener('request',()=>Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,277))
 const after=await post({op:'poll',round,key:a.key,seq:102,input:{dx:1,dz:0,yaw:2,fire:true}})
 assert.equal(after.ack,102)
 assert.ok(after.tick-before.tick>=5)
 for(const field of ['x','z','yaw','ammo'])assert.equal(actor(after)[field],actor(before)[field])
 await sleep(120)
 const fresh=await post({op:'poll',key:b.key})
 assert.equal(actor(fresh).yaw,2)
 assert.ok(actor(fresh).ammo<actor(before).ammo)
 console.log({delayed,skipped,lost,received,recovered:recovered.ack,priorTicks:after.tick-before.tick})
}finally{server.close();server.closeAllConnections()}
