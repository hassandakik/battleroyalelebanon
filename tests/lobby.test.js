import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {lobbyPage} from '../tools/lobby-build.js'
import {launchAddress,launchIntent,lobbyStatus,roomCode} from '../src/lobby-routes.js'
import {budget} from '../src/performance.js'
import {timeout} from '../src/recovery.js'
import {hub} from '../server/hub.js'

test('first screen has no eager engine, physics, terrain or external bundle dependency',()=>{
 const page=lobbyPage('1234567890abcdef','Lebanon-Training.html')
 assert.ok(page.includes('id="offline"')&&page.includes('id="matchmaking"')&&page.includes('id="graphics"'))
 assert.ok(!/WebGPURenderer|WebAssembly|south\.bin|lebanon\.bin|three\/webgpu|rapier\.mjs|<script[^>]*src=/.test(page))
 assert.ok(gzipSync(page).length<12*1024,'First-screen transfer budget')
 for(const file of ['index.html','lobby.html']){
   const ids=[...readFileSync(file,'utf8').matchAll(/\bid="([^"]+)"/g)].map(m=>m[1])
   assert.equal(ids.length,new Set(ids).size,'Duplicate form identifier in '+file)
 }
})
test('launch selects the original routes and sanitizes unsupported configurations',()=>{
 const base='https://example.test/',game='Lebanon-Training.html'
 for(const area of [-1,0,26,100,111,200,226]){
   const url=launchAddress(base,game,{area,mode:area<0?'Control':'District',size:3,skill:2,menu:'bots',code:'not-a-public-param'})
   assert.equal(url.pathname,area>=100&&area<112?'/Lebanon-South.html':'/Lebanon-Training.html')
   assert.equal(url.searchParams.get('area'),area<0?null:String(area))
   assert.equal(url.searchParams.has('invite'),false)
   assert.deepEqual(launchIntent(url.search,area),{menu:'bots',mode:area<0?'Control':'District',size:3,skill:2})
 }
 assert.equal(launchIntent('?menu=invalid',-1),null)
 assert.deepEqual(launchIntent('?menu=online&mode=invalid&size=100&skill=-1',-1),{menu:'online',mode:'Royale',size:1,skill:1})
 assert.equal(roomCode(' ABCDEF1234 '),'abcdef1234');assert.equal(roomCode('bad'),'')
})
test('presence is human room membership, public waiters and actual matches, not idle sessions or bots',()=>{
 const h=hub(),a=h.request({op:'hello'}),b=h.request({op:'hello'}),idle=h.request({op:'hello'})
 const req=(p,op,more={})=>h.request({key:p.key,op,...more})
 const valid={mode:'TDM',size:2,cap:10}
 assert.deepEqual(h.presence(),{version:1,players:0,waiting:0,active:0})
 req(a,'queue',valid);req(b,'queue',valid)
 assert.deepEqual(h.presence(),{version:1,players:2,waiting:2,active:0})
 req(a,'start');assert.deepEqual(h.presence(),{version:1,players:2,waiting:0,active:1})
 req(b,'leave');assert.deepEqual(h.presence(),{version:1,players:1,waiting:0,active:1})
 req(a,'leave');assert.deepEqual(h.presence(),{version:1,players:0,waiting:0,active:0})
 assert.equal(lobbyStatus({version:1,players:0,waiting:1,active:0}),null)
 assert.equal(lobbyStatus({version:1,players:10,waiting:0,active:11}),null)
 assert.equal(lobbyStatus({version:2,players:1,waiting:0,active:0}),null)
 assert.deepEqual(lobbyStatus(h.presence()),h.presence())
})
test('automatic graphics reduces below the 30 FPS mobile target and old browsers still time out',async t=>{
 assert.equal(budget('High')(29).tier,'Medium')
 const original=Object.getOwnPropertyDescriptor(AbortSignal,'timeout')
 Object.defineProperty(AbortSignal,'timeout',{value:undefined,configurable:true})
 t.after(()=>Object.defineProperty(AbortSignal,'timeout',original))
 const signal=timeout(10)
 await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
 assert.equal(signal.aborted,true)
})

test('saved deployment is safely restored with valid battlefield scope and arena mode',async()=>{
 const {deployment,areaScope}=await import('../src/lobby-routes.js')
 for(const [area,scope] of [[-1,'arena'],[0,'district'],[26,'district'],[100,'south'],[111,'south'],[200,'national'],[226,'national']]){
   assert.equal(areaScope(area),scope)
   assert.deepEqual(deployment({area,arena:'Control',size:4,skill:2}),{area,arena:'Control',mode:area===-1?'Control':'District',size:4,skill:2})
 }
 assert.deepEqual(deployment({area:112,arena:'bad',size:999,skill:4}),{area:-1,arena:'Royale',mode:'Royale',size:1,skill:1})
 assert.equal(areaScope(227),null)
})
