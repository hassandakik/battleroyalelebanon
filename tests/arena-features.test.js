import test from 'node:test'
import assert from 'node:assert/strict'
import {match, clear} from '../src/round.js'
import {hub} from '../server/hub.js'
import {pack, unpack} from '../src/wire.js'
import {blank, credit} from '../src/practice.js'

test('objective scoring requires uninterrupted control and kills award no points',()=>{
 for(const mode of ['Control','Circuit']){
   const game=match({mode,ids:['A','B'],count:2})
   const {state}=game,[a,b]=state.players
   const occupy=player=>Object.assign(player,{x:2,z:8,shield:0})
   occupy(a);occupy(b)
   for(let i=0;i<40;i++)game.step()
   assert.equal(state.objective.contested,true)
   assert.deepEqual(state.scores,{0:0,1:0})
   b.z=12
   for(let i=0;i<19;i++)game.step()
   assert.equal(state.scores[0],0)
   game.step()
   assert.equal(state.scores[0],1)
   b.hp=26
   game.step({A:{fire:true,yaw:0}})
   assert.equal(b.hp,0)
   assert.equal(a.kills,1)
   assert.equal(state.scores[0],1)
   assert.ok(clear(state.objective))
   for(let i=state.t;i<401;i++)game.step()
   assert.ok(clear(state.objective))
   assert.equal(state.objective.x,mode==='Circuit'?-10:2)
   assert.deepEqual(unpack(pack(state)).objective,state.objective)
   for(let i=state.t;i<2400;i++)game.step()
   assert.ok(Number.isInteger(state.winner))
 }
 const record=blank()
 delete record.modes.Control
 assert.equal(credit(record,{mode:'Control',winner:0,players:[{id:'You',team:0,kills:1}]}).modes.Control.wins,1)
})

test('last elimination replay is bounded, uses real poses and remains hidden until result',()=>{
 const game=match({mode:'TDM',ids:['A','B'],count:2}),s=game.state
 const [a,b]=s.players
 Object.assign(a,{x:2,z:8,shield:0})
 Object.assign(b,{x:2,z:12,hp:26,shield:0})
 for(let i=0;i<160;i++)game.step()
 assert.equal(game.replay(),undefined)
 s.scores[0]=11
 game.step({A:{fire:true,yaw:0}})
 assert.equal(s.winner,0)
 const replay=game.replay()
 assert.equal(replay.by,'A')
 assert.equal(replay.victim,'B')
 assert.equal(replay.frames.length,16)
 assert.ok(s.t-replay.frames[0].t<=60)
 const final=replay.frames.at(-1)
 assert.equal(final.t,s.t)
 assert.equal(final.players[0].shot.hit,true)
 assert.equal(final.players[1].hp,0)
 assert.ok(replay.frames.slice(0,-1).every(f=>f.players[1].hp===26))
})

test('live join fills a balanced public team seat and preserves round ID and score',()=>{
 const h=hub()
 const guest=()=>{
   const {key}=h.request({op:'hello'})
   return (op,data={})=>h.request({op,key,...data})
 }
 const a=guest(),b=guest(),c=guest(),d=guest(),cfg={mode:'Control',size:2,cap:8}
 const {code}=a('queue',cfg)
 const started=a('start')
 const room=h.rooms.get(code)
 assert.equal(room.members.size,1)
 room.game.state.scores[1]=4
 const joined=b('live',{...cfg,team:0,kills:99,score:99})
 assert.equal(joined.round,started.round)
 assert.equal(joined.code,code)
 let human=joined.game.players.find(p=>p.id===joined.id)
 assert.deepEqual([human.team,human.hp,human.kills,human.bot],[1,100,0,false])
 assert.equal(joined.game.scores[1],4)
 assert.throws(()=>b('live',cfg),/Leave first/)
 const privateCode=c('create',cfg).code
 const secondRound=c('start').round
 assert.notEqual(privateCode,code)
 assert.notEqual(secondRound,started.round)
 d('live',cfg)
 const e=guest()
 e('live',cfg)
 assert.throws(()=>guest()('live',cfg),/No live arena seat/)
 b('leave')
 assert.equal(guest()('live',cfg).round,started.round)
 room.game.state.t=2000
 d('leave')
 assert.throws(()=>guest()('live',cfg),/No live arena seat/)
})

test('bots contest both objectives and complete seeded arena rounds',()=>{
 for(const mode of ['Control','Circuit']){
   let scored=0,contested=0
   for(let seed=1;seed<=18;seed++){
     const game=match({mode,count:10,seed,skill:seed%3})
     const {state}=game
     for(let i=0;i<2400&&state.winner===null;i++){
       game.step()
       if(state.objective.contested)contested++
     }
     assert.ok(Number.isInteger(state.winner))
     if(Math.max(...Object.values(state.scores))>0)scored++
   }
   assert.equal(scored,18)
   assert.ok(contested>0)
 }
})

