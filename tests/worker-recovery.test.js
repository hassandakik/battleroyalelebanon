import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {Worker} from 'node:worker_threads'
import {setTimeout as sleep} from 'node:timers/promises'
import {districts} from '../server/district-host.js'
import {hub} from '../server/hub.js'

test('terminating a live national worker clears stale snapshots and permits a fresh match',async t=>{
 let worker
 class Observed extends Worker{
   constructor(...args){super(...args);worker=this}
 }
 const pool=districts(1,Observed),h=hub(null,pool)
 t.after(()=>worker?.terminate())
 const hello=()=>h.request({op:'hello'})
 const a=hello(),b=hello()
 const post=(p,op,more={})=>h.request({key:p.key,op,...more})
 async function launch(){
   const {code}=post(a,'create',{mode:'District',size:2,cap:16,area:208,skill:1})
   post(b,'join',{code})
   post(a,'start')
   for(let i=0;i<1200;i++){
     h.advance()
     if(i%20===0)post(b,'poll')
     if(post(a,'poll').duty)return code
     await sleep(50)
   }
   assert.fail('Worker never reported a playable match')
 }
 const old=await launch()
 assert.ok(post(b,'poll').duty)
 await worker.terminate()
 h.advance()
 assert.equal(pool.available(),true)
 assert.equal(h.rooms.has(old),false)
 for(const p of [a,b])assert.deepEqual(post(p,'poll'),{id:p.id})
 const next=await launch()
 assert.notEqual(next,old)
 assert.equal(post(b,'poll').code,next)
 post(a,'leave');post(b,'leave')
 assert.equal(pool.available(),true)
})

test('district host drops only orders the worker has already acknowledged',()=>{
 let worker
 class Observed extends EventEmitter{
   constructor(){super();worker=this;this.sent=[]}
   postMessage(data){this.sent.push(data)}
   terminate(){}
 }
 const pool=districts(1,Observed)
 const match=pool.start({area:208,ids:['P1'],teams:[0],size:1})
 try{
   const order=n=>({n,a:0,b:-.5,y:0,f:0})
   worker.emit('message',{t:1,winner:null,players:[],reports:{P1:{me:{ack:12}}}})
   const batch={commands:[order(9),order(12),order(13),order(14)],view:1,loot:7}
   match.receive('P1',batch)
   assert.deepEqual(worker.sent[0],['orders','P1',{...batch,commands:[order(13),order(14)]}])
   assert.equal(batch.commands.length,4)
   // A retry still carries the client's view and known loot even if
   // every motion command in the packet has already been processed.
   match.receive('P1',{commands:[order(11)],view:2,loot:8})
   assert.deepEqual(worker.sent[1],['orders','P1',{commands:[],view:2,loot:8}])
   assert.throws(()=>match.receive('P1',{commands:[{...order(9),a:NaN}]}),/Invalid commands/)
   assert.equal(worker.sent.length,2)
   // A duplicated poll with no new input or metadata need not wake the worker.
   match.receive('P1',{commands:[order(12)],view:2,loot:8})
   assert.equal(worker.sent.length,2)
   match.receive('P1',{commands:[],view:2,loot:9})
   assert.deepEqual(worker.sent[2],['orders','P1',{commands:[],view:2,loot:9}])
   match.receive('P1',{commands:[order(15)],view:2,loot:9})
   assert.deepEqual(worker.sent[3],['orders','P1',{commands:[order(15)],view:2,loot:9}])
 }finally{match.close()}
})
