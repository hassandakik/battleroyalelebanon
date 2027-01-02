// Free for all and Team deathmatch on the real district maps: the clock, the
// points, ties, where and how a player comes back, the cases, the bots, the
// mode's part of a room snapshot, the announcer's lines, and proof that a
// battle royale runs as before beside it.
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
import {royale} from '../src/royale.js'
import {loadout} from '../src/loadout.js'
import {guns,order} from '../src/arsenal.js'
import {snapshot,blankState,restore} from '../src/duty.js'
import {announcements,timedLines,phrase,announcer} from '../src/announcer.js'
import {modes,ids,known,rules,issue,phases,setup,stocks,radius,layout,kit,table,sides,level,choose,faces,wire,unwire,skirmish} from '../src/skirmish.js'
await ready
globalThis.document={createElement:canvasStub}
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const made=new Map()
function land(i){
 if(!made.has(i)){const level=district(i);made.set(i,{level,grid:field(level.site.ground,level.solids,level.site.base)})}
 return made.get(i)
}
const shut=level=>level.doors.map(d=>({...d,open:false}))
// Ten bots, or people who do only what the test tells them, with bots in the other places.
function arena(area,seed,mode='FFA3D',people=0,{minutes=3,teams}={}){
 const {level,grid}=land(area),names=Array.from({length:people},(_,i)=>'P'+(i+1)),gear=new Map(names.map(id=>[id,loadout()])),stood=[]
 const match=royale({field:grid,...setup(),seed,humans:names.map((id,i)=>({id,team:teams?teams[i]:+(i>=5)})),doors:shut(level)})
 const plan=layout(grid,seed)
 const referee=skirmish(match,plan,{field:grid,seed,mode,minutes,muster(p,at){const s=gear.get(p.id);if(s)kit(s);stood.push({id:p.id,at,t:match.state.t})}})
 const P=match.state.bout,get=id=>match.state.players.find(p=>p.id===id)
 const api={match,state:match.state,P,plan,grid,level,gear,stood,get,referee,
   step(n=1){for(let i=0;i<n;i++)match.step()},
   put(id,at,more={}){match.sync(id,{x:at.x,y:at.y??grid.ground(at.x,at.z),z:at.z,speed:0,...more})},
   live(){while(P.phase==='ready')match.step()},
   // `by` eliminates `q` outright.
   out(q,by){return match.hit(q,500,by)},
   end(){while(match.state.winner===null&&match.state.t<20*60*12)match.step()}
 }
 return api
}
const digest=state=>JSON.stringify([state.t,state.winner,state.alive,state.places,state.zone.x,state.zone.r,state.loot.map(c=>[c.id,c.x,c.z,c.stock]),
 state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.hp,p.armor,p.kills,p.gun,p.cash,p.yaw])])

