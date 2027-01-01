import test from 'node:test'
import assert from 'node:assert/strict'
import {match,clear,sight,sites,sabotage as S,usable,liveMode} from '../src/round.js'
import {hub} from '../server/hub.js'
import {pack,unpack} from '../src/wire.js'
import {blank,credit,readRecord} from '../src/practice.js'
import {launchIntent,deployment} from '../src/lobby-routes.js'
import {cues} from '../src/effects.js'

const duel=(ids=['A','B'])=>{
 const game=match({mode:'Sabotage',ids,count:ids.length}),s=game.state
 for(const p of s.players)p.shield=0
 return {game,s,b:s.sabotage,players:s.players}
}
const hold=(game,id,n,extra={})=>{for(let i=0;i<n;i++)game.step({[id]:{use:true,...extra}})}
const at=(p,q,dx=0,dz=0)=>Object.assign(p,{x:q.x+dx,z:q.z+dz})
function plant(game,s,p,site=0){
 at(p,sites[site]);hold(game,p.id,S.plant)
 assert.equal(s.sabotage.charge.planted,true)
}
test('Sabotage musters two sides at opposite ends with one carrier and two clear sites',()=>{
 assert.equal(liveMode('Sabotage'),false)
 assert.deepEqual([S.wins,S.swap,S.round,S.plant,S.defuse,S.fuse],[4,3,800,60,100,500])
 for(const q of sites)assert.ok(clear(q)&&q.z<0)
 assert.ok(Math.hypot(sites[0].x-sites[1].x,sites[0].z-sites[1].z)>2*sites[0].radius)
 for(const count of [2,4,10,16,100]){
   const {state}=match({mode:'Sabotage',count,seed:count}),b=state.sabotage
   assert.deepEqual(state.scores,{0:0,1:0})
   assert.deepEqual([b.attackers,b.round,b.clock,b.progress,b.by,b.pause],[0,1,S.round,0,null,0])
   for(const p of state.players){
     assert.ok(clear(p)&&p.hp===100&&!p.y)
     assert.equal(p.z>0,p.team===b.attackers)
   }
   assert.equal(new Set(state.players.map(p=>p.x+','+p.z)).size,count)
   const carrier=state.players.find(p=>p.id===b.charge.carrier)
   assert.equal(carrier.team,b.attackers)
   assert.deepEqual([b.charge.x,b.charge.z,b.charge.planted,b.charge.site],[carrier.x,carrier.z,false,-1])
   assert.deepEqual(unpack(JSON.parse(JSON.stringify(pack(state)))).sabotage,b)
 }
})
test('only the carrier plants, inside a site, with an unbroken three-second hold',()=>{
 const {game,s,b,players:[a,c,d,e]}=duel(['A','B','C','D'])
 assert.deepEqual([a.team,c.team,d.team,e.team],[0,1,0,1])
 assert.equal(b.charge.carrier,'A')
 // Outside a site the hold does nothing and the carrier still moves.
 const x=a.x
 game.step({A:{use:true,dx:1}})
 assert.ok(a.x>x);assert.equal(b.progress,0);assert.equal(usable(b,a),false)
 // A teammate without the charge and a defender cannot plant.
 at(d,sites[0]);at(c,sites[1])
 game.step({C:{use:true},B:{use:true}})
 assert.deepEqual([b.progress,b.by,usable(b,d),usable(b,c)],[0,null,false,false])
 at(d,{x:16,z:20});at(c,{x:-16,z:-20});at(e,{x:16,z:-20})
 // Planting roots the carrier and lowers the rifle.
 at(a,sites[0],1,1)
 assert.equal(usable(b,a),true)
 hold(game,'A',1,{dx:1,dz:1,fire:true})
 assert.deepEqual([a.x,a.z,a.ammo,a.speed,b.progress,b.by],[sites[0].x+1,sites[0].z+1,24,0,1,'A'])
 hold(game,'A',S.plant-2)
 assert.deepEqual([b.progress,b.charge.planted],[S.plant-1,false])
 // Releasing, leaving the site and taking a hit each start the count again.
 game.step()
 assert.deepEqual([b.progress,b.by],[0,null])
 hold(game,'A',30);assert.equal(b.progress,30)
 at(a,sites[0],0,sites[0].radius+.1)
 hold(game,'A',1);assert.equal(b.progress,0)
 at(a,sites[0]);hold(game,'A',30);assert.equal(b.progress,30)
 at(e,sites[0],0,-6)
 assert.ok(sight(e,a))
 game.step({A:{use:true},D:{fire:true,yaw:0}})
 assert.equal(a.hp,74);assert.equal(b.progress,1)
 at(e,{x:16,z:-20})
 hold(game,'A',S.plant-2)
 assert.equal(b.charge.planted,false)
 const clock=b.clock
 assert.equal(clock,S.round-s.t)
 hold(game,'A',1)
 assert.deepEqual(b.charge,{x:a.x,z:a.z,carrier:null,planted:true,site:0})
 assert.deepEqual([b.clock,b.progress,b.by,s.scores[0]],[S.fuse,0,null,0])
 assert.deepEqual(s.events[0],{note:'A planted at A',t:s.t})
 assert.equal(usable(b,a),false)
})
test('a defender defuses with a five-second hold at the charge, even under fire',()=>{
 const {game,s,b,players:[a,d]}=duel()
 plant(game,s,a,1)
 assert.equal(b.charge.site,1)
 at(a,sites[1],0,5)
 // Too far away, then close enough.
 at(d,b.charge,S.reach+.2,0)
 hold(game,'B',3);assert.equal(b.progress,0)
 at(d,b.charge,1,0)
 hold(game,'B',S.defuse-1,{dx:1,fire:true})
 assert.deepEqual([b.progress,b.by,d.x,d.ammo],[S.defuse-1,'B',b.charge.x+1,24])
 game.step();assert.equal(b.progress,0)
 hold(game,'B',40)
 assert.ok(sight(a,d))
 game.step({B:{use:true},A:{fire:true,yaw:Math.atan2(d.x-a.x,d.z-a.z)}})
 assert.equal(d.hp,74);assert.equal(b.progress,41)
 hold(game,'B',S.defuse-42)
 assert.deepEqual([s.scores[1],b.pause],[0,0])
 hold(game,'B',1)
 assert.deepEqual([s.scores,b.last,b.pause,b.progress],[{0:0,1:1},{team:1,how:'defused'},S.pause,0])
 assert.equal(s.events[0].note,'B defused the charge')
})
test('the fuse runs 25 seconds, detonation wins the round and a last-tick defuse beats it',()=>{
 let {game,s,b,players:[a,d]}=duel()
 plant(game,s,a)
 for(let i=1;i<S.fuse;i++)game.step()
 assert.deepEqual([b.clock,s.scores[0],b.pause],[1,0,0])
 game.step()
 assert.deepEqual([s.scores,b.last,b.pause],[{0:1,1:0},{team:0,how:'detonated'},S.pause])
 ;({game,s,b,players:[a,d]}=duel())
 plant(game,s,a)
 for(let i=0;i<S.fuse-S.defuse;i++)game.step()
 at(d,b.charge)
 hold(game,'B',S.defuse)
 assert.deepEqual([s.scores,b.last],[{0:0,1:1},{team:1,how:'defused'}])
 // One tick late is too late.
 ;({game,s,b,players:[a,d]}=duel())
 plant(game,s,a)
 for(let i=0;i<S.fuse-S.defuse+1;i++)game.step()
 at(d,b.charge)
 hold(game,'B',S.defuse)
 assert.deepEqual(b.last,{team:0,how:'detonated'})
})
test('eliminations decide a round unless the charge is planted, and kills score nothing',()=>{
 let {game,s,b,players:[a,c,d,e]}=duel(['A','B','C','D'])
 at(a,{x:2.5,z:0});at(c,{x:2.5,z:4})
 c.hp=26
 game.step({A:{fire:true,yaw:0}})
 assert.deepEqual([c.hp,a.kills,s.scores,b.pause],[0,1,{0:0,1:0},0])
 // No respawn inside a round.
 for(let i=0;i<80;i++)game.step()
 assert.equal(c.hp,0)
 e.hp=0;game.step()
 assert.deepEqual([s.scores,b.last],[{0:1,1:0},{team:0,how:'eliminated'}])
 ;({game,s,b,players:[a,c,d,e]}=duel(['A','B','C','D']))
 a.hp=d.hp=0;game.step()
 assert.deepEqual([s.scores,b.last],[{0:0,1:1},{team:1,how:'eliminated'}])
 // After the plant the defenders still have to defuse.
 ;({game,s,b,players:[a,c,d,e]}=duel(['A','B','C','D']))
 plant(game,s,a)
 a.hp=d.hp=0
 for(let i=0;i<100;i++)game.step()
 assert.deepEqual([s.scores,b.pause,b.clock],[{0:0,1:0},0,S.fuse-100])
 at(c,b.charge);hold(game,'B',S.defuse)
 assert.deepEqual(b.last,{team:1,how:'defused'})
 // With nobody left to defuse, the attackers take the round at once.
 ;({game,s,b,players:[a,c,d,e]}=duel(['A','B','C','D']))
 plant(game,s,a)
 c.hp=e.hp=0;game.step()
 assert.deepEqual([s.scores,b.last],[{0:1,1:0},{team:0,how:'eliminated'}])
})
test('an unplanted charge loses the round when the 40-second timer ends',()=>{
 let {game,s,b,players:[a]}=duel()
 for(let i=1;i<S.round;i++)game.step()
 assert.deepEqual([b.clock,s.scores[1],b.pause],[1,0,0])
 game.step()
 assert.deepEqual([s.scores,b.last,b.pause],[{0:0,1:1},{team:1,how:'time'},S.pause])
 // A plant that is one tick short does not stop the clock.
 ;({game,s,b,players:[a]}=duel())
 for(let i=0;i<S.round-S.plant+1;i++)game.step()
 at(a,sites[0]);hold(game,'A',S.plant-1)
 assert.deepEqual(b.last,{team:1,how:'time'})
 // A plant finished on the final tick starts the fuse.
 ;({game,s,b,players:[a]}=duel())
 for(let i=0;i<S.round-S.plant;i++)game.step()
 at(a,sites[0]);hold(game,'A',S.plant)
 assert.deepEqual([b.charge.planted,b.clock,b.last],[true,S.fuse,null])
})
test('a fallen carrier drops the charge for the next attacker to walk over',()=>{
 const {game,s,b,players:[a,c,d,e]}=duel(['A','B','C','D'])
 at(a,{x:2.5,z:3});at(c,{x:2.5,z:-3})
 game.step({A:{dz:-1}})
 assert.deepEqual([b.charge.x,b.charge.z,b.charge.carrier],[a.x,a.z,'A'])
 a.hp=26
 game.step({B:{fire:true,yaw:0}})
 assert.deepEqual([a.hp,b.charge.carrier,b.charge.x,b.charge.z,b.pause],[0,null,a.x,a.z,0])
 // A defender standing on it does not take it.
 at(c,b.charge);at(e,b.charge,.5,0)
 game.step()
 assert.equal(b.charge.carrier,null)
 at(d,b.charge,S.pickup+.2,0);game.step()
 assert.equal(b.charge.carrier,null)
 at(d,b.charge,S.pickup-.2,0);game.step()
 assert.equal(b.charge.carrier,'C')
 at(c,{x:-16,z:-20});at(e,{x:16,z:-20})
 at(d,sites[1]);game.step()
 assert.deepEqual([b.charge.x,b.charge.z],[sites[1].x,sites[1].z])
 hold(game,'C',S.plant)
 assert.deepEqual([b.charge.planted,b.charge.site],[true,1])
})
test('rounds reset both sides, swap roles after three and end at four wins',()=>{
 const game=match({mode:'Sabotage',ids:['A','B','C','D'],count:4}),s=game.state,b=s.sabotage
 const carriers=[],sides=[]
 function win(team){
   carriers.push(b.charge.carrier);sides.push(b.attackers)
   const t=s.t
   for(const p of s.players){if(p.team!==team)p.hp=0;else{p.hp=40;p.ammo=3}}
   game.step()
   assert.equal(b.last.team,team)
   if(s.winner!==null)return
   assert.equal(b.pause,S.pause)
   // Nothing moves or fires while the result is shown.
   const still=s.players.map(p=>[p.x,p.z,p.ammo])
   for(let i=1;i<S.pause;i++)game.step({A:{dx:1,fire:true},B:{dx:1,fire:true}})
   assert.deepEqual(s.players.map(p=>[p.x,p.z,p.ammo]),still)
   const round=b.round
   game.step()
   assert.deepEqual([b.round,b.pause,b.clock,s.t],[round+1,0,S.round,t+1+S.pause])
   for(const p of s.players){
     assert.deepEqual([p.hp,p.ammo,p.reload,p.shield],[100,24,0,30])
     assert.equal(p.z>0,p.team===b.attackers)
   }
   assert.equal(s.players.find(p=>p.id===b.charge.carrier).team,b.attackers)
   assert.equal(b.charge.planted,false)
 }
 win(0);win(0);win(1)
 assert.deepEqual([b.attackers,s.scores],[1,{0:2,1:1}])
 win(1);win(1);win(0)
 assert.deepEqual([s.scores,s.winner,b.round],[{0:3,1:3},null,7])
 win(1)
 assert.deepEqual([s.scores,s.winner,b.round],[{0:3,1:4},1,7])
 assert.deepEqual(sides,[0,0,0,1,1,1,1])
 assert.deepEqual(carriers,['A','C','A','D','B','D','B'])
 const end=s.t
 game.step();assert.equal(s.t,end)
 const early=match({mode:'Sabotage',count:2}),e=early.state
 for(let r=0;r<4;r++){
   e.players[1].hp=0;early.step()
   for(let i=0;i<S.pause&&e.winner===null;i++)early.step()
 }
 assert.deepEqual([e.scores,e.winner,e.sabotage.round],[{0:4,1:0},0,4])
})
test('bots attack and defend: they plant, defuse, recover the charge and finish every match',()=>{
 const how={},side=[0,0]
 let plants=0,pickups=0,longest=0
 for(const count of [10,4,2])for(let seed=1;seed<=9;seed++){
   const game=match({mode:'Sabotage',count,seed,skill:seed%3}),s=game.state,b=s.sabotage
   let last=null,planted=false,dropped=false
   while(s.winner===null&&s.t<12000){
     game.step()
     if(s.t%10===0)assert.ok(s.players.every(clear))
     const c=b.charge
     if(c.planted&&!planted)plants++
     if(dropped&&c.carrier&&!b.pause)pickups++
     planted=c.planted;dropped=!c.carrier&&!c.planted&&!b.pause
     if(b.last!==last){last=b.last;how[last.how]=(how[last.how]||0)+1;side[+(last.team===b.attackers)]++}
   }
   assert.ok(s.winner===0||s.winner===1)
   assert.equal(s.scores[s.winner],S.wins)
   assert.ok(s.scores[1-s.winner]<S.wins&&b.round<=2*S.wins-1)
   longest=Math.max(longest,s.t/20)
 }
 console.log({how,defenderRounds:side[0],attackerRounds:side[1],plants,pickups,longest})
 assert.ok(plants>40&&how.defused>10&&how.eliminated>20&&pickups>5)
 assert.ok(side[0]>30&&side[1]>30)
 // An idle human carrier lets the timer run out. Bots carry the next rounds.
 const game=match({mode:'Sabotage',ids:['You'],count:10,seed:3}),s=game.state,b=s.sabotage
 assert.equal(b.charge.carrier,'You')
 let botPlant=false
 while(s.winner===null&&s.t<12000){
   game.step()
   if(b.round===1)assert.equal(b.charge.planted,false)
   else if(b.charge.planted)botPlant=true
 }
 assert.notEqual(s.winner,null);assert.ok(botPlant)
})
test('rooms run Sabotage on the server: teams, hold input, plant, defuse and no live seats',()=>{
 const h=hub()
 const guest=()=>{
   const {key,id}=h.request({op:'hello'})
   return Object.assign((op,data={})=>h.request({op,key,...data}),{id})
 }
 const a=guest(),d=guest(),cfg={mode:'Sabotage',size:1,cap:8}
 const {code}=a('create',cfg)
 d('join',{code})
 const {round,game}=a('start')
 assert.equal(game.mode,'Sabotage')
 const live=h.rooms.get(code).game,s=live.state,b=s.sabotage
 const [attacker,defender]=s.players
 assert.deepEqual([attacker.id,defender.id,attacker.team,defender.team,attacker.bot,defender.bot],[a.id,d.id,0,1,false,false])
 assert.equal(b.charge.carrier,a.id)
 let seq=0
 const send=(who,input)=>who('poll',{round,seq:++seq,input:{dx:0,dz:0,yaw:0,...input}})
 assert.throws(()=>send(a,{use:'yes'}),/Invalid action/)
 at(attacker,sites[0])
 for(let i=0;i<S.plant;i++){send(a,{use:true});h.advance()}
 let seen=unpack(JSON.parse(JSON.stringify(pack(d('poll').game))))
 assert.deepEqual(seen.sabotage.charge,{x:sites[0].x,z:sites[0].z,carrier:null,planted:true,site:0})
 assert.equal(seen.sabotage.clock,S.fuse)
 // A client that stops sending the hold stops defusing.
 at(defender,sites[0])
 for(let i=0;i<20;i++){send(d,{use:true});h.advance()}
 assert.equal(b.progress,20)
 for(let i=0;i<8;i++)h.advance()
 assert.equal(b.progress,0)
 for(let i=0;i<S.defuse;i++){send(d,{use:true});h.advance()}
 seen=unpack(a('poll').game)
 assert.deepEqual([seen.scores,seen.sabotage.last,seen.winner],[{0:0,1:1},{team:1,how:'defused'},null])
 for(let i=0;i<S.pause;i++)h.advance()
 assert.equal(b.round,2)
 // The fuse is the server's clock, not the client's.
 at(s.players.find(p=>p.id===b.charge.carrier),sites[1])
 for(let i=0;i<S.plant;i++){send(a,{use:true});h.advance()}
 assert.equal(b.charge.planted,true)
 for(let i=0;i<S.fuse;i++)h.advance()
 assert.deepEqual([s.scores,b.last],[{0:1,1:1},{team:0,how:'detonated'}])
 // Elimination rounds have no seat for a late arrival.
 const q=guest(),open={mode:'Sabotage',size:2,cap:8}
 q('queue',open);q('start')
 assert.throws(()=>guest()('live',open),/No live arena seat/)
 const third=guest(),fourth=guest(),fifth=guest()
 const party=third('create',open).code
 fourth('join',{code:party,party:true});fifth('join',{code:party})
 const started=third('start').game.players
 assert.deepEqual(started.map(p=>p.team),[0,0,1,1])
 assert.equal(started.filter(p=>!p.bot).length,3)
})
test('practice records, lobby intents and the fuse cue know Sabotage',()=>{
 const data=blank();delete data.modes.Sabotage
 assert.deepEqual(readRecord(data).modes.Sabotage,{rounds:0,wins:0,kills:0,best:0})
 const done=credit(data,{mode:'Sabotage',winner:1,players:[{id:'You',team:1,kills:2}]})
 assert.deepEqual(done.modes.Sabotage,{rounds:1,wins:1,kills:2,best:2})
 assert.equal(launchIntent('?menu=bots&mode=Sabotage',-1).mode,'Sabotage')
 assert.equal(deployment({arena:'Sabotage'}).mode,'Sabotage')
 const me={id:'You',x:0,z:0,y:0,hp:100},events=cues()
 const plot={charge:{x:3,z:0,planted:false},clock:S.round,pause:0,last:null}
 const frame=t=>events({mode:'Sabotage',t,winner:null,players:[me],sabotage:plot},me).map(e=>e.kind)
 assert.deepEqual(frame(1),[])
 plot.charge.planted=true;plot.clock=S.fuse
 assert.deepEqual(frame(2),['charge'])
 assert.deepEqual(frame(3),[])
 assert.deepEqual(frame(20),['hit'])
 assert.deepEqual(frame(25),[])
 plot.clock=90
 assert.deepEqual(frame(30),['hit'])
 assert.deepEqual(frame(35),['hit'])
 plot.pause=S.pause;plot.last={team:0,how:'detonated'}
 assert.deepEqual(frame(36),['land'])
 assert.deepEqual(frame(37),[])
})
test('keyboard E, the Use button and a controller all hold the plant and defuse input',async t=>{
 const {arenaInput}=await import('../src/arena-input.js')
 const surface=()=>Object.assign(new EventTarget(),{setPointerCapture(){},hasPointerCapture:()=>false})
 const canvas=surface(),arenaUse=surface()
 const elements={view:{querySelector:()=>canvas},movePad:{firstChild:{style:{}}},shoot:surface(),arenaReload:{},arenaUse}
 const events=new EventTarget()
 globalThis.document={getElementById:id=>elements[id]}
 globalThis.addEventListener=events.addEventListener.bind(events)
 const pad={connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))}
 let pads=[]
 Object.defineProperty(navigator,'getGamepads',{value:()=>pads,configurable:true})
 t.after(()=>{
   for(const key of ['document','addEventListener'])delete globalThis[key]
   delete navigator.getGamepads
 })
 const emit=(target,type,fields)=>target.dispatchEvent(Object.assign(new Event(type),fields))
 let active=true
 const p={id:'You',x:0,y:0,z:0,hp:100,yaw:.5,team:0}
 const {command,clear}=arenaInput(()=>active,()=>p,player=>player.yaw,()=>{})
 assert.equal(command().use,false)
 emit(events,'keydown',{code:'KeyE'})
 assert.equal(command().use,true);assert.equal(command().use,true)
 emit(events,'keyup',{code:'KeyE'})
 assert.equal(command().use,false)
 emit(events,'keydown',{code:'KeyE',ctrlKey:true})
 assert.equal(command().use,false)
 // The button holds for as long as its own pointer stays down and it is shown.
 arenaUse.onpointerdown({pointerId:7,button:0})
 assert.equal(command().use,true)
 emit(events,'pointerup',{pointerId:3})
 assert.equal(command().use,true)
 arenaUse.hidden=true;assert.equal(command().use,false)
 arenaUse.hidden=false;assert.equal(command().use,true)
 emit(events,'pointerup',{pointerId:7})
 assert.equal(command().use,false)
 arenaUse.onpointerdown({pointerId:8,button:0});emit(events,'pointercancel',{pointerId:8})
 assert.equal(command().use,false)
 arenaUse.onpointerdown({pointerId:9,button:0});clear()
 assert.equal(command().use,false)
 active=false;arenaUse.onpointerdown({pointerId:9,button:0});active=true
 assert.equal(command().use,false)
 // Controller: A holds Use, sticks move and aim, the trigger fires, X reloads.
 pads=[null,pad]
 assert.deepEqual(command(),{dx:0,dz:0,fire:false,open:false,reload:false,use:false,yaw:.5})
 pad.buttons[0].pressed=true;pad.axes=[.1,-1,0,0]
 assert.deepEqual(command(),{dx:0,dz:-1,fire:false,open:true,reload:false,use:true,yaw:.5})
 pad.buttons[0].pressed=false;pad.buttons[7].pressed=pad.buttons[2].pressed=true;pad.axes=[.5,0,1,0]
 assert.deepEqual(command(),{dx:.5,dz:0,fire:true,open:false,reload:true,use:false,yaw:Math.PI/2})
 pad.mapping=''
 assert.equal(command().fire,false)
})
