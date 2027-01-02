// Sabotage 3D: the round rules on the real district maps, its bots, its part of
// a room snapshot, and proof that a battle royale runs as before without it.
import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {places} from '../src/geo.js'
import {district} from '../src/district.js'
import {ready} from '../src/physics.js'
import {field} from '../src/field.js'
import {royale,fits} from '../src/royale.js'
import {loadout,goods} from '../src/loadout.js'
import {guns,order} from '../src/arsenal.js'
import {nodes,covers} from '../src/indoors.js'
import {snapshot,blankState,restore} from '../src/duty.js'
import {valid} from '../src/orders.js'
import {layout,setup,sabotage3d,rules,pay,refit,buying,leash,usable,siteAt,purse,wire,unwire} from '../src/sabotage3d.js'
await ready
globalThis.document={createElement:canvasStub}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const made=new Map()
function land(i){
 if(!made.has(i)){const level=district(i);made.set(i,{level,grid:field(level.site.ground,level.solids,level.site.base)})}
 return made.get(i)
}
const shut=level=>level.doors.map(d=>({...d,open:false}))
// Ten bots, or ten people who do only what the test tells them.
function table(area,seed,people=0){
 const {level,grid}=land(area),ids=Array.from({length:people},(_,i)=>'P'+(i+1)),gear=new Map(ids.map(id=>[id,loadout()])),musters=[],holds=[]
 const match=royale({field:grid,...setup,seed,humans:ids.map((id,i)=>({id,team:+(i>=5)})),doors:shut(level)})
 const plan=layout(grid,seed)
 sabotage3d(match,plan,{field:grid,seed,
   muster(p,at,fresh,cash){refit(gear.get(p.id),fresh,cash);musters.push({id:p.id,at,fresh,cash})},
   hold(p,at){holds.push({id:p.id,at});Object.assign(p,at)}})
 const P=match.state.plant,get=id=>match.state.players.find(p=>p.id===id)
 const carry=s=>({bag:s.bag,guns:[order[s.g0],order[s.g1]],gun:s.held(),armor:s.armor})
 for(const id of ids)match.sync(id,carry(gear.get(id)))
 const api={match,state:match.state,P,plan,grid,level,gear,musters,holds,get,
   step(n=1){for(let i=0;i<n;i++)match.step()},
   put(id,at,more={}){match.sync(id,{x:at.x,y:at.y??grid.ground(at.x,at.z),z:at.z,speed:0,...more})},
   live(){while(P.phase==='buy')match.step()},
   side:attacking=>match.state.players.filter(p=>(p.team===P.attackers)===attacking),
   // Everybody of one side falls to somebody of the other.
   wipe(attacking){const by=api.side(!attacking).find(p=>p.hp>0);for(const p of api.side(attacking))if(p.hp>0)match.hit(p,500,by)},
   // Hold Use at a site until the charge is planted there.
   plant(site=1){
     const id=P.charge.carrier
     api.put(id,P.sites[site],{use:true});api.step(rules.plant)
     assert.equal(P.phase,'planted');match.sync(id,{use:false})
     return id
   },
   // Let the round that just ended pass into the next buy time.
   next(){while(P.phase==='over'&&match.state.winner===null)match.step()}
 }
 return api
}
const digest=state=>JSON.stringify([state.t,state.winner,state.alive,state.places,state.zone.x,state.zone.r,state.loot.map(c=>[c.id,c.x,c.z,c.stock]),
 state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.hp,p.armor,p.kills,p.gun,p.cash,p.yaw])])

