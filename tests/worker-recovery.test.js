import test from 'node:test'
import assert from 'node:assert/strict'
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