test('room publishes the terminal clip until a client acknowledges that round',()=>{
 const h=hub()
 const guest=()=>{
   const {key}=h.request({op:'hello'})
   return (op,data={})=>h.request({op,key,...data})
 }
 const a=guest(),b=guest(),stranger=guest()
 const {code}=a('create',{mode:'TDM',size:1,cap:8})
 b('join',{code})
 const {round}=a('start')
 const game=h.rooms.get(code).game,[first,second]=game.state.players
 Object.assign(first,{x:2,z:8,shield:0})
 Object.assign(second,{x:2,z:12,hp:26,shield:0})
 for(let i=0;i<30;i++)h.advance()
 assert.equal(a('poll').clip,undefined)
 game.state.scores[first.team]=11
 a('poll',{round,seq:1,input:{dx:0,dz:0,yaw:0,fire:true}})
 h.advance()
 const result=a('poll')
 assert.equal(result.clip.by,first.id)
 assert.equal(result.clip.victim,second.id)
 assert.equal(b('poll').clip.frames.at(-1).players[0].shot.hit,true)
 assert.equal(stranger('poll').clip,undefined)
 assert.equal(a('poll',{seenReplay:round}).clip,undefined)
 assert.ok(b('poll',{seenReplay:'previous-round'}).clip)
 assert.equal(a('start').clip,undefined)
})

test('public unranked FFA admission never inherits or deletes an existing score',()=>{
 const h=hub(),guest=()=>{
   const {key}=h.request({op:'hello'})
   return (op,data={})=>h.request({op,key,...data})
 }
 const a=guest(),b=guest(),c=guest(),cfg={mode:'FFA',size:1,cap:8}
 const {code}=a('queue',cfg),started=a('start'),room=h.rooms.get(code)
 const [human,bot]=room.game.state.players
 room.game.state.scores[human.team]=8
 room.game.state.scores[bot.team]=1
 assert.throws(()=>b('live',cfg),/No live arena seat/)
 room.game.state.scores[bot.team]=0
 const joined=b('live',cfg)
 assert.equal(joined.round,started.round)
 assert.equal(joined.game.scores[human.team],8)
 assert.equal(joined.game.scores[bot.team],0)
 assert.deepEqual([bot.id,bot.bot,bot.kills,bot.hp,bot.shield],[joined.id,false,0,100,30])
 b('leave')
 room.game.state.scores[human.team]=10
 assert.throws(()=>c('live',cfg),/No live arena seat/)
})

test('Relay scores only full uncontested four-second captures and advances stations',()=>{
 const game=match({mode:'Relay',ids:['A','B'],count:2}),s=game.state,[a,b]=s.players
 const occupy=p=>Object.assign(p,{x:s.objective.x,z:s.objective.z,shield:0})
 occupy(a);occupy(b)
 for(let i=0;i<80;i++)game.step()
 assert.equal(s.objective.contested,true);assert.equal(s.objective.progress,0);assert.equal(s.scores[0],0)
 Object.assign(b,{x:16,z:20})
 for(let i=0;i<79;i++)game.step()
 assert.equal(s.objective.progress,79);assert.equal(s.scores[0],0)
 occupy(b);game.step()
 assert.equal(s.objective.progress,0)
 Object.assign(b,{x:16,z:20})
 for(let i=0;i<80;i++)game.step()
 assert.equal(s.scores[0],5);assert.equal(s.objective.x,-10);assert.equal(s.objective.progress,0)
 for(let k=0;k<5;k++){
   occupy(a)
   for(let i=0;i<80;i++)game.step()
 }
 assert.equal(s.scores[0],30);assert.equal(s.winner,0)
 assert.deepEqual(unpack(pack(s)).objective,s.objective)
 const data=blank();delete data.modes.Relay
 assert.equal(credit(data,{mode:'Relay',winner:0,players:[{id:'You',team:0,kills:0}]}).modes.Relay.wins,1)
})

test('Relay bots finish matches and private/public round rules keep team assignments',()=>{
 for(let seed=1;seed<=10;seed++){
   const game=match({mode:'Relay',count:10,seed})
   for(let i=0;i<2400&&game.state.winner===null;i++)game.step()
   assert.notEqual(game.state.winner,null)
 }
 const h=hub(),guest=()=>{const {key}=h.request({op:'hello'});return(op,data={})=>h.request({op,key,...data})}
 const a=guest(),b=guest(),cfg={mode:'Relay',size:2,cap:8}
 const {code}=a('queue',cfg);const start=a('start'),join=b('live',cfg)
 assert.equal(join.round,start.round);assert.equal(join.code,code)
 assert.notEqual(join.game.players.find(p=>p.id===join.id).team,start.game.players.find(p=>p.id===start.id).team)
})
