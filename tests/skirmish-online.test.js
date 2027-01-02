// Free for all and Team deathmatch in a room: the room server plays the shared
// rules, a browser's own commands cross the wire, and both agree through
// eliminations and respawns. Also somebody who arrives late and somebody who leaves.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {districts,known} from '../server/district-host.js'
import {hub} from '../server/hub.js'
import {simulation} from '../src/physics.js'
import {walk,residency} from '../src/drill.js'
import {fleet} from '../src/fleet.js'
import {loadout} from '../src/loadout.js'
import {guns,order} from '../src/arsenal.js'
import {link,load} from '../src/link.js'
import {listRow,rowText,entry,modeName} from '../src/server-list.js'
import {rules,issue,layout,stocks,table,sides,unwire} from '../src/skirmish.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// A browser without drawing: the same prediction and correction as actions.js.
function browser(area,id,first){
 const {level:base}=terrain(area),level={...base,doors:base.doors.map(d=>({...d,open:false,...(d.lift?{lift:{...d.lift,at:0}}:{})}))}
 const net=link(id,JSON.parse(JSON.stringify(first))),sim=simulation(level.solids,level.bounds,level)
 const cars=fleet(level,sim,()=>{},{shared:[],me:id}),combat={state:loadout(),mark(){this.marks=(this.marks||0)+1}}
 const fight={falling:net.falling,flags:{chute:false}},stream=residency(level,sim),notes=[]
 sim.teleport(net.start);stream(net.start)
 const me=()=>net.state.players.find(p=>p.id===id)
 return {id,net,sim,combat,fight,notes,me,errors:[],
   tick(c={},keys=[],fire=null){
     const before=sim.position()
     net.reconcile({sim,cars,combat,fight,notify:t=>notes.push(t)})
     const after=sim.position();this.errors.push(Math.hypot(after.x-before.x,after.y-before.y,after.z-before.z))
     sim.doors()
     if(combat.state.eliminated)return
     for(const k of keys)net.act(k)
     const m={a:0,b:0,run:false,jump:false,yaw:0,brake:false,...c}
     walk(sim,m)
     stream(sim.position());combat.state.tick()
     if(fire&&combat.state.fire())net.fire(fire)
     const p=sim.position()
     net.record(m,!!fire,false,{x:p.x,y:p.y,z:p.z,lift:sim.aboard(),falling:false,duck:sim.crouched(),prone:sim.prone(),ride:null,car:null,load:load(combat.state)})
   },close(){sim.dispose()}}
}
// Runs the room and its browsers with 100 ms of delay in each direction: one room tick and three frames a step.
function wire(game,clients,delay=2){
 const lines=new Map()
 let t=0
 return (script=b=>b.tick())=>{
   t++
   for(const c of clients){
     if(!lines.has(c))lines.set(c,{up:[],down:[]})
     const {up}=lines.get(c)
     for(let k=0;k<3;k++)script(c,t*3+k)
     up.push([t+delay,JSON.stringify(c.net.outgoing())])
     while(up[0]?.[0]<=t)game.receive(c.id,JSON.parse(up.shift()[1]))
   }
   game.step()
   for(const c of clients){
     const {down}=lines.get(c)
     down.push([t+delay,JSON.stringify(game.report(c.id,c.net.state.lootVersion))])
     while(down[0]?.[0]<=t)c.net.receive(JSON.parse(down.shift()[1]))
   }
 }
}
function room(mode,{area=9,seed=4,people=10,minutes=1,watch=['P1','P2'],sides}={}){
 const ids=Array.from({length:people},(_,i)=>'P'+(i+1)),teams=sides||ids.map((_,i)=>+(i>=5))
 const game=districtGame({ids,teams,size:1,area,seed,bout:mode,minutes,count:10}),{grid}=terrain(area)
 const clients=watch.map(id=>browser(area,id,game.report(id))),step=wire(game,clients)
 const put=(id,at)=>game.people.get(id).sim.teleport({x:at.x,y:(at.y??grid.ground(at.x,at.z))+.95,z:at.z})
 const agree=(c,slack=.12)=>{const at=game.report(c.id).me.at,p=c.sim.position();assert.ok(Math.hypot(p.x-at[0],p.y-at[1],p.z-at[2])<slack,c.id+' '+JSON.stringify({p,at}))}
 const aim=(from,to)=>{const o=from.sim.position(),q=game.report(to.id).me.at,v={x:q[0]-o.x,y:q[1]+.25-(o.y+.52),z:q[2]-o.z},n=Math.hypot(v.x,v.y,v.z);return {x:v.x/n,y:v.y/n,z:v.z/n}}
 // Two places in the open, six metres apart on level ground.
 function pair(at){
   for(let k=0;k<64;k++){
     const q={x:at.x+Math.sin(k/10)*6,z:at.z+Math.cos(k/10)*6}
     if(grid.walkable(q.x,q.z)&&grid.direct(at,q)&&Math.abs(grid.ground(q.x,q.z)-grid.ground(at.x,at.z))<.4)return q
   }
 }
 return {game,grid,clients,step,put,agree,aim,pair,plan:layout(grid,seed,10),P:game.state.bout,run(n,script){for(let i=0;i<n;i++)step(script)},
   close(){for(const c of clients)c.close();game.close()}}
}
test('a free for all in a room: real shots eliminate, the fallen comes back protected with the kit, firing ends the protection, and both browsers agree with the room throughout',()=>{
 const r=room('FFA3D'),{game,P,plan}=r,[a,d]=r.clients,state=game.state
 try{
   assert.equal(state.players.length,10);assert.ok(state.players.every(p=>!p.bot))
   assert.equal(state.vehicles.length,0);assert.equal(state.plane,undefined);assert.deepEqual(state.shops,[])
   // The first snapshot already stands everybody on the ground, before the clock starts.
   for(const c of [a,d]){
     assert.equal(c.fight.falling,false)
     const B=c.net.state.bout
     assert.deepEqual([B.mode,B.team,B.phase,B.clock,B.length],['FFA3D',false,'ready',rules.ready,60*20])
     assert.ok(plan.spawns.some(s=>flat(s,c.net.start)<.5),c.id)
     assert.equal(c.net.state.loot.length,plan.pads.length)
   }
   r.run(10)
   for(const c of [a,d]){
     r.agree(c)
     const s=c.combat.state
     assert.deepEqual([s.hp,s.armor,s.held(),s.mag,s.bag.ammo,s.bag.bandage,s.bag.frag,s.bag.cash],[100,issue.armor,'carbine',guns.carbine.mag,issue.ammo,issue.bandage,issue.frag,0])
   }
   // Face to face in the open.
   const one=state.players[0],two=state.players[1],at=plan.pads[1],spot=r.pair(at)
   assert.ok(spot)
   r.put('P1',at);r.put('P2',spot);r.run(12);r.agree(a);r.agree(d)
   // Nobody is hurt before the clock starts.
   r.run(20,b=>b===d?b.tick({},[],r.aim(d,a)):b.tick())
   assert.equal(P.phase,'ready');assert.equal(one.hp,100);assert.equal(game.report('P1').me.hp,100)
   while(P.phase==='ready')r.step()
   r.run(4);assert.equal(a.net.state.bout.phase,'live')
   // P2 shoots P1 down.
   for(let i=0;i<200&&one.hp>0;i++)r.step(b=>b===d?b.tick({},[],r.aim(d,a)):b.tick())
   // The shot landed in the tick that has just been counted.
   const fell=state.t-1
   assert.equal(one.hp,0);assert.ok(d.combat.marks>=2)
   assert.deepEqual([P.points[1],P.points[0],two.kills,one.deaths,P.by[0],P.back[0]],[1,0,1,1,1,fell+rules.wait])
   // Nothing is left where P1 fell, and the match goes on.
   assert.ok(state.loot.every(c=>c.pad));assert.equal(state.winner,null)
   r.run(6)
   assert.equal(a.combat.state.eliminated,true)
   for(const c of [a,d]){
     const B=c.net.state.bout
     assert.deepEqual(B.points,P.points);assert.deepEqual(B.stamp,P.stamp)
     assert.equal(B.back[0],fell+rules.wait)
     assert.deepEqual(table(B,c.net.state.players)[0],1)
   }
   // The fallen is told who did it, and nobody else is.
   assert.equal(a.net.state.bout.watch,1);assert.equal(d.net.state.bout.watch,-1)
   assert.ok(d.notes.includes('Eliminated P1 · 1'))
   // Four seconds later P1 stands at a spawn point with the starting kit.
   a.combat.state.bag.ammo=1
   while(one.hp<=0)r.step()
   assert.equal(state.t,fell+rules.wait)
   assert.ok(plan.spawns.some(s=>flat(s,one)<.01));assert.ok(P.guard[0]>state.t)
   r.run(8)
   const s=a.combat.state
   assert.deepEqual([s.eliminated,s.hp,s.armor,s.held(),s.mag,s.bag.ammo,s.bag.frag],[false,100,issue.armor,'carbine',guns.carbine.mag,issue.ammo,issue.frag])
   r.agree(a)
   assert.ok(plan.spawns.some(q=>flat(q,a.sim.position())<.5))
   assert.ok(a.net.state.bout.guard[0]>a.net.state.t);assert.equal(a.net.state.bout.back[0],0)
   assert.equal(a.me().hp>0,true);assert.equal(a.me().deaths,1)
   // Walking after the respawn is predicted and confirmed like any other step.
   const stood={...a.sim.position()}
   r.run(20,b=>b.tick(b===a?{b:-1}:{}));r.run(6)
   assert.ok(flat(stood,a.sim.position())>2);r.agree(a)
   // Back face to face: shots do nothing while the protection runs.
   while(one.hp>0&&P.guard[0]<=state.t+45){
     // Spend a life to have the whole three seconds again.
     game.people.get('P1').hurt(500,null);r.run(rules.wait+8)
   }
   while(one.hp<=0)r.step()
   r.put('P1',at);r.put('P2',spot);r.run(6);r.agree(a);r.agree(d)
   assert.ok(P.guard[0]>state.t+20)
   const marks=d.combat.marks
   r.run(12,b=>b===d?b.tick({},[],r.aim(d,a)):b.tick())
   assert.equal(one.hp,100);assert.equal(game.report('P1').me.hp,100);assert.equal(d.combat.marks,marks)
   assert.ok(P.guard[0]>state.t)
   // P1 fires once, into the air: the protection is over on the room and in both browsers.
   let shot=false
   r.run(6,b=>b===a&&!shot?(shot=true,b.tick({},[],{x:0,y:1,z:0})):b.tick())
   assert.equal(P.guard[0],0)
   for(const c of [a,d])assert.equal(c.net.state.bout.guard[0],0)
   for(let i=0;i<200&&one.hp>0;i++)r.step(b=>b===d?b.tick({},[],r.aim(d,a)):b.tick())
   assert.equal(one.hp,0);assert.equal(P.points[1],2)
   // A fall outside the area, with no rival's hit before it, costs a point and is nobody's.
   while(one.hp<=0)r.step()
   r.run(rules.claim/1+rules.guard)
   const points=P.points[1]
   game.people.get('P2').hurt(500,null);r.run(6)
   assert.equal(two.hp,0);assert.equal(P.points[1],points-1);assert.equal(two.kills,2)
   assert.equal(d.net.state.bout.points[1],points-1);assert.equal(d.net.state.bout.watch,-1)
   while(two.hp<=0)r.step()
   r.run(8);r.agree(d);assert.equal(d.combat.state.eliminated,false)
   // The browsers never jumped except when the room put them somewhere.
   for(const c of [a,d])assert.ok(c.errors.filter(e=>e>1.5).length<=12,c.id+' '+c.errors.filter(e=>e>1.5).length)
 }finally{r.close()}
})
test('a room: a case is taken from with the ordinary command and comes back; the clock runs out and both browsers read the same final table',()=>{
 const r=room('FFA3D',{seed:11}),{game,P,plan}=r,[a,d]=r.clients,state=game.state
 try{
   while(P.phase==='ready')r.step()
   // P1 stands on the first case and takes what it holds.
   const pad=plan.pads[0]
   r.put('P1',pad);r.run(8);r.agree(a)
   // A browser is told where a case is, never what is in it.
   const box=state.loot.find(c=>c.pad===1)
   assert.deepEqual(box.stock,stocks[0])
   for(const c of [a,d])assert.equal(c.net.state.loot.find(q=>flat(q,pad)<.01).id,box.id)
   let sent=false
   r.run(10,b=>b.tick({},b===a&&!sent?(sent=true,['take']):[]))
   const s=a.combat.state
   assert.ok([order[s.g0],order[s.g1]].includes('assault'),'the rifle is carried')
   assert.equal(s.bag.ammo,issue.ammo+stocks[0].ammo)
   assert.ok(a.notes.some(t=>/equipped|collected/.test(t)),a.notes.join())
   // The emptied case is gone for everybody.
   assert.equal(state.loot.some(c=>c.id===box.id),false)
   for(const c of [a,d])assert.equal(c.net.state.loot.some(q=>q.id===box.id),false)
   // Twenty seconds later a full one stands there again, for everybody.
   r.run(rules.cases+6)
   const fresh=state.loot.find(c=>c.pad===1)
   assert.deepEqual(fresh.stock,stocks[0]);assert.notEqual(fresh.id,box.id);assert.ok(flat(fresh,pad)<.01)
   for(const c of [a,d])assert.equal(c.net.state.loot.find(q=>flat(q,pad)<.01).id,fresh.id)
   // Nothing is sold: the buy command finds no station.
   sent=false
   r.run(8,b=>b.tick({},b===d&&!sent?(sent=true,['buy:smg']):[]))
   assert.ok(d.notes.includes('Move to a buy station'));assert.equal(d.combat.state.held(),'carbine')
   // One point for P2, then the clock runs out.
   const at=plan.pads[1],spot=r.pair(at),one=state.players[0]
   r.put('P1',at);r.put('P2',spot);r.run(10)
   for(let i=0;i<200&&one.hp>0;i++)r.step(b=>b===d?b.tick({},[],r.aim(d,a)):b.tick())
   assert.equal(P.points[1],1)
   // The last minute is announced from the same clock in both browsers.
   assert.ok(P.clock<1200&&a.net.state.bout.clock-P.clock<=4&&a.net.state.bout.clock>=P.clock)
   while(state.winner===null&&P.clock>30)game.step()
   r.run(60)
   assert.deepEqual([P.phase,state.winner,state.t],['over',state.players[1].team,rules.ready+60*20])
   for(const c of [a,d]){
     const v=c.net.state,B=v.bout
     assert.deepEqual([B.phase,B.clock,v.winner],['over',0,state.winner])
     assert.deepEqual(B.points,P.points)
     assert.deepEqual(table(B,v.players),table(P,state.players))
     // Damage and times out are as the room has them, though they are otherwise sent once a second.
     assert.deepEqual(v.players.map(p=>[p.dealt||0,p.deaths||0]),state.players.map(p=>[p.dealt||0,p.deaths||0]))
     assert.equal(v.places[c.me().team],state.places[c.me().team])
   }
   assert.equal(a.net.state.places[a.me().team],2);assert.equal(d.net.state.places[d.me().team],1)
   // Nothing moves after the end.
   const t=state.t;r.run(10);assert.equal(state.t,t)
 }finally{r.close()}
})
test('a team deathmatch room with bots: they fight, people fall and come back unscripted, and the browsers keep agreeing with the room',()=>{
 const r=room('TDM3D',{area:14,seed:21,people:2,minutes:2,watch:['P1','P2'],sides:[0,1]}),{game,P}=r,[a,d]=r.clients,state=game.state
 try{
   assert.equal(state.players.filter(p=>p.bot).length,8)
   assert.deepEqual([0,1].map(t=>state.players.filter(p=>p.team===t).length),[5,5])
   assert.deepEqual(state.players.filter(p=>!p.bot).map(p=>p.team),[0,1])
   const back=new Map([[a,0],[d,0]]),was=new Map([[a,true],[d,true]]),settle=new Map()
   let checks=0
   while(state.winner===null&&state.t<20*200){
     // Both walk towards the middle of the area, into the fight.
     r.step((b,k)=>{
       const me=b.me(),z=state.zone
       b.tick(me&&me.hp>0?{b:-1,run:true,yaw:Math.atan2(me.x-z.x,me.z-z.z)}:{})
     })
     for(const c of [a,d]){
       const up=game.state.players.find(p=>p.id===c.id).hp>0
       if(up&&!was.get(c)){back.set(c,back.get(c)+1);settle.set(c,state.t+10)}
       was.set(c,up)
       // Ten ticks after each respawn the browser stands where the room put it.
       if(settle.get(c)===state.t&&up){
         const at=game.report(c.id).me.at,p=c.sim.position()
         assert.ok(Math.hypot(p.x-at[0],p.z-at[2])<2.5,c.id+' after respawn '+JSON.stringify({p,at}))
         assert.equal(c.combat.state.eliminated,false);assert.ok(c.combat.state.hp>0)
         checks++
       }
     }
   }
   r.run(8)
   assert.ok(back.get(a)+back.get(d)>=2,'respawns '+back.get(a)+' '+back.get(d));assert.ok(checks>=2)
   assert.notEqual(state.winner,null);assert.equal(P.phase,'over')
   const score=sides(P,state.players)
   assert.ok(score.score[0]+score.score[1]>=4,'score '+score.score)
   for(const c of [a,d]){
     const v=c.net.state
     assert.deepEqual(v.bout.points,P.points);assert.deepEqual(sides(v.bout,v.players).score,score.score)
     assert.equal(v.winner,state.winner);assert.equal(v.places[c.me().team],state.places[c.me().team])
   }
 }finally{r.close()}
})
test('somebody arrives late and takes a bot\'s place, somebody leaves and a bot plays on, and the one who left gets the place back',()=>{
 const r=room('TDM3D',{area:9,seed:8,people:3,minutes:3,watch:['P1']}),{game,P,plan}=r,[a]=r.clients,state=game.state
 try{
   assert.equal(game.seat(),true)
   r.run(rules.ready+100)
   const bots=state.players.filter(p=>p.bot).length
   // P9 arrives: the side with fewer people takes them, in the place of a bot.
   const team=game.admit('P9')
   assert.equal(team,1);assert.equal(game.admit('P9'),null)
   const nine=state.players.find(p=>p.id==='P9')
   assert.deepEqual([nine.bot,nine.team,nine.hp],[false,1,100]);assert.equal(state.players.filter(p=>p.bot).length,bots-1)
   assert.equal(state.players.length,10)
   const first=game.report('P9')
   assert.ok(first);assert.equal(first.me.falling,false);assert.equal(first.loot.length,state.loot.length)
   const late=browser(9,'P9',first);r.clients.push(late)
   assert.ok(plan.spawns.some(s=>flat(s,late.net.start)<.5))
   const B=late.net.state.bout
   assert.deepEqual([B.mode,B.phase,B.clock],['TDM3D','live',P.clock]);assert.ok(B.guard[nine.n]>state.t)
   r.run(10);r.agree(late)
   assert.deepEqual([late.combat.state.held(),late.combat.state.hp,late.combat.state.bag.ammo],['carbine',100,issue.ammo])
   const from={...late.sim.position()}
   r.run(30,b=>b.tick(b===late?{b:-1}:{}));r.run(6)
   assert.ok(flat(from,late.sim.position())>2);r.agree(late)
   // The people already there read the newcomer's name in the same place.
   assert.equal(a.net.state.players[nine.n].id,'P9');assert.equal(a.net.state.players[nine.n].bot,false)
   // P2 leaves: a bot plays on in the place, with its points.
   const two=state.players.find(p=>p.id==='P2')
   P.points[two.n]=3
   game.release('P2')
   assert.equal(two.bot,true);assert.equal(game.report('P2'),undefined)
   const at={x:two.x,z:two.z}
   r.run(20*15)
   assert.ok(flat(two,at)>2||two.deaths>0,'the bot moves');assert.ok(P.points[two.n]>=3)
   assert.equal(a.net.state.players[two.n].bot,true)
   // P2 comes back and finds their own place, points and all.
   assert.equal(game.admit('P2'),two.team)
   assert.equal(two.bot,false);assert.ok(game.report('P2'));assert.ok(P.points[two.n]>=3)
   const again=browser(9,'P2',game.report('P2'));r.clients.push(again)
   r.run(10);r.agree(again)
   // The newcomer leaves while waiting to come back: the bot in the place comes back instead.
   game.people.get('P9').hurt(500,null);r.run(3)
   assert.equal(nine.hp,0)
   r.clients.splice(r.clients.indexOf(late),1);late.close()
   game.release('P9')
   r.run(rules.wait+2)
   assert.ok(nine.bot&&nine.hp>0)
   assert.equal(state.winner,null)
   // With every place taken by a person there is none to give.
   for(let i=0;i<9;i++)if(game.seat())game.admit('Q'+i)
   assert.equal(state.players.filter(p=>p.bot).length,0);assert.equal(game.seat(),false);assert.equal(game.admit('Q99'),null)
   assert.deepEqual([0,1].map(t=>state.players.filter(p=>p.team===t).length),[5,5])
 }finally{r.close()}
})
test('the hub opens these rooms for up to ten people, fills them with bots, lets people in and out during the match and starts a rematch',()=>{
 const district={known,count:()=>20,start:districtGame}
 const h=hub(null,district),people=Array.from({length:14},()=>h.request({op:'hello'}))
 const act=(i,op,data={})=>h.request({key:people[i].key,op,...data}),cfg={mode:'District',size:1,cap:10,area:9,skill:1,bout:'FFA3D',minutes:3}
 let ticks=0
 // The room moves on a tick, and everybody named says they are still there once a second.
 const keep=list=>{h.advance();if(++ticks%20===0)for(const i of list)act(i,'poll')}
 for(const bad of [{size:2},{cap:16},{cap:8},{area:108},{transport:true},{plant:true},{bout:'Sabotage3D'},{bout:true},{bout:'FFA'},{minutes:4},{minutes:undefined},{minutes:'5'},{ladder:true}])
   assert.throws(()=>act(0,'create',{...cfg,...bad}),JSON.stringify(bad))
 // The length belongs to these rooms only.
 assert.throws(()=>act(0,'create',{mode:'District',size:1,cap:16,area:9,skill:1,bout:undefined,minutes:undefined,plant:1}))
 const {code}=act(0,'create',cfg)
 assert.deepEqual([act(0,'poll').bout,act(0,'poll').minutes],['FFA3D',3])
 // A game that does not know the mode cannot walk in on it.
 assert.throws(()=>act(1,'join',{code}),/Update the game/)
 act(1,'join',{code,bout:true});act(2,'join',{code,bout:true})
 const {round,duty}=act(0,'start'),game=h.rooms.get(code).game,P=game.state.bout,state=game.state
 assert.equal(duty.players.length,10);assert.equal(duty.bout[0],0);assert.equal(P.length,3*60*20)
 assert.equal(state.players.filter(p=>p.bot).length,7)
 assert.equal(new Set(state.players.map(p=>p.team)).size,10)
 // Nobody shares a side, so nobody's marks on the map reach anybody else.
 assert.deepEqual(duty.players.slice(0,3).map(p=>p[1]),[0,1,2])
 for(let i=0;i<120;i++)keep([0,1,2])
 // Somebody walks in during the match and is seated in a bot's place.
 act(3,'join',{code,bout:true})
 const id=people[3].id,seat=state.players.find(p=>p.id===id)
 assert.ok(seat&&!seat.bot);assert.equal(state.players.filter(p=>p.bot).length,6)
 const seen=act(3,'poll',{roster:true})
 assert.equal(seen.round,round);assert.equal(seen.duty.players.length,10);assert.equal(seen.duty.me.falling,false)
 assert.equal(seen.roster.length,4);assert.equal(seen.loading,undefined)
 // Their orders are taken like anybody's.
 act(3,'poll',{round,duty:{commands:[{n:seen.duty.me.ack+1001,a:0,b:0,y:0,f:0}],loot:seen.duty.lootVersion}})
 h.advance();assert.equal(act(3,'poll').duty.me.ack,seen.duty.me.ack+1001)
 // One leaves and a bot takes the place; an old game still cannot join.
 act(1,'leave')
 assert.equal(state.players.filter(p=>p.bot).length,7)
 assert.throws(()=>act(1,'join',{code}),/Update the game/)
 // The one who left comes back to the same place.
 const old=state.players.find(p=>p.id===people[1].id).n
 act(1,'join',{code,bout:true})
 assert.equal(state.players[old].id,people[1].id);assert.equal(state.players[old].bot,false)
 // The room holds ten people and no more, bots making room for each.
 for(let i=4;i<10;i++)act(i,'join',{code,bout:true})
 assert.equal(state.players.filter(p=>p.bot).length,0)
 assert.throws(()=>act(10,'join',{code,bout:true}),/Room unavailable/)
 for(let i=4;i<10;i++)act(i,'leave')
 // The match is played to the end of its clock.
 while(state.winner===null&&state.t<20*60*5)keep([0,1,2,3])
 assert.notEqual(state.winner,null);assert.equal(P.phase,'over')
 assert.ok(state.t>=rules.ready+P.length&&state.t<=rules.ready+P.length+rules.extra)
 const last=act(0,'poll').duty
 assert.equal(unwire(last.bout,last.t).phase,'over');assert.deepEqual(unwire(last.bout,last.t).points,P.points)
 // Nobody walks in on a match that is over; the host starts the rematch for everybody in the room.
 for(let i=4;i<14;i++)people[i]=h.request({op:'hello'})
 assert.throws(()=>act(10,'join',{code,bout:true}),/Room unavailable/)
 assert.throws(()=>act(1,'start'),/host/)
 const next=act(0,'start')
 assert.notEqual(next.round,round)
 const rematch=h.rooms.get(code).game
 assert.notEqual(rematch,game);assert.equal(rematch.state.winner,null);assert.equal(rematch.state.bout.phase,'ready')
 assert.equal(rematch.state.players.filter(p=>!p.bot).length,4);assert.deepEqual(rematch.state.bout.points,Array(10).fill(0))
 for(const i of [0,1,2,3])act(i,'leave')
 assert.equal(h.rooms.size,0)
 // Team deathmatch: the first five people on one side, the next on the other.
 const team=act(0,'create',{...cfg,bout:'TDM3D',minutes:5}).code
 for(let i=1;i<7;i++)act(i,'join',{code:team,bout:true})
 const started=act(0,'start').duty
 assert.deepEqual(started.players.slice(0,7).map(p=>p[1]),[0,0,0,0,0,1,1])
 const tdm=h.rooms.get(team).game
 assert.deepEqual([0,1].map(t=>tdm.state.players.filter(p=>p.team===t).length),[5,5])
 // A late arrival goes to the side with fewer people.
 act(7,'join',{code:team,bout:true})
 assert.equal(tdm.state.players.find(p=>p.id===people[7].id).team,1)
 for(let i=0;i<8;i++)act(i,'leave')
 assert.equal(h.rooms.size,0)
 // The public queue keeps these rooms apart by mode and length, and from every other kind of room.
 for(const i of [0,1,2,3,4,5,6,7])people[i]=h.request({op:'hello'})
 act(0,'queue',cfg);act(1,'queue',{...cfg,minutes:5});act(2,'queue',{...cfg,bout:'TDM3D'});act(3,'queue',{mode:'District',size:1,cap:10,area:9,skill:1,plant:true})
 act(4,'queue',{mode:'District',size:1,cap:16,area:9,skill:1,transport:true});act(5,'queue',cfg)
 const codes=[0,1,2,3,4,5].map(i=>act(i,'poll').code)
 assert.equal(new Set(codes).size,5);assert.equal(codes[0],codes[5])
 assert.equal(act(3,'poll').bout,undefined);assert.equal(act(4,'poll').bout,undefined);assert.equal(act(2,'poll').bout,'TDM3D')
 // The queued match starts, and the next one to queue for the same thing joins it as it runs.
 const queued=h.rooms.get(codes[0])
 for(let i=0;i<200&&!queued.game;i++)keep([0,1,2,3,4,5])
 assert.ok(queued.game);assert.equal(queued.game.state.players.filter(p=>!p.bot).length,2)
 for(let i=0;i<100;i++)keep([0,1,2,3,4,5])
 act(6,'queue',cfg)
 assert.equal(act(6,'poll').code,codes[0]);assert.equal(queued.game.state.players.filter(p=>!p.bot).length,3)
 assert.ok(act(6,'poll').duty)
 // The server list shows it as open while it runs, with its mode and length.
 const rows=act(7,'list').rooms,row=rows.find(x=>x.bout==='FFA3D'&&x.minutes===3)
 assert.deepEqual([row.kind,row.state,row.open,row.people,row.cap,row.size],['queue','running',true,3,10,1])
 const shown=listRow(row)
 assert.deepEqual([shown.bout,shown.minutes],['FFA3D',3])
 assert.equal(modeName(shown),'Free for all');assert.match(rowText(shown),/Ten players · 3 min/)
 assert.deepEqual(entry(JSON.stringify(row),9),{op:'queue',data:{mode:'District',size:1,cap:10,area:9,skill:1,bout:'FFA3D',minutes:3}})
 assert.equal(entry(JSON.stringify(row),4),null)
 assert.equal(modeName(listRow(rows.find(x=>x.bout==='TDM3D'))),'Team deathmatch')
 // A row with a length nobody offers is shown as an ordinary room, not as this mode.
 assert.equal(listRow({...row,minutes:4}).bout,undefined);assert.equal(listRow({...row,bout:'Other'}).bout,undefined)
 for(const i of [0,1,2,3,4,5,6])act(i,'leave')
 assert.equal(h.rooms.size,0)
})
test('a room with respawns runs in a district thread like any other room, with a late arrival and a leaver',async()=>{
 const host=districts(1),game=host.start({ids:['P1','P2'],teams:[0,0],size:1,area:9,seed:6,skill:1,count:10,bout:'FFA3D',minutes:3})
 const until=async f=>{for(let i=0;i<6000&&!f();i++){game.step();await new Promise(r=>setTimeout(r,1))}assert.ok(f())}
 try{
   assert.equal(game.seat(),false)
   await until(()=>game.report('P1'))
   const first=game.report('P1')
   assert.equal(first.players.length,10);assert.equal(first.vehicles.length,0)
   assert.deepEqual([unwire(first.bout,first.t).mode,unwire(first.bout,first.t).length],['FFA3D',3*60*20])
   assert.equal(new Set(first.players.map(p=>p[1])).size,10)
   // Orders cross to the thread and back.
   game.receive('P1',{commands:[1,2,3].map(n=>({n,a:0,b:0,y:0,f:0})),loot:-1})
   await until(()=>game.report('P1').me.ack===3)
   await until(()=>unwire(game.report('P1').bout,game.report('P1').t).phase==='live')
   // Somebody arrives: the thread seats them and answers with their first report.
   assert.equal(game.seat(),true)
   game.admit('P7')
   assert.equal(game.state.players.find(p=>p.id==='P7').bot,false)
   await until(()=>game.report('P7'))
   const late=game.report('P7'),seat=game.state.players.find(p=>p.id==='P7')
   assert.equal(late.me.falling,false);assert.equal(late.players.filter(p=>p[0]==='P7').length,1)
   assert.ok(Number.isInteger(seat.team)&&!seat.bot)
   assert.equal(unwire(late.bout,late.t).phase,'live')
   game.receive('P7',{commands:[{n:late.me.ack+1,a:0,b:0,y:0,f:0}],loot:-1})
   await until(()=>game.report('P7').me.ack===late.me.ack+1)
   // And leaves again: a bot has the place.
   game.release('P7')
   await until(()=>game.state.players.find(p=>p.id==='P7')?.bot)
   assert.equal(game.report('P7'),undefined)
   game.release('P2');await until(()=>game.state.players[1].bot)
 }finally{
   game.close()
   await until(()=>host.available())
 }
})