test('the play area is laid out by seed on every district: two sites, opposite ends and one fixed circle',()=>{
 const seen=new Set()
 for(const [i,place] of places.entries()){
   const {grid}=land(i)
   for(const seed of [1,7,961]){
     const a=layout(grid,seed),name=place.name+' '+seed
     assert.deepEqual(layout(grid,seed),a,name)
     assert.equal(a.fault,0,name)
     // 140 m across, with both sites and both ends well inside it.
     assert.ok(a.zone.r*2>=120&&a.zone.r*2<=160)
     for(const q of [...a.sites,...a.spawns]){
       assert.ok(flat(q,a.zone)<a.zone.r-12,name)
       assert.ok(Math.abs(q.x)<grid.half-20&&Math.abs(q.z)<grid.half-20)
     }
     const [A,B]=a.sites,[T,D]=a.spawns
     // A is the shop floor of the furnished building, B open ground nearby.
     assert.ok(covers(A)&&A.node==='S'&&!covers(B)&&grid.walkable(B.x,B.z),name)
     assert.ok(flat(nodes.O,B)>=28&&flat(nodes.O,B)<=60,name)
     assert.ok(grid.walkable(T.x,T.z)&&grid.walkable(D.x,D.z))
     // The ends face each other across the sites, and the defenders are the nearer.
     assert.ok(flat(T,D)>55,name)
     for(const q of [nodes.O,B]){
       const walk=(from)=>{let n=0,p=from;for(const s of grid.path(from,q)){n+=flat(p,s);p=s}return n}
       assert.ok(walk(D)+8<=walk(T),name)
       assert.ok(walk(T)<140,name)
     }
     seen.add(i+':'+B.x+','+B.z+':'+T.x+','+T.z)
   }
 }
 // Seeds move the second site and the ends.
 assert.ok(seen.size>places.length*2)
})
test('a match starts on the ground in buy time: two teams of five, pistols, the same money, no aircraft, vehicles or cases',()=>{
 const t=table(9,5),{state,P}=t
 assert.equal(state.players.length,10)
 assert.deepEqual([0,1].map(team=>state.players.filter(p=>p.team===team).length),[5,5])
 assert.equal(state.plane,undefined);assert.equal(state.vehicles.length,0);assert.equal(state.loot.length,0);assert.equal(state.shops.length,0)
 assert.equal(P.round,1);assert.equal(P.phase,'buy');assert.equal(P.clock,rules.buy);assert.deepEqual(P.score,[0,0])
 for(const p of state.players){
   const home=P.spawns[p.team===P.attackers?0:1]
   assert.ok(!p.air&&!p.boarded&&p.hp===100)
   assert.ok(flat(p,home)<rules.spawn,p.id)
   assert.equal(p.y,t.grid.ground(p.x,p.z))
 }
 // One attacker carries the charge.
 const carrier=t.get(P.charge.carrier)
 assert.ok(carrier&&carrier.team===P.attackers&&!P.charge.planted)
 // The circle neither moves nor closes, and hurts outside.
 const zone={...state.zone}
 t.step(rules.buy+rules.round+200)
 assert.deepEqual({...state.zone,to:undefined},{...zone,to:undefined})
 assert.equal(state.zone.r,rules.radius);assert.equal(state.zone.until,Infinity);assert.equal(state.stages[0].damage,rules.hurt)
})
test('bots buy within their means from the buy list, and only weapons a bot can use',()=>{
 const sold=Object.values(goods).filter(([item])=>guns[item]&&!guns[item].side).map(([item])=>item)
 for(const seed of [1,2,3]){
   const t=table(0,seed),{state,P}=t
   for(let round=1;round<=3&&state.winner===null;round++){
     for(const p of state.players){
       assert.ok(p.cash>=0&&Number.isInteger(p.cash),p.id+' '+p.cash)
       assert.ok(p.gun==='pistol'||sold.includes(p.gun)&&fits(p.gun),p.gun)
       assert.ok(p.armor<=100)
       if(round===1){
         // With the opening sum a bot takes a weapon, and a plate when it has the money left.
         const spent=pay.start-p.cash,bill=(p.gun==='pistol'?0:goods[p.gun][2])+(p.armor/50)*goods.plate[2]
         assert.equal(spent,bill,p.id)
         assert.ok(p.gun!=='pistol'||pay.start<Math.min(...sold.map(id=>goods[id][2])))
       }
     }
     t.live();while(P.phase!=='over')t.step()
     t.next()
   }
 }
})
test('nobody is hurt or leaves their end during buy time, and buying is open there only',()=>{
 const t=table(9,5,10),{P,state}=t,me=t.get('P1'),rival=t.get('P6'),home=P.spawns[me.team===P.attackers?0:1]
 assert.ok(buying(P,me));assert.equal(leash(P,me),null)
 assert.equal(t.match.hit(me,60,rival),false);assert.equal(me.hp,100)
 // Past the edge of the end a person is put back inside it.
 t.put('P1',{x:home.x+20,z:home.z});t.step()
 assert.equal(t.holds.at(-1).id,'P1')
 assert.ok(flat(me,home)<=rules.spawn&&flat(me,home)>rules.spawn-1)
 assert.ok(buying(P,me))
 // A real purchase with the match's money, through the existing buy().
 const s=t.gear.get('P1'),spill={}
 assert.equal(s.bag.cash,pay.start);assert.equal(s.held(),'pistol')
 assert.equal(s.buy('smg',spill),1);assert.equal(s.held(),'smg');assert.equal(s.bag.cash,pay.start-goods.smg[2])
 t.match.sync('P1',{guns:[order[s.g0],order[s.g1]],gun:s.held()})
 s.bag.ammo=0
 t.live()
 assert.equal(P.phase,'live');assert.equal(P.clock,rules.round)
 // Each weapon in hand is issued one spare load as the round goes live.
 assert.ok(s.bag.ammo>=48)
 assert.ok(!buying(P,me));assert.equal(leash(P,me),null)
 assert.equal(t.match.hit(me,60,rival),true);assert.equal(me.hp,40)
 // A team mate cannot hurt, and a first fall is final: no knockdown.
 assert.equal(t.match.hit(me,60,t.get('P2')),false)
 t.match.hit(me,60,rival)
 assert.equal(me.hp,0);assert.ok(!me.down);assert.equal(state.winner,null)
})
test('a round ends when time runs out with nothing planted: the defenders win',()=>{
 const t=table(9,5,10),{P}=t
 t.step(rules.buy+rules.round-1);assert.equal(P.phase,'live')
 t.step();assert.equal(P.phase,'over')
 assert.deepEqual(P.last,{team:1-P.attackers,how:'time'});assert.equal(P.score[1-P.attackers],1)
})
test('a round ends when one side is eliminated before the plant',()=>{
 for(const attacking of [true,false]){
   const t=table(9,5,10),{P}=t
   t.live();t.wipe(attacking);t.step()
   assert.deepEqual(P.last,{team:attacking?1-P.attackers:P.attackers,how:'eliminated'})
 }
})
test('planting takes three seconds of Use at a site, starts again when released or hit, and only the carrier can',()=>{
 const t=table(9,5,10),{P}=t
 t.live()
 const id=P.charge.carrier,carrier=t.get(id),mate=t.side(true).find(p=>p!==carrier),rival=t.side(false)[0]
 // Not away from a site, and not by somebody without the charge.
 t.match.sync(id,{use:true});t.step(rules.plant+5);assert.equal(P.phase,'live');assert.equal(P.progress,0)
 t.put(mate.id,P.sites[1],{use:true});assert.equal(usable(P,mate),'');t.step(rules.plant+5);assert.equal(P.phase,'live')
 t.match.sync(mate.id,{use:false})
 t.put(id,P.sites[1],{use:true})
 assert.equal(siteAt(P,carrier),1);assert.equal(usable(P,carrier),'plant')
 t.step(rules.plant-20);assert.equal(P.progress,rules.plant-20);assert.equal(P.by,id)
 // Released: it starts from nothing.
 t.match.sync(id,{use:false});t.step();assert.equal(P.progress,0);assert.equal(P.by,null)
 t.match.sync(id,{use:true});t.step(30);assert.equal(P.progress,30)
 // Hit: it starts from nothing while Use stays held.
 t.match.hit(carrier,10,rival);t.step();assert.equal(P.progress,1)
 // Walking: no progress either.
 t.match.sync(id,{speed:4});t.step(10);assert.equal(P.progress,0)
 t.match.sync(id,{speed:0})
 t.step(rules.plant-1);assert.equal(P.phase,'live')
 const cash=purse(carrier)
 t.step()
 assert.equal(P.phase,'planted');assert.equal(P.clock,rules.fuse)
 assert.deepEqual([P.charge.planted,P.charge.site,P.charge.carrier,P.charge.x,P.charge.z],[true,1,null,carrier.x,carrier.z])
 assert.equal(purse(carrier),cash+pay.plant)
 // The other site works the same way, indoors.
 const u=table(9,5,10);u.live()
 u.put(u.P.charge.carrier,{...nodes.S,x:nodes.S.x+1.5},{use:true});u.step(rules.plant)
 assert.equal(u.P.phase,'planted');assert.equal(u.P.charge.site,0)
})
test('the fuse ends the round for the attackers, even after all of them fell',()=>{
 const t=table(9,5,10),{P,state}=t
 t.live();t.plant()
 t.wipe(true);t.step(5)
 assert.equal(P.phase,'planted')
 t.step(rules.fuse-7);assert.equal(P.phase,'planted')
 t.step(2)
 assert.deepEqual(P.last,{team:P.attackers,how:'detonated'})
 assert.ok(state.blasts.some(b=>b.x===P.charge.x&&b.z===P.charge.z))
})
test('eliminating the defenders after the plant ends the round at once',()=>{
 const t=table(9,5,10),{P}=t
 t.live();t.plant();t.wipe(false);t.step()
 assert.deepEqual(P.last,{team:P.attackers,how:'eliminated'})
})
test('defusing takes five seconds of Use beside the charge, starts again when released and continues under fire',()=>{
 const t=table(9,5,10),{P}=t
 t.live();t.plant()
 const c=P.charge,[hero,other]=t.side(false),rival=t.side(true)[0]
 // Too far, and the attackers cannot.
 t.put(hero.id,{x:c.x+rules.reach+1,z:c.z},{use:true});assert.equal(usable(P,hero),'');t.step(20);assert.equal(P.progress,0)
 t.match.sync(rival.id,{use:true});t.put(rival.id,c,{use:true});assert.equal(usable(P,rival),'');t.step(20);assert.equal(P.progress,0)
 t.put(hero.id,{x:c.x+1,z:c.z},{use:true});assert.equal(usable(P,hero),'defuse')
 t.step(60);assert.equal(P.progress,60);assert.equal(P.by,hero.id)
 // A second pair of hands does not take it over or speed it up.
 t.put(other.id,{x:c.x-1,z:c.z},{use:true});t.step(10);assert.equal(P.progress,70);assert.equal(P.by,hero.id)
 t.match.sync(other.id,{use:false})
 t.match.sync(hero.id,{use:false});t.step();assert.equal(P.progress,0)
 t.match.sync(hero.id,{use:true});t.step(40)
 t.match.hit(hero,10,rival);t.step(rules.defuse-41);assert.equal(P.phase,'planted');assert.equal(P.progress,rules.defuse-1)
 const cash=purse(hero)
 t.step()
 assert.deepEqual(P.last,{team:1-P.attackers,how:'defused'})
 assert.equal(purse(hero),cash+pay.defuse+pay.win)
})
test('the charge stays where its carrier fell, and any attacker who walks over it carries it on',()=>{
 const t=table(9,5,10),{P,grid}=t
 t.live()
 const first=t.get(P.charge.carrier),[second]=t.side(true).filter(p=>p!==first),rival=t.side(false)[0]
 t.put(first.id,{x:P.sites[1].x+11.3,z:P.sites[1].z+9.1});t.step()
 assert.deepEqual([P.charge.x,P.charge.z],[first.x,first.z])
 t.match.hit(first,500,rival);t.step()
 const c=P.charge,at=grid.center(grid.closest(first.x,first.z))
 assert.equal(c.carrier,null);assert.ok(!c.planted)
 // It rests in the middle of a clear cell, on the ground.
 assert.deepEqual([c.x,c.z],[at.x,at.z]);assert.equal(c.y,grid.ground(c.x,c.z));assert.ok(flat(c,first)<2.2)
 // Not a defender, and not from too far.
 t.put(rival.id,c);t.put(second.id,{x:c.x+rules.pickup+.5,z:c.z});t.step(3)
 assert.equal(c.carrier,null)
 t.put(second.id,{x:c.x+1,z:c.z});t.step()
 assert.equal(P.charge.carrier,second.id)
 t.put(second.id,P.sites[1]);t.step()
 assert.deepEqual([P.charge.x,P.charge.z],[P.sites[1].x,P.sites[1].z])
 // What the fallen carried is left for others, but their money stays theirs.
 assert.ok(t.state.loot.length>0&&t.state.loot.every(k=>!k.stock.cash&&!k.stock.pistol))
 // Indoors it comes to rest on the route a bot can walk, on the same floor.
 const u=table(9,5,10);u.live()
 const holder=u.get(u.P.charge.carrier)
 u.put(holder.id,{x:-3,y:3.2,z:-6.4});u.step();u.match.hit(holder,500,u.side(false)[0]);u.step()
 assert.equal(u.P.charge.node,'A');assert.deepEqual([u.P.charge.x,u.P.charge.y,u.P.charge.z],[nodes.A.x,nodes.A.y,nodes.A.z])
})
test('money: the same sum each half, round pay with a bonus for a losing run, and pay for eliminations',()=>{
 const t=table(9,5,10),{P}=t,cash=id=>t.gear.get(id).bag.cash
 const att=t.side(true).map(p=>p.id),def=t.side(false).map(p=>p.id)
 for(const id of [...att,...def])assert.equal(cash(id),pay.start)
 // Three rounds run out: the attackers lose each, with 150 more per loss before it.
 let lost=pay.start
 for(let round=1;round<=3;round++){
   t.live()
   if(round===1){
     // An elimination pays the one who made it.
     t.match.hit(t.get(att[1]),500,t.get(def[0]))
     assert.equal(cash(def[0]),pay.start+pay.kill)
   }
   while(P.phase!=='over')t.step()
   lost+=pay.loss+pay.streak*(round-1)
   assert.equal(cash(att[0]),lost,'round '+round)
   assert.equal(cash(def[1]),pay.start+pay.win*round)
   // The one who fell is paid as well.
   assert.equal(cash(att[1]),lost)
   if(round<3)t.next()
 }
 assert.equal(pay.loss+pay.streak*pay.most,950)
 // Half time: everybody starts again with the same sum.
 t.next()
 assert.equal(P.round,4)
 for(const id of [...att,...def])assert.equal(cash(id),pay.start)
 // A bot is paid for an elimination too.
 const b=table(9,5),by=b.side(false)[0],before=by.cash
 b.live();b.match.hit(b.side(true)[0],500,by)
 assert.equal(by.cash,before+pay.kill)
})
test('survivors keep weapons and gear into the next round, and the fallen restart with pistol and knife',()=>{
 const t=table(9,5,10),{P}=t
 const [alive,dead]=t.side(false).map(p=>p.id),rival=t.side(true)[0]
 for(const id of [alive,dead]){
   const s=t.gear.get(id)
   assert.equal(s.buy('smg',{}),1);assert.equal(s.buy('plate',{}),1)
   for(let i=0;i<200;i++)s.tick()
   s.action('plate')
   assert.equal(s.armor,50)
 }
 t.live()
 t.match.hit(t.get(alive),30,rival);t.gear.get(alive).hp=t.get(alive).hp
 t.match.hit(t.get(dead),500,rival);t.gear.get(dead).eliminated=true
 t.musters.length=0
 while(P.phase!=='over')t.step()
 t.next()
 assert.equal(P.round,2);assert.equal(t.musters.length,10)
 const kept=t.gear.get(alive),lost=t.gear.get(dead)
 assert.deepEqual([kept.held(),kept.armor,kept.hp,kept.eliminated],['smg',50,100,false])
 assert.deepEqual([lost.held(),lost.g0,lost.g1,lost.armor,lost.hp,lost.eliminated,lost.mag],['pistol',0,0,0,100,false,guns.pistol.mag])
 assert.equal(lost.bag.ammo,guns.pistol.mag*3);assert.equal(lost.bag.plate,0)
 // Both kept their money, with the round's pay on top.
 for(const s of [kept,lost])assert.equal(s.bag.cash,pay.start-goods.smg[2]-goods.plate[2]+pay.win)
 assert.deepEqual(t.musters.find(m=>m.id===alive).fresh,false);assert.deepEqual(t.musters.find(m=>m.id===dead).fresh,true)
 // The fallen can buy again at once.
 assert.equal(lost.buy('smg',{}),1);assert.equal(lost.held(),'smg')
 // Everybody stands at their end again, alive.
 for(const p of t.state.players){assert.equal(p.hp,100);assert.ok(flat(p,P.spawns[p.team===P.attackers?0:1])<rules.spawn)}
 assert.equal(t.state.alive,10);assert.equal(t.state.loot.length,0)
})
test('the sides swap roles and ends at half time, and the first to four rounds wins the match',()=>{
 const t=table(9,5,10),{P,state}=t,first=P.attackers,ends=()=>[0,1].map(team=>{const p=state.players.find(q=>q.team===team);return P.spawns.findIndex(s=>flat(p,s)<rules.spawn)})
 const start=ends()
 assert.equal(start[first],0);assert.equal(start[1-first],1)
 const carriers=[]
 for(let round=1;round<=rules.swap;round++){
   assert.equal(P.round,round);assert.equal(P.attackers,first);carriers.push(P.charge.carrier)
   t.live();t.wipe(false);t.step();assert.equal(P.phase,'over')
   // Nobody is hurt between rounds.
   assert.equal(t.match.hit(t.side(true)[0],50,t.side(false)[0]),false)
   t.next()
 }
 // The charge went to a different attacker each round.
 assert.equal(new Set(carriers).size,rules.swap)
 assert.deepEqual(P.score[first],rules.swap);assert.equal(state.winner,null)
 assert.equal(P.round,rules.swap+1);assert.equal(P.attackers,1-first)
 assert.deepEqual(ends(),[start[1],start[0]])
 assert.equal(t.get(P.charge.carrier).team,1-first)
 // The fourth round decides it.
 t.live();t.wipe(true);t.step()
 assert.equal(P.score[first],rules.wins);assert.equal(state.winner,null)
 t.step(rules.pause)
 assert.equal(state.winner,first);assert.deepEqual(state.places,{[first]:1,[1-first]:2})
 const after=digest(state);t.step(50);assert.equal(digest(state),after)
 assert.equal(rules.wins,rules.swap+1)
})
test('a whole match of bots runs to a winner on several districts: plants, defuses, rotations and grenades, and nobody stuck',()=>{
 const ends={},kinds=new Set()
 let plants=0,turned=0,rounds=0,seconds=0,matches=0
 for(const [n,area] of [0,2,5,9,13,17,21,24,26].entries()){
   const t=table(area,40+n),{P,state}=t,name=places[area].name
   let round=0,planted=false,idle=new Map(),started=0
   while(state.winner===null){
     t.step()
     assert.ok(state.t<20*60*25,name+' runs on')
     if(P.round!==round){round=P.round;planted=false;idle=new Map();started=state.t}
     for(const b of state.bombs)if(b.kind)kinds.add(b.kind)
     if(P.phase==='planted'&&!planted){planted=true;plants++}
     if(P.seen>=0&&(P.phase==='live'))turned++
     if(P.phase==='live'||P.phase==='planted'){
       assert.ok(state.t-started<=rules.buy+rules.round+rules.fuse+2,name)
       for(const p of state.players)if(p.hp>0){
         assert.ok(Number.isFinite(p.x+p.y+p.z),p.id)
         // Nobody wanders out of the circle.
         assert.ok(flat(p,state.zone)<state.zone.r+3,name+' '+p.id)
         // An attacker without work to do does not stand about in the open before the plant.
         const was=idle.get(p)
         const posted=flat(p,P.sites[P.want])<14||P.want===0&&flat(p,nodes.O)<12
         if(!was||flat(was,p)>2||p.target||p.use||p.node||P.phase==='planted'||p.team!==P.attackers||posted)idle.set(p,{x:p.x,z:p.z,t:state.t})
         else assert.ok(state.t-was.t<20*30,name+' round '+P.round+' '+p.id+' stands at '+p.x+','+p.z)
       }
     }
     if(P.phase==='over'&&P.clock===rules.pause){rounds++;const k=(P.last.team===P.attackers?'attack ':'defend ')+P.last.how;ends[k]=(ends[k]||0)+1}
   }
   assert.equal(Math.max(...P.score),rules.wins,name)
   assert.equal(state.places[state.winner],1)
   seconds+=state.t/20;matches++
 }
 // Bots plant in most rounds, defuse and detonate, turn to the attacked site and throw smoke and flash.
 assert.ok(plants>rounds/2,plants+' of '+rounds)
 assert.ok(ends['defend defused']>0&&ends['attack detonated']+ends['attack eliminated']>0,JSON.stringify(ends))
 assert.ok((ends['defend time']||0)<rounds/3,JSON.stringify(ends))
 assert.ok(turned>0)
 assert.ok(kinds.has('smoke')&&kinds.has('flash'),[...kinds].join())
 // A match lasts about eight to twelve minutes.
 assert.ok(seconds/matches>6*60&&seconds/matches<13*60,String(seconds/matches))
})
test('matches one after another do not start the same way round or on the same ground',()=>{
 // The page counts its seed up by one for each match.
 const first=[],ground=new Set()
 for(let seed=5000;seed<5040;seed++){
   const t=table(9,seed)
   first.push(t.P.attackers);ground.add(t.P.sites[1].x+','+t.P.sites[1].z)
 }
 const zero=first.filter(n=>n===0).length,changes=first.filter((n,i)=>i&&n!==first[i-1]).length
 assert.ok(zero>=10&&zero<=30,String(zero));assert.ok(changes>=10,String(changes))
 assert.ok(ground.size>=6,String(ground.size))
})
test('the same seed plays the same match, and another seed another',()=>{
 const run=seed=>{const t=table(4,seed);while(t.state.winner===null&&t.state.t<20*60*25)t.step();return digest(t.state)+JSON.stringify(t.P.score)}
 const a=run(77)
 assert.equal(run(77),a)
 assert.notEqual(run(78),a)
})
test('a person who leaves hands their place and their money to a bot that plays on',()=>{
 const t=table(9,5,10),{P,state}=t
 t.live()
 const id=P.charge.carrier,cash=t.gear.get(id).bag.cash
 t.match.release(id);t.step()
 const p=t.get(id)
 assert.ok(p.bot);assert.equal(p.cash,cash);assert.equal(P.charge.carrier,id)
 for(let i=0;i<rules.round&&P.phase==='live';i++)t.step()
 // It took the charge somewhere or the round ended otherwise; either way the match goes on.
 assert.ok(P.phase!=='live'||flat(p,P.spawns[0])>5)
 t.next();assert.equal(state.winner,null)
})
test('a room snapshot carries the sites, the charge, the round and the score, and hides from the defenders what they cannot know',()=>{
 const t=table(9,5,10),{P,state}=t
 t.live();t.step(40)
 const att=t.side(true)[1],def=t.side(false)[0]
 const read=viewer=>{const s=blankState();restore(s,JSON.parse(JSON.stringify(snapshot(state,viewer.id,{},-1))),viewer.id);return s}
 let a=read(att),d=read(def)
 for(const s of [a,d]){
   assert.deepEqual([s.plant.round,s.plant.phase,s.plant.clock,s.plant.score,s.plant.attackers],[1,'live',P.clock,[0,0],P.attackers])
   assert.deepEqual(s.plant.spawns,P.spawns)
   for(const [i,q] of s.plant.sites.entries())assert.ok(flat(q,P.sites[i])<.01&&Math.abs(q.r-P.sites[i].r)<.01)
   // The old fields are where they were.
   assert.equal(s.players.length,10);assert.equal(s.zone.r,rules.radius);assert.equal(s.zone.until,Infinity);assert.equal(s.winner,null)
 }
 // The carrier is marked for their team only.
 assert.equal(a.plant.charge.carrier,P.charge.carrier);assert.ok(flat(a.plant.charge,P.charge)<.01)
 assert.deepEqual(d.plant.charge,{hidden:true,planted:false,site:-1,carrier:null})
 assert.equal(a.plant.want,P.want);assert.equal(d.plant.want,-1)
 // Each side sees what its own team has to spend.
 assert.deepEqual(a.plant.cash.map(n=>n>=0),state.players.map(p=>p.team===att.team))
 assert.equal(a.plant.cash[att.n],pay.start);assert.equal(d.plant.cash[att.n],-1)
 assert.equal(usable(a.plant,a.players.find(p=>p.id===P.charge.carrier)),'')
 // Once it is planted everybody knows where, and who is at it.
 t.plant();t.put(def.id,P.charge,{use:true});t.step(10)
 a=read(att);d=read(def)
 for(const s of [a,d]){
   assert.deepEqual([s.plant.phase,s.plant.charge.planted,s.plant.charge.site,s.plant.by,s.plant.progress],['planted',true,1,def.id,10])
   assert.ok(flat(s.plant.charge,P.charge)<.01)
 }
 assert.equal(usable(d.plant,d.players.find(p=>p.id===def.id)),'defuse')
 t.step(rules.defuse)
 d=read(def)
 assert.deepEqual(d.plant.last,{team:def.team,how:'defused'});assert.equal(d.plant.phase,'over')
 // The wire form survives on its own.
 assert.deepEqual(unwire(JSON.parse(JSON.stringify(wire(state,def)))),d.plant)
 // A battle royale snapshot has none of it.
 const plain=royale({field:t.grid,count:4,seed:3,humans:[{id:'You'}],crates:4})
 assert.equal('plant' in snapshot(plain.state,'You',{},-1),false)
})
test('a command may carry Use held, and nothing beyond it',()=>{
 const c={n:1,a:0,b:0,y:0,f:16}
 assert.ok(valid(c));assert.ok(valid({...c,f:31}));assert.ok(!valid({...c,f:32}))
})
test('a battle royale plays out exactly as it does without the hooks for this mode',async()=>{
 // The same source with every line of the hooks taken out, run side by side.
 const source=readFileSync(new URL('../src/royale.js',import.meta.url),'utf8'),lines=source.split('\n')
 const kept=lines.filter(line=>!/\bsabotage\b/.test(line))
 assert.ok(lines.length-kept.length>=8)
 assert.ok(!/pistol=/.test(kept.join('\n')))
 const plain=kept.join('\n').replace(/from '\.\/([\w-]+\.js)'/g,(_,file)=>"from '"+new URL('../src/'+file,import.meta.url).href+"'")
 assert.ok(!/sabotage\b/.test(plain))
 const file=join(tmpdir(),'brl-royale-plain-'+process.pid+'.mjs')
 writeFileSync(file,plain)
 try{
   const base=await import(pathToFileURL(file).href)
   for(const [area,size,seed,count] of [[0,1,961,20],[9,4,7,20],[14,2,12345,16]]){
     const {level,grid}=land(area),cfg={field:grid,count,size,seed,humans:[],home:true}
     const a=royale({...cfg,doors:shut(level)}),b=base.royale({...cfg,doors:shut(level)})
     assert.equal(digest(a.state),digest(b.state))
     while(a.state.winner===null&&a.state.t<20*420){
       a.step();b.step()
       if(a.state.t%200===0)assert.equal(digest(a.state),digest(b.state),places[area].name+' t '+a.state.t)
     }
     assert.equal(digest(a.state),digest(b.state));assert.equal(a.random(),b.random())
     assert.notEqual(a.state.winner,null,places[area].name)
     assert.equal(a.state.plant,undefined)
   }
   // Starting this mode beside it changes nothing in a battle royale with the same seed.
   const {level,grid}=land(9),cfg={field:grid,count:12,size:1,seed:55,humans:[]}
   const before=royale({...cfg,doors:shut(level)});for(let i=0;i<600;i++)before.step()
   table(9,55).step(600)
   const after=royale({...cfg,doors:shut(level)});for(let i=0;i<600;i++)after.step()
   assert.equal(digest(after.state),digest(before.state))
 }finally{rmSync(file,{force:true})}
})
