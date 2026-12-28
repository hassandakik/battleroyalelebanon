// Exercise the actual deployment/room controller in an isolated DOM fixture.
// This is not a browser rendering, pointer or device test.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
const fields=new Map(),writes=new Map()
const el=id=>{
 if(!fields.has(id))fields.set(id,{hidden:true,dataset:{},replaceChildren(){},focus(){},textContent:'',value:''})
 return fields.get(id)
}
let moved
globalThis.location={href:'http://127.0.0.1:8080/Lebanon-South.html?area=100',search:'?area=100',protocol:'http:',hostname:'127.0.0.1',assign(url){moved=String(url)}}
globalThis.document={querySelector:()=>({content:'on'}),getElementById:id=>id==='region'?{}:el(id),addEventListener(){},body:{classList:{add(){}}}}
globalThis.addEventListener=()=>{}
globalThis.sessionStorage={getItem:k=>writes.get(k),setItem:(k,v)=>writes.set(k,v),removeItem:k=>writes.delete(k)}
const {deploy}=await import('../src/deploy.js')
const {placeOf}=await import('../src/region.js')
const context={begin(){},playing:()=>false,stop(){},notify(){},pausedUpdate(){}}
test('featured button displays server schedule and requests server choice; cross-page join retains session',async t=>{
 let calls=[],first=true
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   if(url==='/featured')return {ok:true,json:async()=>({area:200,next:201,remaining:90000})}
   const data=JSON.parse(options.body);calls.push(data)
   if(data.op==='hello')return {json:async()=>({id:'P1',key:'fixture'})}
   if(data.op==='queue'&&first){first=false;return {json:async()=>({code:'room',mode:'District',area:201})}}
   throw Error('Unexpected request')
 })
 el('squad').value='2';el('skill').selectedIndex=2
 const net=deploy(100,context);t.after(()=>net.shutdown())
 el('online').onclick()
 await wait(20)
 assert.ok(!el('featuredQueue').disabled)
 assert.match(el('featuredStatus').textContent,new RegExp(placeOf(200).name))
 assert.ok(el('featuredStatus').textContent.includes('Next: '+placeOf(201).name))
 el('featuredQueue').onclick();await wait(50)
 assert.deepEqual(calls.map(c=>c.op),['hello','queue'])
 assert.deepEqual(calls[1],{op:'queue',mode:'District',size:2,cap:16,area:100,transport:true,skill:2,featured:true,key:'fixture'})
 assert.equal(moved,'http://127.0.0.1:8080/Lebanon-Training.html?area=201')
 assert.deepEqual(JSON.parse(writes.get('brl.room.1')),{key:'fixture',id:'P1'})
})
test('schedule failure does not prevent manual district selection or expose an enabled featured action',async t=>{
 fields.clear();writes.clear();moved=undefined
 const calls=[]
 t.mock.method(globalThis,'fetch',async(url,options)=>{
   if(url==='/featured')return {ok:false}
   const data=JSON.parse(options.body);calls.push(data)
   if(data.op==='hello')return {json:async()=>({id:'P1',key:'fixture'})}
   if(data.op==='queue')return {json:async()=>({code:'room',mode:'District',area:100,waiting:{need:1,seconds:0},messages:[]})}
   if(data.op==='leave')return {json:async()=>({id:'P1'})}
   throw Error('Unexpected request')
 })
 el('squad').value='1';el('skill').selectedIndex=0
 const net=deploy(100,context);t.after(()=>net.shutdown())
 el('online').onclick();await wait(20)
 assert.ok(el('featuredQueue').disabled)
 assert.match(el('featuredStatus').textContent,/unavailable/)
 el('queue').onclick();await wait(50)
 assert.equal(calls[1].area,100);assert.equal(calls[1].featured,undefined)
 assert.equal(el('queueWait').textContent,'Waiting for 1 more player')
 assert.equal(el('queueWait').hidden,false)
 assert.equal(moved,undefined)
})
