import test from 'node:test'
import assert from 'node:assert/strict'
import {hub} from '../server/hub.js'
import {districts} from '../server/district-host.js'
import {EventEmitter} from 'node:events'
const cfg={mode:'Royale',size:2,cap:10}
test('public district queue waits for capacity and retries without losing the room',()=>{
 let worker
 class Worker extends EventEmitter{
   constructor(){super();worker=this}
   terminate(){return Promise.resolve()}
   postMessage(){}
 }
 const host=districts(1,Worker)
 const h=hub(undefined,host),config={mode:'District',size:1,cap:8,area:0,skill:1}
 const act=(p,op,data={})=>h.request({key:p.key,op,...data})
 const holder=act(h.request({op:'hello'}),'create',config)
 const active=h.rooms.get(holder.code)
 // Start a fixture match to saturate the same district host.
 const running=host.start({ids:['fixture'],teams:[0],count:20,size:1,area:0,skill:1,seed:1})
 const a=h.request({op:'hello'}),b=h.request({op:'hello'})
 const {code}=act(a,'queue',config)
 const queued=act(b,'queue',config)
 assert.equal(queued.code,code)
 assert.deepEqual(queued.waiting,{need:0,seconds:4,busy:true})
 const room=h.rooms.get(code)
 assert.equal(active.game,undefined)
 assert.throws(()=>act(a,'start'),/busy/)
 assert.equal(room.round,undefined)
 for(let i=0;i<82;i++)h.advance()
 assert.equal(room.game,undefined)
 assert.equal(room.round,undefined)
 assert.equal(room.members.size,2)
 running.close()
 for(let i=0;i<20;i++)h.advance()
 assert.equal(room.game,undefined)
 assert.equal(act(a,'poll').waiting.busy,true)
 worker.emit('exit',0)
 for(let i=0;i<20;i++)h.advance()
 assert.ok(room.game&&room.round)
 assert.equal(room.members.size,2)
 room.game.close()
})
test('public district launch exceptions are retried instead of escaping the server clock',()=>{
 let attempts=0
 const district={known:()=>true,count:()=>20,start({ids,teams}){
   if(++attempts===1)throw Error('injected launch failure')
   return {state:{winner:null,players:ids.map((id,i)=>({id,team:teams[i]}))},step(){}}
 }}
 const h=hub(undefined,district),config={mode:'District',size:1,cap:8,area:0,skill:1}
 const queue=()=>h.request({op:'queue',key:h.request({op:'hello'}).key,...config})
 const {code}=queue();assert.equal(queue().code,code)
 for(let i=0;i<82;i++)h.advance()
 const room=h.rooms.get(code)
 assert.equal(attempts,1);assert.equal(room.round,undefined)
 for(let i=0;i<20;i++)h.advance()
 assert.equal(attempts,2);assert.ok(room.game&&room.round)
})
function setup(){
 const h=hub(),people=Array.from({length:12},()=>h.request({op:'hello'}))
 return {h,people,act:(i,op,data={})=>h.request({key:people[i].key,op,...data}),
   step:n=>{for(let i=0;i<n;i++)h.advance()}}
}
test('server discards forged state and replayed controls, clears stale movement and expires disconnected peers',()=>{
 const {act,step,h}=setup()
 const {code}=act(0,'create',cfg)
 act(1,'join',{code})
 assert.throws(()=>act(1,'start'))
 const {round}=act(0,'start')
 const p=h.rooms.get(code).game.state.players[0]
 Object.assign(p,{x:0,z:0})
 const input={dx:50,dz:0,yaw:0,hp:1000,x:200}
 act(0,'poll',{round,seq:4,input})
 step(1)
 assert.ok(p.x>0&&p.x<=.275&&p.hp===100)
 assert.equal(act(0,'poll',{round,seq:3,input:{...input,dx:-1}}).ack,4)
 assert.throws(()=>act(0,'poll',{round,seq:6,input:{...input,yaw:NaN}}))
 step(10);const x=p.x
 step(45);assert.equal(p.x,x)
 assert.equal(act(0,'poll',{round,seq:7,input}).ack,7)
 step(550)
 const r=act(0,'poll',{roster:true})
 assert.equal(r.roster.length,1)
 assert.ok(r.game.players[1].bot)
 assert.throws(()=>act(1,'poll'),/expired/)
 step(601);assert.equal(h.rooms.size,0)
})
test('public and private isolation, capacity, promotion and party matching for squads 1–5',()=>{
 for(let size=1;size<=5;size++){
   const {act,step,people}=setup(),options={...cfg,size}
   const {code}=act(0,'create',options)
   assert.throws(()=>act(1,'join',{code:'invalid'}))
   for(let i=1;i<size;i++)act(i,'join',{code})
   act(0,'party')
   for(let i=size;i<2*size;i++)assert.equal(act(i,'queue',options).code,code)
   step(81)
   const {game}=act(0,'poll')
   assert.ok(game)
   for(let i=0;i<2*size;i++)assert.equal(game.players[i].team,Math.floor(i/size))
   assert.throws(()=>act(10,'join',{code}))
   act(0,'leave')
   assert.equal(act(1,'poll').host,people[1].id)
 }
 const {act}=setup(),{code}=act(0,'create',cfg)
 for(let i=1;i<10;i++)act(i,'join',{code})
 assert.throws(()=>act(10,'join',{code}))
 assert.notEqual(act(10,'queue',cfg).code,code)
})
test('privacy defaults, mutual friendship, bounded text, scoped pings, reports and removal',()=>{
 const {act,people,step}=setup(),{code}=act(0,'create',cfg)
 act(1,'join',{code});act(2,'join',{code})
 const id=people[1].id,from=people[0].id
 for(const op of ['text','pings','voice'])assert.throws(()=>act(0,op,{id}))
 act(0,'friend',{id})
 assert.equal(act(1,'poll').roster[0].friend,false)
 act(1,'friend',{id:from})
 assert.ok(act(0,'poll').roster[1].friend)
 const yes={pings:true,text:true,voice:true}
 act(0,'prefs',yes)
 act(0,'text',{body:'private'})
 assert.equal(act(1,'poll').messages.length,0)
 assert.throws(()=>act(0,'voice',{id,kind:'offer',sdp:'sample'}))
 act(1,'prefs',yes);act(2,'prefs',yes);step(20)
 act(0,'text',{body:'ab\n'+'.'.repeat(180)})
 assert.throws(()=>act(0,'text',{body:'again'}))
 assert.equal(act(1,'poll').messages[0].body.length,140)
 act(2,'poll');act(0,'start');act(0,'pings')
 assert.equal(act(1,'poll').messages[0].type,'pings')
 assert.equal(act(2,'poll').messages.length,0)
 act(1,'mute',{id:from});step(17)
 act(0,'text',{body:'muted'})
 assert.equal(act(1,'poll').messages.length,0)
 assert.throws(()=>act(0,'voice',{id,kind:'offer',sdp:'sample'}))
 act(1,'block',{id:from})
 assert.equal(act(0,'poll').roster[1].friend,false)
 assert.throws(()=>act(0,'friend',{id}))
 act(1,'report',{id:people[2].id,body:'abuse'})
 assert.equal(act(2,'poll').reports.length,0)
 assert.equal(act(0,'poll').reports.length,1)
 assert.throws(()=>act(1,'remove',{id:from}))
 act(0,'remove',{id:people[2].id})
 assert.ok(!act(2,'poll').code)
})
test('host can rematch each ruleset with fresh scores, health and timers',()=>{
 for(const mode of ['TDM','Royale','FFA']){
   const {act,step}=setup()
   const {code}=act(0,'create',{...cfg,mode})
   act(1,'join',{code});act(0,'start')
   for(let i=0;i<24;i++){step(100);act(0,'poll');act(1,'poll')}
   assert.notEqual(act(0,'poll').game.winner,null)
   const {game}=act(0,'start')
   assert.equal(game.t,0);assert.equal(game.winner,null)
   assert.ok(game.players.every(p=>p.hp===100&&p.kills===0))
 }
})
test('removed clients cannot rejoin with the code and voice leaves no queued offers after opt out',()=>{
 const {act,people}=setup()
 const {code}=act(0,'create',cfg)
 act(1,'join',{code})
 for(const i of [0,1])act(i,'prefs',{voice:true})
 act(0,'voice',{id:people[1].id,kind:'offer',sdp:'test'})
 assert.deepEqual(act(1,'prefs',{}).messages,[])
 act(0,'remove',{id:people[1].id})
 assert.throws(()=>act(1,'join',{code}),/restricted/)
})
test('server validates message recipients and keeps controls within room',()=>{
 const {act,people}=setup()
 act(0,'create',cfg);act(1,'create',cfg)
 for(const i of [0,1])act(i,'prefs',{voice:true,text:true})
 act(0,'text',{body:'unrelated'})
 assert.equal(act(1,'poll').messages.length,0)
 for(const op of ['voice','report','block','remove','friend'])assert.throws(()=>act(0,op,{id:people[1].id,kind:'offer',sdp:'test'}))
})
test('an interruption preserves mute and block, shuts voice and keeps moderator decisions in force',()=>{
 const {act,people,step}=setup()
 const {code}=act(0,'create',cfg)
 for(const i of [1,2,3])act(i,'join',{code})
 for(let i=0;i<=3;i++)act(i,'prefs',{voice:true,text:true,pings:true})
 const id=people[1].id
 act(1,'mute',{id:people[2].id})
 act(1,'block',{id:people[3].id})
 act(0,'voice',{id,kind:'offer',sdp:'stale'})
 act(0,'start')
 step(80)
 const restored=act(1,'poll',{roster:true})
 assert.equal(restored.code,code)
 assert.ok(restored.roster[2].muted&&restored.roster[3].blocked)
 assert.ok(restored.roster.every(p=>!p.voice))
 assert.equal(restored.messages.length,0)
 act(2,'text',{body:'muted'});act(3,'text',{body:'blocked'})
 assert.equal(act(1,'poll').messages.length,0)
 act(1,'report',{id:people[3].id,body:'conduct'})
 act(0,'remove',{id:people[3].id})
 step(80)
 assert.equal(act(0,'poll',{roster:true}).reports.length,1)
 assert.equal(act(3,'poll').code,undefined)
})
test('background roster refresh is staggered, bounded and explicit requests bypass it',()=>{
 const {act,step}=setup()
 const {code}=act(0,'create',cfg)
 for(let i=1;i<10;i++)act(i,'join',{code})
 act(0,'start')
 const seen=Array(10).fill(0)
 for(let t=0;t<40;t++){
   const sent=seen.map((_,i)=>act(i,'poll').roster)
   assert.ok(sent.filter(Boolean).length<=1)
   sent.forEach((r,i)=>{if(r)seen[i]++})
   step(1)
 }
 assert.deepEqual(seen,Array(10).fill(2))
 assert.equal(act(4,'poll',{roster:true}).roster.length,10)
})

