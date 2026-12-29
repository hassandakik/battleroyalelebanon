// Isolated client. No real network or credentials.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const fields={}
const el=id=>fields[id]??={dataset:{},replaceChildren(){},textContent:''}
globalThis.location={search:''}
globalThis.addEventListener=()=>{}
globalThis.document={getElementById:el,addEventListener(){}}
const {rooms}=await import('../src/rooms.js')
const session={key:'fixture',id:'P2'}
function fixture(t,respond){
 const calls=[]
 t.mock.method(globalThis,'fetch',async(_,options)=>{
   const {op}=JSON.parse(options.body)
   calls.push(op)
   const data=respond(op,calls.length)
   return {json:async()=>data}
 })
 const client=rooms(()=>({}),()=>null,()=>{},()=>{},()=>{},{area:9,outgoing:()=>null})
 t.after(()=>client.shutdown())
 return {client,calls}
}
test('lost initial poll after an invite retries without replaying the join',async t=>{
 const {client,calls}=fixture(t,(op,n)=>{
   if(n===1)throw new DOMException('timed out','TimeoutError')
   return {mode:'District',area:9,code:'fixture',messages:[]}
 })
 client.resume(session)
 for(let n=0;n<60&&!client.connected();n++)await wait(25)
 assert.ok(client.connected())
 assert.deepEqual(calls.slice(0,2),['poll','poll'])
 assert.ok(calls.every(op=>op==='poll'))
 assert.equal(el('members').hidden,false)
 assert.equal(el('roomError').textContent,'')
})
test('an expired session is final',async t=>{
 const {client,calls}=fixture(t,()=>({error:'Session expired'}))
 client.resume(session)
 await wait(800)
 assert.deepEqual(calls,['poll'])
 assert.equal(client.connected(),false)
})
test('abandoned invite cannot reconnect after shutdown',async t=>{
 const {client,calls}=fixture(t,()=>{throw TypeError('offline')})
 client.resume(session)
 await wait(20)
 client.shutdown()
 await wait(700)
 assert.deepEqual(calls,['poll'])
})
test('an offline invite stops after two additional polls',async t=>{
 const {client,calls}=fixture(t,()=>{throw TypeError('offline')})
 client.resume(session)
 await wait(1900)
 assert.deepEqual(calls,['poll','poll','poll'])
 assert.equal(client.connected(),false)
 assert.equal(el('roomError').textContent,'offline')
})
test('a transport failure on join never repeats a side effect',async t=>{
 const {client,calls}=fixture(t,op=>{
   if(op==='hello')return session
   throw TypeError('offline')
 })
 el('invite').value='fixture'
 el('join').onclick()
 await wait(800)
 assert.deepEqual(calls,['hello','join'])
 assert.equal(client.connected(),false)
})

test('a delayed district result cannot unlock a rematch that is already loading',async t=>{
 const timers=[]
 t.mock.method(globalThis,'setInterval',fn=>{timers.push(fn);return 0})
 const lobby={mode:'District',area:9,code:'fixture',host:session.id,size:1,messages:[]}
 const ended={...lobby,round:'old',tick:12,duty:{winner:0}}
 const loading={...lobby,round:'new',tick:13,loading:true}
 const received=[],signals=[]
 let send,deliver
 t.mock.method(globalThis,'fetch',async()=>{const reply=send;return {json:()=>reply}})
 const client=rooms(()=>({}),()=>null,()=>{},()=>{},message=>signals.push(message),{
   area:9,outgoing:()=>null,receive:(_,id,round)=>received.push([id,round])
 })
 t.after(()=>client.shutdown())
 el('headline').textContent='Last squad standing'
 el('pingOpt').checked=true
 send={...ended,tick:10,duty:{winner:null}}
 client.resume(session)
 await new Promise(setImmediate)
 assert.equal(client.live(),true)

 send=new Promise(resolve=>{deliver=resolve})
 const delayed=timers[1]()
 send=loading
 await timers[1]()
 assert.equal(el('headline').textContent,'Preparing the district…')
 assert.equal(el('launch').hidden,true)

 const ping={type:'pings',from:'P1',x:10,z:12}
 deliver({...ended,messages:[ping]})
 await delayed
 assert.deepEqual(signals,[ping])
 assert.equal(el('headline').textContent,'Preparing the district…')
 assert.equal(el('launch').hidden,true)
 assert.deepEqual(received,[[session.id,'old']])

 // End and Launch can be answered in the same server tick.
 send={...ended,tick:13}
 await timers[1]()
 assert.equal(el('launch').hidden,true)

 send={...loading,loading:false,duty:{winner:null}}
 await timers[1]()
 assert.deepEqual(received,[[session.id,'old'],[session.id,'new']])
 assert.equal(el('headline').textContent,'Match continues')

 send=loading
 await timers[1]()
 assert.equal(el('headline').textContent,'Match continues')
})