test('the play area is laid out by seed on every district: one circle sized to the players, spawn points apart and cases between them',()=>{
 assert.deepEqual([radius(2),radius(6),radius(10),radius(14),radius(40)],[46,58,74,90,96])
 for(const [i,place] of places.entries()){
   const {grid}=land(i),a=layout(grid,7),{zone}=a
   assert.deepEqual(layout(grid,7),a,place.name)
   assert.equal(zone.r,radius(rules.seats))
   // The whole circle lies on the map.
   assert.ok(Math.hypot(zone.x,zone.z)+zone.r<=grid.half,place.name)
   assert.ok(a.spawns.length>=rules.seats+2,place.name+' spawns '+a.spawns.length)
   for(const [k,s] of a.spawns.entries()){
     assert.ok(grid.walkable(s.x,s.z)&&flat(s,zone)<=zone.r-6,place.name)
     // Every spawn point can be walked to from the middle.
     assert.ok(grid.path(s,zone)?.length||flat(s,zone)<4,place.name+' spawn '+k)
     for(const q of a.spawns.slice(k+1))assert.ok(flat(s,q)>=8,place.name)
   }
   assert.ok(a.pads.length>=4,place.name+' pads '+a.pads.length)
   for(const [k,c] of a.pads.entries()){
     assert.ok(grid.walkable(c.x,c.z)&&flat(c,zone)<=zone.r-6,place.name)
     for(const q of a.pads.slice(k+1))assert.ok(flat(c,q)>=9,place.name)
   }
 }
 // Another evening, another part of the district; more players, more ground.
 const {grid}=land(9),spots=new Set([1,2,3,4,5,6].map(seed=>{const {zone}=layout(grid,seed);return zone.x+','+zone.z}))
 assert.ok(spots.size>=3)
 assert.ok(layout(grid,7,14).zone.r>layout(grid,7,6).zone.r)
 assert.ok(known('FFA3D')&&known('TDM3D')&&!known('Sabotage3D')&&!known(''))
 assert.deepEqual(ids.map(id=>modes[id].team),[false,true])
})
test('a free for all starts on the ground with everyone alone: ten players spread out, the same kit, cases only, no aircraft and no buy station',()=>{
 const t=arena(9,5,'FFA3D',2),{state,P,plan}=t
 assert.equal(state.players.length,10);assert.equal(state.alive,10);assert.equal(state.teams,10)
 assert.equal(new Set(state.players.map(p=>p.team)).size,10)
 assert.equal(state.plane,undefined);assert.deepEqual(state.shops,[]);assert.equal(state.vehicles.length,0)
 assert.deepEqual([P.mode,P.team,P.phase,P.clock,P.length],['FFA3D',false,'ready',rules.ready,3*60*20])
 for(const [i,p] of state.players.entries()){
   assert.ok(p.hp===100&&!p.air&&!p.chute,p.id)
   assert.ok(plan.spawns.some(s=>flat(s,p)<.01),p.id)
   for(const q of state.players.slice(i+1))assert.ok(flat(p,q)>=8,p.id+' '+q.id)
   if(p.bot)assert.deepEqual([p.gun,p.armor,p.frag,p.med],[issue.gun,issue.armor,issue.frag,1])
 }
 // People stand up with the carbine, the pistol and the knife, a plate on, two bandages and a grenade.
 assert.deepEqual(t.stood.map(s=>s.id),['P1','P2'])
 const s=t.gear.get('P1')
 assert.deepEqual([s.hp,s.armor,order[s.g0],s.mag,order[s.sg],s.side,s.slot,s.bag.ammo,s.bag.bandage,s.bag.frag,s.bag.cash],[100,50,'carbine',guns.carbine.mag,'pistol',guns.pistol.mag,0,issue.ammo,2,1,0])
 assert.equal(s.held(),'carbine')
 // What lies on the map is the cases, one on each pad.
 assert.equal(state.loot.length,plan.pads.length)
 for(const [i,c] of state.loot.entries()){assert.ok(flat(c,plan.pads[i])<.01);assert.deepEqual(c.stock,stocks[i%stocks.length]);assert.ok(c.id>=5e5)}
 assert.deepEqual(phases,['ready','live','extra','over'])
})
test('a team deathmatch starts five against five at opposite ends, people on the side they came with and bots filling both',()=>{
 const t=arena(9,5,'TDM3D',3,{teams:[0,0,1]}),{state,P}=t
 assert.equal(state.teams,2);assert.equal(P.team,true)
 assert.deepEqual(['P1','P2','P3'].map(id=>t.get(id).team),[0,0,1])
 for(const team of [0,1])assert.equal(state.players.filter(p=>p.team===team).length,5)
 const mean=team=>{const list=state.players.filter(p=>p.team===team);return {x:list.reduce((n,p)=>n+p.x,0)/5,z:list.reduce((n,p)=>n+p.z,0)/5}}
 assert.ok(flat(mean(0),mean(1))>state.zone.r*.6,'ends '+flat(mean(0),mean(1)))
 // Nobody starts nearer to a rival than to their farthest team mate's end.
 const gap=Math.min(...state.players.filter(p=>p.team===0).flatMap(p=>state.players.filter(q=>q.team===1).map(q=>flat(p,q))))
 assert.ok(gap>=20,'gap '+gap)
 // Six people on one side are too many: five a side at most for the bots, everybody else where they asked.
 const full=arena(9,5,'TDM3D',10)
 for(const team of [0,1])assert.equal(full.state.players.filter(p=>p.team===team).length,5)
})
test('the clock: three seconds in which nobody is hurt, then the chosen length to the tick, and the match ends when it runs out',()=>{
 for(const minutes of rules.minutes){
   const t=arena(4,3,'FFA3D',10,{minutes}),{state,P}=t,[a,b]=state.players
   assert.equal(t.out(b,a),false);assert.equal(b.hp,100)
   t.step(rules.ready-1);assert.equal(P.phase,'ready');assert.equal(t.out(b,a),false)
   t.step();assert.deepEqual([P.phase,P.clock],['live',minutes*60*20])
   assert.equal(t.out(b,a),true);assert.equal(P.points[a.n],1)
   t.step(minutes*60*20-1)
   assert.deepEqual([P.phase,P.clock,state.winner],['live',1,null])
   t.step()
   assert.deepEqual([P.phase,P.clock,state.winner,state.t],['over',0,a.team,rules.ready+minutes*60*20])
   // Nothing counts after the end.
   assert.equal(t.out(b,a),false);t.step(100);assert.equal(P.points[a.n],1);assert.equal(state.t,rules.ready+minutes*60*20)
 }
 assert.ok(rules.minutes.includes(rules.length))
 // The length asked for is the one played, five minutes when nothing is asked.
 const {grid,level}=land(4),match=royale({field:grid,...setup(),seed:3,humans:[],doors:shut(level)})
 skirmish(match,layout(grid,3),{field:grid,seed:3})
 assert.equal(match.state.bout.length,5*60*20);assert.equal(match.state.bout.mode,'FFA3D')
})
test('scoring: a point for each rival eliminated, nothing for assists, and nothing is left where somebody fell',()=>{
 const t=arena(9,5,'TDM3D',10),{state,P}=t,a=t.get('P1'),mate=t.get('P2'),foe=t.get('P6'),other=t.get('P7')
 t.live()
 const cases=state.loot.length
 // A team mate cannot be hurt, so there is no point to lose that way.
 assert.equal(t.out(mate,a),false);assert.equal(mate.hp,100)
 t.match.hit(foe,30,mate);t.out(foe,a)
 assert.deepEqual([P.points[a.n],P.points[mate.n],a.kills,mate.kills,mate.assists,foe.deaths,foe.hp],[1,0,1,0,1,1,0])
 assert.equal(state.loot.length,cases);assert.ok(state.loot.every(c=>c.pad))
 assert.equal(state.winner,null);assert.equal(state.alive,9)
 t.out(a,other);t.out(mate,other)
 assert.deepEqual(sides(P,state.players),{score:[1,2],first:1})
 assert.deepEqual(table(P,state.players).slice(0,2),[other.n,a.n])
 // A free for all has no assists: every point is one's own.
 const f=arena(9,5,'FFA3D',10),x=f.get('P1'),y=f.get('P2'),z=f.get('P3')
 f.live();f.match.hit(z,30,y);f.out(z,x)
 assert.deepEqual([f.P.points[x.n],f.P.points[y.n],y.assists||0],[1,0,0])
 // Nothing is paid and nothing can be bought.
 f.gear.get('P1').bag.cash=900;x.bag=f.gear.get('P1').bag;f.step()
 assert.equal(x.bag.cash,0);assert.deepEqual(f.state.shops,[])
})
test('own goals: a fall to one\'s own grenade or outside the area costs a point, never below zero, unless a rival hit shortly before',()=>{
 const t=arena(9,5,'FFA3D',10),{state,P}=t,a=t.get('P1'),b=t.get('P2'),c=t.get('P3')
 t.live()
 // With nothing to lose, nothing is lost, and royale's count of it is undone.
 t.out(a,a)
 assert.deepEqual([P.points[a.n],a.kills,a.deaths,P.by[a.n]],[0,0,1,-1])
 t.step(rules.wait+rules.guard+1)
 t.out(c,a);t.step(rules.wait+rules.guard+1);t.out(c,a)
 assert.equal(P.points[a.n],2)
 const stamp=P.stamp[a.n]
 t.out(a,a)
 assert.deepEqual([P.points[a.n],a.kills],[1,2]);assert.ok(P.stamp[a.n]>stamp)
 // Outside the area a player is worn down and loses a point.
 t.step(rules.wait+rules.guard+1)
 const away={x:state.zone.x+state.zone.r+12,z:state.zone.z}
 const wear=id=>{const p=t.get(id);for(let i=0;i<20*40&&p.hp>0;i++){t.put(id,away);t.step()}return p}
 wear('P1')
 assert.equal(a.hp,0);assert.equal(P.points[a.n],0);assert.equal(a.kills,2)
 // A rival's hit within ten seconds makes it that rival's point.
 t.step(rules.wait+rules.guard+1)
 t.match.hit(b,20,c);assert.ok(b.hp>0)
 t.put('P2',away);t.step(rules.claim-5);t.out(b,b)
 assert.deepEqual([P.points[c.n],c.kills,P.points[b.n],P.by[b.n]],[1,1,0,c.n])
 // Later than that it is the player's own doing.
 t.step(rules.wait+rules.guard+1)
 t.out(a,b);assert.equal(P.points[b.n],1)
 t.match.hit(b,20,c);t.step(rules.claim+1);t.out(b,b)
 assert.deepEqual([P.points[c.n],P.points[b.n]],[1,0])
})
test('ties: more points, then whoever reached them first, then more damage dealt, then the earlier seat',()=>{
 const players=[0,1,2,3].map(n=>({n,team:n,dealt:0})),P={team:false,points:[2,3,3,2],stamp:[4,9,7,1]}
 assert.deepEqual(table(P,players),[2,1,3,0])
 assert.equal(level(P,players),true)
 P.points=[0,0,0,0];P.stamp=[0,0,0,0];players[2].dealt=40
 assert.deepEqual(table(P,players),[2,0,1,3])
 players[2].dealt=0
 assert.deepEqual(table(P,players),[0,1,2,3])
 P.points=[1,0,0,0];assert.equal(level(P,players),false)
 // Two sides: the side that reached the score first, then the one that dealt more.
 const two=[0,1,2,3].map(n=>({n,team:n&1,dealt:0})),T={team:true,points:[2,1,0,1],stamp:[5,6,0,3]}
 assert.deepEqual(sides(T,two),{score:[2,2],first:0});assert.equal(level(T,two),true)
 T.stamp=[5,8,0,3];assert.equal(sides(T,two).first,0)
 T.stamp=[9,6,0,3];assert.equal(sides(T,two).first,1)
 T.points=[0,0,0,0];T.stamp=[0,0,0,0];two[3].dealt=10;assert.equal(sides(T,two).first,1)
 two[3].dealt=0;assert.equal(sides(T,two).first,0)
})
test('level on points when the clock runs out: extra time until the next point, and the tie rule when nobody scores in it',()=>{
 // Nobody scores at all: extra time runs out and the earliest seat is first.
 let t=arena(4,3,'FFA3D',10),{state,P}=t
 t.step(rules.ready+P.length)
 assert.deepEqual([P.phase,P.clock,state.winner],['extra',rules.extra,null])
 t.step(rules.extra-1);assert.equal(state.winner,null)
 t.step()
 assert.deepEqual([P.phase,state.winner,state.t],['over',state.players[0].team,rules.ready+P.length+rules.extra])
 assert.deepEqual(state.players.map(p=>state.places[p.team]),[1,2,3,4,5,6,7,8,9,10])
 // Two level at the top: the next point ends it at once, whoever scores it.
 t=arena(4,3,'FFA3D',10);({state,P}=t)
 const [a,b,c]=state.players
 t.live();t.out(c,a);t.step(rules.wait+rules.guard+1);t.out(c,b)
 t.step(P.clock);assert.equal(P.phase,'extra')
 t.step(40);t.out(a,c)
 assert.equal(state.winner,null);assert.equal(level(P,state.players),true)
 t.step();t.out(c,b);t.step()
 assert.deepEqual([P.phase,state.winner,P.points[b.n]],['over',b.team,2])
 assert.deepEqual([state.places[b.team],state.places[a.team],state.places[c.team]],[1,2,3])
 // Still level when extra time ends: whoever reached the score first.
 t=arena(4,3,'TDM3D',10);({state,P}=t)
 const one=t.get('P1'),six=t.get('P6')
 t.live();t.out(one,six);t.step(rules.wait+rules.guard+1);t.out(six,one)
 t.step(P.clock);assert.equal(P.phase,'extra');t.step(rules.extra)
 assert.deepEqual([P.phase,state.winner,state.places[1],state.places[0]],['over',1,1,2])
 // A side ahead when the clock runs out wins without extra time.
 t=arena(4,3,'TDM3D',10);({state,P}=t)
 t.live();t.out(t.get('P6'),t.get('P1'));t.step(P.clock)
 assert.deepEqual([P.phase,state.winner,state.places[0],state.places[1]],['over',0,1,2])
})
test('a player comes back four seconds after falling, at a spawn point with the starting kit, and the match never ends on a fall',()=>{
 const t=arena(9,5,'FFA3D',10),{state,P,plan}=t,a=t.get('P1'),b=t.get('P2')
 t.live()
 const s=t.gear.get('P2');s.bag.ammo=3;s.armor=0;s.g0=order.indexOf('lmg');s.mag=1
 const stood=t.stood.length
 t.out(b,a)
 assert.deepEqual([b.hp,state.alive,P.back[b.n],P.by[b.n]],[0,9,state.t+rules.wait,a.n])
 t.step(rules.wait-1);assert.equal(b.hp,0);assert.equal(t.stood.length,stood)
 t.step()
 assert.deepEqual([b.hp,state.alive,P.back[b.n],P.guard[b.n]],[100,10,0,state.t+rules.guard])
 assert.ok(plan.spawns.some(q=>flat(q,b)<.01)&&!b.air)
 assert.deepEqual(t.stood.at(-1).id,'P2')
 assert.deepEqual([s.hp,s.armor,s.held(),s.mag,s.bag.ammo,s.eliminated],[100,50,'carbine',guns.carbine.mag,issue.ammo,false])
 // Everybody but one out at the same moment: still no winner, and all of them come back.
 t.step(rules.guard)
 for(const p of state.players)if(p!==a&&p.hp>0)t.match.hit(p,500,a)
 assert.equal(state.alive,1);assert.equal(state.winner,null)
 t.step(rules.wait)
 assert.equal(state.alive,10);assert.equal(P.points[a.n],10)
 // No two of them on the same point.
 const at=state.players.map(p=>plan.spawns.findIndex(q=>flat(q,p)<.01))
 assert.equal(new Set(at.filter((v,i)=>state.players[i]!==a)).size,9)
})
test('spawn protection: three seconds in which nothing hurts, ended at once by a shot, a throw, a knife stroke or a hit on somebody',()=>{
 const fresh=()=>{
   const t=arena(9,5,'FFA3D',10),a=t.get('P1'),b=t.get('P2'),c=t.get('P3')
   t.live();t.out(b,a);t.step(rules.wait)
   assert.ok(t.P.guard[b.n]>t.state.t)
   return {t,a,b,c}
 }
 // Time alone ends it.
 let {t,a,b,c}=fresh()
 assert.equal(t.match.hit(b,40,a),false);assert.equal(b.hp,100)
 // Grenades and the area spare a protected player too.
 assert.equal(t.match.hit(b,40,b),false);assert.equal(t.match.hit(b,40,null),false)
 t.step(rules.guard-1);assert.equal(t.match.hit(b,40,a),false)
 t.step();assert.equal(t.match.hit(b,40,a),true);assert.equal(b.hp,60)
 // A shot.
 ;({t,a,b,c}=fresh())
 t.match.sync('P2',{shot:{x:0,y:0,z:0,t:t.state.t+1,hit:false}});t.step()
 assert.equal(t.P.guard[b.n],0);assert.equal(t.match.hit(b,40,a),true)
 // A shot from before the fall does not count: it is gone with the fall.
 ;({t,a,b,c}=fresh());assert.equal(b.shot,null)
 // What the offline game reports when its player fires.
 t.referee.fired(b);assert.equal(t.match.hit(b,40,a),true)
 // A throw.
 ;({t,a,b,c}=fresh())
 t.match.toss(b,{x:b.x,y:b.y+1.5,z:b.z},{x:0,y:.5,z:1});assert.equal(t.P.guard[b.n],0)
 // A knife stroke.
 ;({t,a,b,c}=fresh())
 t.match.slash(b,{x:0,y:0,z:1});assert.equal(t.P.guard[b.n],0)
 // Hurting somebody.
 ;({t,a,b,c}=fresh())
 assert.equal(t.match.hit(c,10,b),true);assert.equal(t.P.guard[b.n],0);assert.equal(t.match.hit(b,40,a),true)
 // The start of the match gives none: the three seconds before the clock are for that.
 const start=arena(9,5,'FFA3D',10);start.live()
 assert.ok(start.P.guard.every(v=>!v))
})
test('where a player comes back: out of every rival\'s sight and away from them where there is such a point',()=>{
 const spawns=[{x:0,z:0},{x:50,z:0},{x:100,z:0},{x:150,z:0}]
 const me={n:0,team:0,hp:0,x:0,z:0},foe={n:1,team:1,hp:100,x:-14,z:0},far={n:2,team:2,hp:100,x:164,z:0}
 const blind=()=>false,all=()=>true,seen=only=>s=>only.includes(spawns.indexOf(s))
 // Nobody sees anything: one of the points far enough from every rival, by lot.
 assert.equal(choose(spawns,me,[me,foe,far],{sight:blind,random:()=>.99}),1)
 assert.equal(choose(spawns,me,[me,foe,far],{sight:blind,random:()=>0}),2)
 // A point in a rival's sight is passed over for a hidden one, even one with a rival nearer.
 const row=[{x:0,z:0},{x:30,z:0},{x:60,z:0}]
 assert.equal(choose(row,me,[me,foe],{sight:s=>row.indexOf(s)>0}),0)
 assert.equal(choose(spawns,me,[me,foe,far],{sight:seen([0,1,2])}),3)
 // Of hidden points that all have somebody near, the farthest from any rival.
 const near=[{x:0,z:0},{x:20,z:0},{x:12,z:0}]
 assert.equal(choose(near,me,[me,{...foe,x:-4}],{sight:blind}),1)
 // A hidden point with a rival right beside it is no better than one in sight: the farthest of them.
 assert.equal(choose(spawns,me,[me,{...foe,x:-5},{...far,x:155}],{sight:seen([1,2])}),2)
 // Every point is seen: the farthest from any rival.
 assert.equal(choose(spawns,me,[me,foe,far],{sight:all}),2)
 assert.equal(choose(spawns,me,[me,foe],{sight:all}),3)
 // Sight beyond the viewing distance does not count.
 assert.equal(choose([{x:0,z:0},{x:rules.view+30,z:0}],me,[me,{...foe,x:-20}],{sight:all}),1)
 // The fallen see nothing.
 assert.equal(choose(spawns,me,[me,{...foe,hp:0},{...far,hp:0}],{sight:all,random:()=>.99}),0)
 // A point somebody stands on, or one just used, comes last.
 assert.equal(choose(spawns,me,[me,foe,far,{n:3,team:3,hp:100,x:51,z:0}],{sight:blind,random:()=>.99}),2)
 assert.equal(choose(spawns.slice(0,3),me,[me,foe,far],{sight:blind,t:100,used:[0,90,10]}),2)
 assert.equal(choose(spawns.slice(0,3),me,[me,foe,far],{sight:blind,t:100,used:[0,90,99]}),0)
 assert.equal(choose(spawns.slice(0,2),me,[me,foe,far],{sight:blind,t:100,used:[99,99]})>=0,true)
 // A team comes back beside its own: the safe point nearest a team mate.
 const mate={n:4,team:0,hp:100,x:140,z:30}
 assert.equal(choose(spawns,me,[me,foe,mate,{...far,x:300}],{sight:blind,team:true}),3)
 assert.equal(choose(spawns,me,[me,foe,{...mate,x:60,z:5},{...far,x:300}],{sight:blind,team:true}),1)
 // Team mates do not count as rivals, whoever sees what.
 assert.equal(choose(spawns,me,[me,mate],{sight:all,team:true}),3)
 // Seeing is facing: a rival looks along +z at yaw 0, and 80 degrees to either side of it.
 const q={x:0,z:0,yaw:0}
 assert.ok(faces(q,{x:0,z:30})&&faces(q,{x:25,z:10})&&faces(q,{x:-25,z:10}))
 assert.ok(!faces(q,{x:0,z:-30})&&!faces(q,{x:30,z:-10})&&!faces(q,{x:-30,z:-10}))
 assert.ok(faces({...q,yaw:Math.PI/2},{x:30,z:0})&&!faces({...q,yaw:Math.PI/2},{x:-30,z:0}))
 // Standing on the point is seeing it.
 assert.ok(faces(q,{x:0,z:-.5}))
})
test('in whole matches players come back out of sight of every rival wherever the ground offers such a point',()=>{
 let total=0,seen=0,missed=0,close=0
 for(const [area,mode] of [[0,'FFA3D'],[9,'FFA3D'],[14,'TDM3D'],[22,'TDM3D'],[17,'TDM3D']]){
   const t=arena(area,30+area,mode),{state,P,grid,plan}=t,was=state.players.map(()=>true)
   const eye=p=>({x:p.x,y:(p.y??grid.ground(p.x,p.z))+1.5,z:p.z})
   while(state.winner===null){
     t.step()
     for(const p of state.players){
       const up=p.hp>0
       if(up&&!was[p.n]){
         total++
         const rivals=state.players.filter(q=>q!==p&&q.hp>0&&q.team!==p.team)
         const sees=s=>rivals.some(q=>flat(s,q)<=rules.view&&faces(q,s)&&grid.sight(eye(s),eye(q),state.doors))
         const inSight=sees(p)
         if(inSight)seen++
         // In sight although another point was hidden, clear of rivals and free.
         if(inSight&&plan.spawns.some(s=>!sees(s)&&rivals.every(q=>flat(s,q)>=rules.near)&&state.players.every(q=>q.hp<=0||flat(s,q)>=rules.clear)))missed++
         if(rivals.some(q=>flat(p,q)<rules.near))close++
         assert.ok(P.guard[p.n]>state.t,'protected')
       }
       was[p.n]=up
     }
   }
 }
 assert.ok(total>=80,'respawns '+total)
 assert.ok(seen<=total*.1,'in sight '+seen+' of '+total)
 // A point that was used a moment ago is left alone, which is the only reason to pass a hidden one over.
 assert.ok(missed<=total*.04,'missed '+missed+' of '+total)
 assert.ok(close<=total*.04,'beside a rival '+close+' of '+total)
})
test('cases hold what they are stocked with, give it to whoever takes it, and are stocked again twenty seconds later',()=>{
 const t=arena(9,5,'FFA3D',10),{state,plan}=t
 t.live()
 const first=state.loot[0],id=first.id,version=state.lootVersion
 assert.deepEqual(first.stock,stocks[0])
 // Somebody takes the weapon and leaves the rounds.
 delete first.stock.assault
 t.step();assert.equal(t.referee.pads[0].full,false)
 t.step(rules.cases-2);assert.equal(state.loot.find(c=>c.pad===1).id,id)
 t.step(2)
 const again=state.loot.find(c=>c.pad===1)
 assert.notEqual(again.id,id);assert.deepEqual(again.stock,stocks[0]);assert.ok(flat(again,plan.pads[0])<.01)
 assert.equal(state.loot.filter(c=>c.pad===1).length,1);assert.ok(state.lootVersion>version)
 // An emptied case that was cleared away comes back too.
 state.loot.splice(state.loot.indexOf(state.loot.find(c=>c.pad===2)),1)
 t.step(rules.cases+1)
 assert.deepEqual(state.loot.find(c=>c.pad===2).stock,stocks[1]);assert.equal(state.loot.length,plan.pads.length)
 // The stock list is left as it was.
 assert.deepEqual(stocks[0],{assault:1,ammo:48})
 for(const s of stocks)for(const k of Object.keys(s))assert.ok(k in loadout().bag||guns[k],k)
})
test('bots play whole matches to the end on several districts in both modes: they fight, come back, take from the cases and stay in the area',()=>{
 let taken=0
 for(const [area,mode,minutes] of [[0,'FFA3D',3],[9,'FFA3D',5],[14,'TDM3D',3],[22,'TDM3D',3],[5,'FFA3D',3],[17,'TDM3D',5]]){
   const t=arena(area,40+area,mode,0,{minutes}),{state,P}=t,name=places[area].name+' '+mode
   const start=state.players.map(p=>({x:p.x,z:p.z})),moved=state.players.map(()=>0),armed=new Set()
   let outside=0,back=0,most=0
   const was=state.players.map(()=>true),full=t.referee.pads.map(()=>true)
   while(state.winner===null&&state.t<20*60*10){
     t.step()
     for(const p of state.players){
       if(p.hp>0&&!was[p.n])back++
       was[p.n]=p.hp>0
       if(p.hp>0){moved[p.n]=Math.max(moved[p.n],flat(p,start[p.n]));if(flat(p,state.zone)>state.zone.r)outside++;armed.add(p.gun)}
     }
     for(const [i,c] of t.referee.pads.entries()){if(full[i]&&!c.full)taken++;full[i]=c.full}
     most=Math.max(most,10-state.alive)
     assert.ok(state.alive>=1&&state.alive<=10)
   }
   // It ended on the clock: at the last tick, or in extra time on the next point.
   const regular=rules.ready+minutes*60*20
   assert.notEqual(state.winner,null,name)
   assert.ok(state.t===regular||state.t>regular&&state.t<=regular+rules.extra,name+' t '+state.t)
   assert.equal(P.phase,'over')
   const points=P.points.reduce((a,b)=>a+b,0),kills=state.players.reduce((n,p)=>n+p.kills,0),falls=state.players.reduce((n,p)=>n+(p.deaths||0),0)
   assert.ok(points>=10,name+' points '+points);assert.ok(points<=kills&&kills<=falls,name)
   assert.ok(back>=falls-10&&back>=10,name+' back '+back)
   assert.ok(P.points.filter(n=>n>0).length>=6,name+' scorers '+P.points)
   assert.ok(moved.every(d=>d>12),name+' moved '+moved.map(Math.round))
   assert.ok(outside<state.t*10*.01,name+' outside '+outside)
   assert.ok(armed.size>=3,name+' weapons '+[...armed])
   // The winner is the top of the table, and every place is given once.
   if(P.team){
     const {score,first}=sides(P,state.players)
     assert.equal(state.winner,first);assert.ok(score[first]>=score[1-first])
     assert.deepEqual([state.places[first],state.places[1-first]],[1,2])
   }else{
     const list=table(P,state.players)
     assert.equal(state.winner,state.players[list[0]].team)
     assert.deepEqual(list.map(n=>state.places[state.players[n].team]),[1,2,3,4,5,6,7,8,9,10])
     for(let i=1;i<list.length;i++)assert.ok(P.points[list[i-1]]>=P.points[list[i]])
     assert.ok(P.points[list[0]]>P.points[list[1]]||state.t===regular+rules.extra||P.stamp[list[0]]<P.stamp[list[1]])
   }
 }
 assert.ok(taken>=18,'cases taken from '+taken)
})
test('the same seed plays the same match, another seed another, and matches one after another use other ground',()=>{
 const run=(seed,mode)=>{const t=arena(4,seed,mode);t.end();return digest(t.state)+JSON.stringify([t.P.points,t.P.stamp])}
 const a=run(77,'FFA3D')
 assert.equal(run(77,'FFA3D'),a);assert.notEqual(run(78,'FFA3D'),a);assert.notEqual(run(77,'TDM3D'),a)
 const {grid}=land(4)
 assert.notDeepEqual(layout(grid,77).spawns,layout(grid,78).spawns)
})
test('a person who leaves hands their place and their points to a bot that plays on, also while waiting to come back',()=>{
 const t=arena(9,5,'FFA3D',3),{state,P}=t,a=t.get('P1'),b=t.get('P2')
 t.live();t.out(b,a);t.step(rules.wait+rules.guard+1);t.out(b,a)
 assert.equal(P.points[a.n],2)
 // P1 leaves standing, P2 while out.
 t.match.release('P1');t.match.release('P2')
 assert.ok(a.bot&&b.bot&&b.hp===0)
 t.step(rules.wait)
 assert.equal(b.hp,100);assert.deepEqual([b.gun,b.armor],[issue.gun,issue.armor])
 const at={x:a.x,z:a.z},bt={x:b.x,z:b.z}
 t.step(20*25)
 assert.ok(flat(a,at)>3||a.deaths,'the bot in P1\'s place moves');assert.ok(flat(b,bt)>3||b.deaths>2,'the bot in P2\'s place moves')
 assert.ok(P.points[a.n]>=1)
 t.end();assert.notEqual(state.winner,null)
 assert.equal(state.places[a.team]>=1,true)
})
test('a late arrival takes a bot\'s place with its points and stands up protected at a spawn point; a returning player gets their own place back',()=>{
 const t=arena(9,5,'TDM3D',3,{teams:[0,0,1]}),{state,P,plan}=t
 t.live();t.step(20*20)
 // The side with fewer people, and there the bot with the fewest points.
 const seat=t.referee.seat('Late')
 assert.ok(seat.bot&&seat.team===1)
 const fewest=Math.min(...state.players.filter(p=>p.bot&&p.team===1).map(p=>P.points[p.n]))
 assert.equal(P.points[seat.n],fewest)
 const n=seat.n,points=P.points[n],gear=loadout();t.gear.set('Late',gear)
 assert.equal(t.referee.admit(seat,'Late'),true)
 const late=t.get('Late')
 assert.equal(late,seat);assert.deepEqual([late.n,late.bot,late.team,late.hp,P.points[n]],[n,false,1,100,points])
 assert.ok(plan.spawns.some(q=>flat(q,late)<.01));assert.ok(P.guard[n]>state.t)
 assert.deepEqual(t.stood.at(-1).id,'Late');assert.equal(gear.held(),'carbine')
 assert.equal(state.players.length,10);assert.equal(state.alive,state.players.filter(p=>p.hp>0).length)
 // Sides are level on people now: the next one goes where fewer people are again.
 assert.equal(t.referee.seat('Next').team,0)
 // Somebody who left finds their own place, whatever the sides look like.
 t.match.release('P3');t.step(5)
 assert.equal(t.referee.seat('P3'),t.get('P3'))
 assert.equal(t.referee.admit(t.get('P3'),'P3'),true);assert.equal(t.get('P3').bot,false)
 // A person cannot be replaced, and nobody is seated after the end.
 assert.equal(t.referee.admit(late,'Other'),false)
 t.step(20*5);assert.equal(late.bot,false)
 t.end()
 assert.equal(t.referee.admit(t.referee.seat('Over'),'Over'),false)
 // With people in every place there is none to give.
 const full=arena(9,5,'FFA3D',10);full.live()
 assert.equal(full.referee.seat('Late'),null);assert.equal(full.referee.admit(null,'Late'),false)
 // A free for all gives the bot with the fewest points.
 const f=arena(9,5,'FFA3D',1);f.live();f.step(20*60)
 const low=f.referee.seat('Late')
 assert.equal(f.P.points[low.n],Math.min(...f.state.players.filter(p=>p.bot).map(p=>f.P.points[p.n])))
})
test('a room snapshot carries the clock, the points, who waits and who is protected, and a battle royale snapshot has none of it',()=>{
 const t=arena(9,5,'FFA3D',10),{state,P}=t,a=t.get('P1'),b=t.get('P2'),c=t.get('P3')
 t.live();t.out(b,a);t.step(rules.wait);t.out(c,b);t.step(30)
 const read=viewer=>{const s=blankState();restore(s,JSON.parse(JSON.stringify(snapshot(state,viewer.id,{},-1))),viewer.id);return s}
 for(const viewer of [a,b,c]){
   const s=read(viewer),B=s.bout
   assert.deepEqual([B.mode,B.team,B.phase,B.clock,B.length],['FFA3D',false,'live',P.clock,P.length])
   assert.deepEqual(B.points,P.points);assert.deepEqual(B.stamp,P.stamp)
   // Ticks are sent as time left and read back against the snapshot's own clock.
   assert.deepEqual(B.back,P.back);assert.deepEqual(B.guard,P.guard.map(v=>v>state.t?v:0))
   assert.equal(B.watch,P.by[viewer.n])
   // The table reads the same from the snapshot.
   assert.deepEqual(table(B,s.players).map(n=>B.points[n]),table(P,state.players).map(n=>P.points[n]))
   // The old fields are where they were.
   assert.equal(s.players.length,10);assert.equal(s.zone.r,state.zone.r);assert.equal(s.zone.until,Infinity);assert.equal(s.winner,null)
   assert.equal(s.loot.length,state.loot.length)
 }
 assert.ok(P.back[c.n]>state.t&&P.guard[b.n]===0)
 assert.deepEqual(unwire(JSON.parse(JSON.stringify(wire(state,c))),state.t),read(c).bout)
 assert.equal(read(c).bout.watch,b.n);assert.equal(read(a).bout.watch,-1)
 // The end of the match and each one's own place.
 t.end()
 const s=read(b)
 assert.deepEqual([s.bout.phase,s.winner,s.places[b.team]],['over',state.winner,state.places[b.team]])
 // A battle royale snapshot has none of it, and neither has a Sabotage 3D one.
 const plain=royale({field:t.grid,count:4,seed:3,humans:[{id:'You'}],crates:4})
 assert.equal('bout' in snapshot(plain.state,'You',{},-1),false)
 assert.equal(read(a).plant,undefined)
})
test('the announcer calls the start, the last minute, extra time and the end in English and Arabic',()=>{
 // The battle royale lines are the ones they were.
 assert.deepEqual(Object.keys(announcements),['start','ring','drop','mateDown','few','victory','out'])
 assert.deepEqual(Object.keys(timedLines),['solo','teams','minute','level','top','ours','theirs','beaten'])
 for(const [key,line] of Object.entries(timedLines)){
   assert.match(line.en,/^[A-Z{][ -~]+[.!]$/,key);assert.match(line.ar,/^[\u0600-\u06FF0-9 {}n،!.]+$/,key)
   for(const lang of ['en','ar'])assert.ok(phrase(key,lang,'Ghassan').length<=36,key+' '+lang+' '+phrase(key,lang,'Ghassan').length)
   assert.equal(line.en.includes('{n}'),line.ar.includes('{n}'),key)
 }
 assert.equal(phrase('beaten','en','Rana'),'Time! Rana takes the match.');assert.ok(phrase('beaten','ar','Rana').includes('Rana'))
 const heard=(mode,act)=>{
   const t=arena(4,3,mode,10,{minutes:3}),{state,P}=t,voice=announcer(),self=t.get('P1'),calls=[]
   const listen=()=>{const c=voice.watch(state,self);if(c)calls.push([c.key,c.n||'',state.t])}
   listen()
   while(state.winner===null){act?.(t);t.step();listen()}
   listen();listen()
   return calls
 }
 const m=3*60*20,r=rules.ready
 // A free for all that P2 wins on the clock.
 assert.deepEqual(heard('FFA3D',t=>{if(t.state.t===200)t.out(t.get('P3'),t.get('P2'))}),[['solo','',0],['minute','',r+m-1200],['beaten','P2',r+m]])
 assert.deepEqual(heard('FFA3D',t=>{if(t.state.t===200)t.out(t.get('P3'),t.get('P1'))}),[['solo','',0],['minute','',r+m-1200],['top','',r+m]])
 // Teams, level at the end, decided in extra time.
 assert.deepEqual(heard('TDM3D',t=>{if(t.state.t===r+m+40)t.out(t.get('P6'),t.get('P1'))}),[['teams','',0],['minute','',r+m-1200],['level','',r+m],['ours','',r+m+41]])
 assert.deepEqual(heard('TDM3D',t=>{if(t.state.t===200)t.out(t.get('P1'),t.get('P6'))}).at(-1),['theirs','',r+m])
 // Somebody who arrives in the middle of a match is not told it starts.
 const t=arena(4,3,'FFA3D',10);t.live();t.step(400)
 assert.equal(announcer().watch(t.state,t.get('P1')),null)
})
test('a battle royale plays out exactly as it does without the hooks this mode works through, and this mode adds no line to it',async()=>{
 // The mode reaches a district match through govern() alone. The same source
 // with every line of those hooks taken out runs side by side with the real one.
 const source=readFileSync(new URL('../src/royale.js',import.meta.url),'utf8'),lines=source.split('\n')
 // Nothing in royale.js names this mode: there is no line of its own to take out.
 assert.ok(!/skirmish|\bbout\b|FFA3D|TDM3D/i.test(source))
 const kept=lines.filter(line=>!/\bsabotage\b/.test(line))
 assert.ok(lines.length-kept.length>=8)
 assert.ok(!/govern/.test(kept.join('\n')))
 const plain=kept.join('\n').replace(/from '\.\/([\w-]+\.js)'/g,(_,file)=>"from '"+new URL('../src/'+file,import.meta.url).href+"'")
 const file=join(tmpdir(),'brl-royale-plain-skirmish-'+process.pid+'.mjs')
 writeFileSync(file,plain)
 try{
   const base=await import(pathToFileURL(file).href)
   assert.equal(base.royale({field:land(9).grid,count:4,seed:1,humans:[],crates:2}).govern,undefined)
   for(const [area,size,seed,count] of [[3,1,2027,20],[9,4,7,20],[21,2,424242,16]]){
     const {level,grid}=land(area),cfg={field:grid,count,size,seed,humans:[],home:true}
     const a=royale({...cfg,doors:shut(level)}),b=base.royale({...cfg,doors:shut(level)})
     assert.equal(digest(a.state),digest(b.state))
     while(a.state.winner===null&&a.state.t<20*420){
       a.step();b.step()
       if(a.state.t%200===0)assert.equal(digest(a.state),digest(b.state),places[area].name+' t '+a.state.t)
     }
     assert.equal(digest(a.state),digest(b.state));assert.equal(a.random(),b.random())
     assert.notEqual(a.state.winner,null,places[area].name)
     assert.equal(a.state.bout,undefined)
   }
   // Playing this mode beside it changes nothing in a battle royale with the same seed, in either order.
   const {level,grid}=land(9),cfg={field:grid,count:12,size:1,seed:55,humans:[]}
   const before=royale({...cfg,doors:shut(level)});for(let i=0;i<600;i++)before.step()
   arena(9,55,'FFA3D').step(600);arena(9,55,'TDM3D',2).step(600)
   const after=royale({...cfg,doors:shut(level)});for(let i=0;i<600;i++)after.step()
   assert.equal(digest(after.state),digest(before.state))
   // And the stripped one, which cannot hold this mode at all, agrees with both.
   const bare=base.royale({...cfg,doors:shut(level)});for(let i=0;i<600;i++)bare.step()
   assert.equal(digest(bare.state),digest(before.state))
 }finally{rmSync(file,{force:true})}
})