test('late controls from a previous round cannot steer the rematch or consume its sequence',()=>{
 const {act,h,step}=setup()
 const {code}=act(0,'create',{...cfg,mode:'FFA',size:1})
 act(1,'join',{code})
 const old=act(0,'start').round
 const r=h.rooms.get(code)
 r.game.state.winner=0
 const current=act(0,'start').round
 assert.notEqual(old,current)
 const input={dx:1,dz:0,yaw:2,fire:true}
 for(const round of [undefined,old,'unrelated'])assert.equal(act(0,'poll',{round,seq:500,input}).ack,0)
 step(1)
 const p=r.game.state.players[0]
 assert.equal(p.ammo,24)
 assert.throws(()=>act(0,'poll',{round:current,seq:1,input:{...input,fire:'true'}}))
 assert.equal(act(0,'poll',{round:current,seq:1,input}).ack,1)
 step(1)
 assert.equal(p.ammo,23)
})

test('district matchmaking keeps selected bot difficulty separate through automatic launch',()=>{
 const launches=[]
 const district={known:()=>true,count:()=>20,start(cfg){
   launches.push(cfg)
   return {state:{winner:null,players:cfg.ids.map((id,i)=>({id,team:cfg.teams[i]}))},step(){}}
 }}
 const h=hub(undefined,district),cfg={mode:'District',size:1,cap:8,area:9}
 const queue=skill=>h.request({key:h.request({op:'hello'}).key,op:'queue',...cfg,...(skill===undefined?{}:{skill})})
 const easy=queue(0),normal=queue(undefined),hard=queue(2)
 assert.equal(new Set([easy.code,normal.code,hard.code]).size,3)
 assert.equal(queue(0).code,easy.code)
 assert.equal(queue(1).code,normal.code)
 assert.equal(queue(2).code,hard.code)
 for(let i=0;i<82;i++)h.advance()
 assert.deepEqual(launches.map(c=>[c.skill,c.ids.length]),[[0,2],[1,2],[2,2]])
})
