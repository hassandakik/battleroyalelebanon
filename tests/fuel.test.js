// Fuel: every tank starts part full on its own seeded sequence, burns in the
// shared drive and flight models, stops the engine when it is empty, and is
// filled beside a petrol station. Bots neither burn nor need it.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {crewed} from '../src/fleet.js'
import {types,kinds,drive,fly,spend,vehicle} from '../src/motor.js'
import {fuelling,stations,refuel,atPump,pumpReach,pour,low} from '../src/fuel.js'
import {helipads} from '../src/helipad.js'
import {moorings} from '../src/mooring.js'
import {parking} from '../src/parking.js'
import {approach} from '../src/drill.js'
import {royale} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const sequence=seed=>{let s=seed;return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
const gap=(x,z,{a,b})=>{
 const ux=b.x-a.x,uz=b.z-a.z,n=ux*ux+uz*uz,t=n?Math.max(0,Math.min(1,((x-a.x)*ux+(z-a.z)*uz)/n)):0
 return Math.hypot(x-a.x-ux*t,z-a.z-uz*t)
}
test('every tank starts between 35 and 100 per cent, the same for the same seed',()=>{
 const tanks=seed=>{const list=Array.from({length:64},()=>({}));fuelling(list,seed);return list.map(v=>v.fuel)}
 const seen=new Set()
 for(const seed of [1,2,3,7,961,0x7fffffff]){
   const levels=tanks(seed)
   assert.deepEqual(tanks(seed),levels)
   assert.ok(levels.every(f=>Number.isInteger(f)&&f>=35&&f<=100),String(levels))
   // A spread of levels, not one value.
   assert.ok(Math.max(...levels)-Math.min(...levels)>40)
   for(const f of levels)seen.add(f)
 }
 assert.ok(seen.has(35)||seen.has(36));assert.ok(seen.has(100)||seen.has(99))
 assert.notDeepEqual(tanks(1),tanks(2))
 // A longer fleet only adds tanks; the first ones keep their levels.
 const few=Array.from({length:6},()=>({}));fuelling(few,5)
 assert.deepEqual(few.map(v=>v.fuel),tanks(5).slice(0,6))
 // The room fills every vehicle of a match, whatever its kind.
 for(const [area,seed] of [[9,4],[101,12]]){
   const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count:area>=100?40:20})
   const {vehicles}=game.state
   assert.deepEqual(vehicles.map(v=>v.fuel),tanks(seed).slice(0,vehicles.length))
   assert.ok(vehicles.some(v=>v.fly)&&(area<100||vehicles.some(v=>v.float)))
   game.close()
 }
})
test('petrol stations stand beside a road on open, level ground, apart from each other and clear of vehicles',()=>{
 for(const area of [0,4,9,16,22,101,102,206]){
   const {level,grid}=terrain(area),{site}=level,scale=level.scale||1,roads=site.segments
   for(const seed of [1,2,3,7]){
     const spots=[...parking(site,grid,sequence(seed),level.vehicles||6),...moorings(level,grid,seed)]
     spots.push(...helipads(level,grid,seed,spots))
     const list=stations(level,grid,seed,spots)
     assert.deepEqual(stations(level,grid,seed,spots),list)
     assert.equal(list.length,area>=100?10:3,area+' has '+list.length)
     for(const [i,p] of list.entries()){
       assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<=grid.half-30&&level.inside?.(p.x,p.z)!==false)
       assert.equal(p.y,site.ground(p.x,p.z))
       // Beside a road that takes vehicles: its edge is five metres from the
       // middle of the forecourt, and no road runs through the forecourt.
       const wide=roads.filter(r=>!r.grade&&r.width>=5)
       const beside=wide.some(r=>Math.abs(gap(p.x+site.origin.x,p.z+site.origin.z,r)-r.width/2-5)<.01)
       assert.ok(beside,'beside a road at '+[area,seed,p.x,p.z])
       for(const r of roads)assert.ok(gap(p.x+site.origin.x,p.z+site.origin.z,r)>=r.width/2+4)
       // A vehicle on the near side of that road is within reach of the pumps.
       assert.ok(pumpReach>5+1.5)
       const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
       let bottom=Infinity,top=-Infinity
       for(let u=-3;u<=3;u+=3)for(let w=-6;w<=6;w+=3){
         const x=p.x+c*u+s*w,z=p.z-s*u+c*w,y=site.ground(x,z)
         assert.ok(grid.walkable(x,z),'open ground at '+[area,seed,x,z])
         bottom=Math.min(bottom,y);top=Math.max(top,y)
       }
       assert.ok(top-bottom<=1.1,'level within '+(top-bottom))
       for(const o of spots)assert.ok(flat(p,o)>=16,'clear of vehicles')
       for(const o of list.slice(0,i))assert.ok(flat(p,o)>=40,'apart from each other')
     }
     // On the large maps they spread out, so every part has one within reach.
     const near=list.map((p,i)=>Math.min(...list.filter((o,j)=>j!==i).map(o=>flat(p,o))))
     if(area>=100)assert.ok(near.filter(d=>d>=110*Math.sqrt(scale)-.01).length>=list.length-2,String(near))
   }
   assert.notDeepEqual(stations(level,grid,1),stations(level,grid,2))
   assert.deepEqual(stations(level,grid,1,[],0),[])
 }
})
test('parking, loot, buy stations, bot landings and the first start are the same with and without petrol stations',()=>{
 for(const [area,seed] of [[9,4],[9,12],[22,6],[101,5],[102,8]]){
   const {level,grid}=terrain(area),count=area>=100?40:20,random=sequence(seed)
   const roads=parking(level.site,grid,random,level.vehicles||6),berths=moorings(level,grid,seed),turn=random()*Math.PI*2
   const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count})
   const {vehicles,pumps}=game.state
   // The vehicles stand where they always did, in the same order.
   for(const [i,p] of [...roads,...berths].entries()){
     assert.equal(vehicles[i].kind,p.kind||kinds[i%kinds.length])
     assert.deepEqual([vehicles[i].x,vehicles[i].y,vehicles[i].z,vehicles[i].yaw],[p.x,p.y,p.z,p.yaw])
   }
   // Stations are sited before any vehicle kind added after the helicopters.
   assert.deepEqual(pumps,stations(level,grid,seed,vehicles.filter(v=>v.kind!=='Quad'&&v.kind!=='Plane').map(v=>v.spawn)))
   assert.equal(pumps.length,area>=100?10:3)
   // The match's own sequence ran on undisturbed.
   const start=approach(level,turn),[x,,z]=game.report('P1').me.at
   assert.ok(Math.hypot(x-start.x,z-start.z)<.01)
   const spawn=vehicles.map(v=>({...v.spawn,kind:v.kind}))
   game.close()
   const world=pumps=>royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:2,skill:1,seed,humans:[],doors:[],pumps,
     vehicles:spawn.map(p=>crewed(p.kind,p.x,p.y,p.z,p.yaw))})
   const plain=world(undefined),served=world(pumps)
   assert.deepEqual(plain.state.pumps,[]);assert.equal(served.state.pumps,pumps)
   const picture=m=>JSON.stringify({loot:m.state.loot,shops:m.state.shops,zone:m.state.zone,players:m.state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.land,p.lean,p.gun,p.helmet,p.frag])})
   assert.equal(picture(served),picture(plain))
   const landings=m=>{
     const out=new Map()
     for(let t=0;t<420;t++){
       m.step()
       for(const p of m.state.players)if(!p.air&&!out.has(p.id))out.set(p.id,[p.x,p.y,p.z,m.state.t])
     }
     return [...out]
   }
   const before=landings(plain),after=landings(served)
   assert.equal(before.length,count);assert.deepEqual(after,before)
 }
})
test('bots drive without burning fuel, and a whole match runs the same whatever the tanks hold',()=>{
 // Seeds in which bots take to the road for long enough to tell.
 for(const [area,seed,ticks] of [[101,5,2400],[9,5,1500]]){
   const {level,grid}=terrain(area),count=area>=100?40:20
   const spots=[...parking(level.site,grid,sequence(seed),level.vehicles||6)]
   const world=()=>{
     const vehicles=spots.map((p,i)=>crewed(kinds[i%kinds.length],p.x,p.y,p.z,p.yaw))
     return royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:1,skill:1,seed,humans:[],doors:[],vehicles,pumps:stations(level,grid,seed,spots)})
   }
   const full=world(),dry=world(),start=full.state.vehicles.map(v=>v.fuel)
   assert.ok(start.every(f=>f>=35))
   // One match with every tank empty, and no pump to fill them.
   for(const v of dry.state.vehicles)v.fuel=0
   dry.state.pumps.length=0
   const picture=m=>JSON.stringify([m.state.t,m.state.alive,m.state.winner,m.state.zone,m.state.events,m.state.loot.length,
     m.state.players.map(p=>[p.x,p.y,p.z,p.hp,p.kills,p.gun,!!p.ride]),m.state.vehicles.map(v=>[v.x,v.y,v.z,v.yaw,v.speed,v.hp,v.crew])])
   let driven=0,moved=new Set()
   for(let t=0;t<ticks&&full.state.winner===null;t++){
     full.step();dry.step()
     for(const [i,v] of full.state.vehicles.entries())if(v.crew[0]&&Math.abs(v.speed)>3){driven++;moved.add(i)}
     if(t%100===0)assert.equal(picture(dry),picture(full),'tick '+t)
   }
   assert.equal(picture(dry),picture(full))
   assert.ok(driven>200&&moved.size>=(area>=100?2:1),area+': bots drove for '+driven+' ticks in '+moved.size+' vehicles')
   // Nothing was burnt. A vehicle a bot left beside a pump may have been filled.
   for(const [i,v] of full.state.vehicles.entries())assert.ok(v.fuel>=start[i]&&v.fuel<=100)
   assert.ok(dry.state.vehicles.every(v=>v.fuel===0))
 }
})
test('driving burns fuel with throttle and distance, and an empty tank stops the engine but not the brakes or the steering',()=>{
 const ground=()=>0,free=()=>false
 const car=(kind='Car',fuel=100)=>({...vehicle(kind,0,0,0,0),seat:0,fuel})
 // Standing with the engine idle costs nothing.
 const still=car();for(let i=0;i<600;i++)drive(still,0,0,false,ground,free)
 assert.equal(still.fuel,100)
 // Flat out for a minute: a car uses about a third of its tank.
 const fast=car();for(let i=0;i<3600;i++)drive(fast,1,0,false,ground,free)
 assert.equal(fast.speed,types.Car.top);assert.ok(fast.fuel>62&&fast.fuel<74,'left '+fast.fuel)
 // Half throttle covers the same road on less.
 const easy=car(),hard=car()
 for(let i=0;i<20000&&easy.z>-1500;i++)drive(easy,easy.speed<14?1:0,0,false,ground,free)
 for(let i=0;i<20000&&hard.z>-1500;i++)drive(hard,1,0,false,ground,free)
 assert.ok(easy.z<=-1500&&hard.z<=-1500&&easy.fuel>hard.fuel&&hard.fuel<100)
 // A truck is thirstier than a car and a bike thriftier, over the same time.
 const spent=kind=>{const v=car(kind);for(let i=0;i<1800;i++)drive(v,1,0,false,ground,free);return 100-v.fuel}
 assert.ok(spent('Truck')>spent('Car')&&spent('Car')>spent('Bike')&&spent('Bike')>5)
 // Only the driver burns it: a passenger's seat or an empty vehicle does not.
 const ridden={...car(),seat:1,speed:10};for(let i=0;i<60;i++)drive(ridden,1,0,false,ground,free)
 assert.equal(ridden.fuel,100)
 // The last drop: the engine cuts out and the car rolls to a stop.
 const last=car('Car',.5);let ran=0
 for(;ran<4000&&last.fuel>0;ran++)drive(last,1,0,false,ground,free)
 assert.equal(last.fuel,0);assert.ok(ran>60&&ran<600&&last.speed>5,'ran '+ran+' at '+last.speed)
 const from=last.z,heading=last.yaw,pace=last.speed
 for(let i=0;i<120;i++)drive(last,1,1,false,ground,free)
 assert.ok(last.speed<pace&&last.speed>0&&last.yaw!==heading&&last.z<from,'it still rolls and steers')
 for(let i=0;i<900;i++)drive(last,1,0,false,ground,free)
 assert.equal(last.speed,0)
 const stopped={x:last.x,z:last.z}
 for(let i=0;i<300;i++)drive(last,i<150?1:-1,0,false,ground,free)
 assert.deepEqual([last.x,last.z,last.speed,last.fuel],[stopped.x,stopped.z,0,0])
 // Brakes work without fuel.
 const coasting={...car('Car',0),speed:20};let n=0
 for(;n<600&&coasting.speed;n++)drive(coasting,0,0,true,ground,free)
 assert.ok(n<80,'braked in '+n)
 // Without a gauge, as in free roam, a vehicle never runs dry.
 const roam={...vehicle('Car',0,0,0,0),seat:0}
 for(let i=0;i<3600;i++)drive(roam,1,0,false,ground,free)
 assert.equal(roam.fuel,undefined);assert.equal(roam.speed,types.Car.top)
 const none={...roam};spend(none,1);assert.equal(none.fuel,undefined)
 // A boat burns on the water too.
 const boat={...vehicle('Boat',0,0,0,0),seat:0,fuel:50}
 for(let i=0;i<1800;i++)drive(boat,1,0,false,ground,free)
 assert.ok(boat.fuel<50&&boat.fuel>40)
})
test('a helicopter burns fuel in the air and comes down softly, unharmed, when the tank is empty',()=>{
 const level=()=>0,free=()=>false,v={...vehicle('Helicopter',0,0,0,0),seat:0,fuel:100}
 const run=(hand,n)=>{let hit=0;for(let i=0;i<n;i++)hit+=fly(v,hand,level,free);return hit}
 // Standing on its skids with a pilot aboard costs nothing.
 run({},300);assert.equal(v.fuel,100)
 run({rise:1},300);const climbed=100-v.fuel
 assert.ok(v.aloft&&climbed>.5&&climbed<3,'climbing used '+climbed)
 // A hover costs less than a climb, and a cruise more than a hover.
 let f=v.fuel;run({},600);const hover=f-v.fuel
 f=v.fuel;run({throttle:1},600);const cruise=f-v.fuel
 assert.ok(hover>.3&&hover<climbed*2&&cruise>hover*2,JSON.stringify({climbed,hover,cruise}))
 // Nobody at the controls: nothing is burnt on the way down.
 const adrift={...v,fuel:40};for(let i=0;i<60;i++)fly(adrift,null,level,free)
 assert.equal(adrift.fuel,40)
 // The tank runs dry at height: the controls go dead and it settles like a
 // helicopter nobody flies.
 v.fuel=.05;run({throttle:1,rise:1},120)
 assert.equal(v.fuel,0)
 const pilotless={...v}
 let fastest=0,ticks=0
 for(;ticks<4000&&v.aloft;ticks++){
   const y=v.y
   assert.equal(fly(v,{throttle:1,turn:1,rise:1},level,free),0)
   fly(pilotless,null,level,free)
   fastest=Math.max(fastest,(y-v.y)*60)
 }
 assert.deepEqual([v.x,v.y,v.z,v.yaw,v.speed,v.lift],[pilotless.x,pilotless.y,pilotless.z,pilotless.yaw,pilotless.speed,pilotless.lift])
 assert.ok(fastest<=4.001&&fastest>3,'sank at '+fastest)
 assert.deepEqual([v.y,v.aloft,v.hp,v.speed,v.fuel],[0,false,100,0,0])
 // It cannot take off again until it is filled.
 run({rise:1,throttle:1},300);assert.deepEqual([v.y,v.aloft],[0,false])
 v.fuel=20;run({rise:1},120);assert.ok(v.aloft&&v.y>5)
})
test('a vehicle that stops beside a pump is filled in a few seconds; one that moves, flies or stands elsewhere is not',()=>{
 const pumps=[{x:100,y:2,z:50,yaw:0}]
 const at=(x,z,more={})=>({...vehicle('Car',x,2,z,0),fuel:10,...more})
 const near=at(100+pumpReach-.5,50),far=at(100+pumpReach+.5,50),rolling=at(103,50,{speed:4}),wrecked=at(100,53,{hp:0})
 const hovering={...vehicle('Helicopter',100,2.4,55,0),fuel:10,aloft:true},landed={...vehicle('Helicopter',100,2,45,0),fuel:10}
 const above=at(100,50,{y:9}),roam={...vehicle('Car',101,2,50,0)},list=[near,far,rolling,wrecked,hovering,landed,above,roam]
 assert.ok(atPump(pumps,near)&&!atPump(pumps,far)&&!atPump(pumps,above)&&!atPump([],near)&&!atPump(undefined,near))
 let ticks=0
 for(;ticks<400&&near.fuel<100;ticks++)refuel(list,pumps)
 // From ten per cent to full in six or seven seconds of match time.
 assert.ok(ticks>=20*5&&ticks<=20*8,'took '+ticks+' ticks');assert.equal(near.fuel,100);assert.equal(landed.fuel,100)
 assert.deepEqual([far.fuel,rolling.fuel,wrecked.fuel,hovering.fuel,above.fuel,roam.fuel],[10,10,10,10,10,undefined])
 for(let i=0;i<40;i++)refuel(list,pumps)
 assert.equal(near.fuel,100)
 assert.equal(pour*20*7>=90,true);assert.ok(low>5&&low<35)
 // The match pours once a tick, for bots' vehicles and people's alike.
 const {grid}=terrain(9),spot=grid.center(grid.open[0]),pump={x:spot.x,y:grid.ground(spot.x,spot.z),z:spot.z,yaw:0}
 const parked=crewed('Car',pump.x+3,pump.y,pump.z,0),away=crewed('Pickup',pump.x+60,pump.y,pump.z,0)
 const match=royale({field:grid,count:4,crates:10,seed:3,humans:[],doors:[],vehicles:[parked,away],pumps:[pump]})
 const start=[parked.fuel,away.fuel]
 assert.ok(start[0]<100,'seed 3 starts its first tank at '+start[0])
 for(let i=0;i<20;i++)match.step()
 assert.ok(Math.abs(parked.fuel-Math.min(100,start[0]+20*pour))<1e-9);assert.equal(away.fuel,start[1])
})
test('fuel and petrol stations cross the wire, and rows from before them stay readable',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:12,count:40})
 try{
   const {vehicles,pumps}=game.state
   vehicles[0].fuel=41.2;vehicles[1].fuel=0;vehicles[2].fuel=.004;vehicles[3].fuel=100
   const first=JSON.parse(JSON.stringify(game.report('P1'))),state=blankState()
   // Each row ends with its mark and its level: 0 road, 1 boat, 2 helicopter.
   for(const [i,row] of first.vehicles.entries()){
     assert.equal(row.length,vehicles[i].body?10:9)
     assert.equal(row[7],vehicles[i].float?1:vehicles[i].wing?4:vehicles[i].fly?2:vehicles[i].kind==='Quad'?3:0)
     assert.ok(Number.isInteger(row[8])&&row[8]===Math.ceil(vehicles[i].fuel))
   }
   // Whole per cent, and only an empty tank reads empty.
   assert.deepEqual(first.vehicles.slice(0,4).map(r=>r[8]),[42,0,1,100])
   restore(state,first,'P1')
   assert.deepEqual(state.vehicles.map(v=>v.fuel),vehicles.map(v=>Math.ceil(v.fuel)))
   assert.deepEqual(state.vehicles.map(v=>v.kind),vehicles.map(v=>v.float?'Boat':v.wing?'Plane':v.fly?'Helicopter':v.kind==='Quad'?'Quad':undefined))
   // Stations travel once, with the loot list, to the centimetre.
   assert.equal(first.pumps.length,10);assert.equal(state.pumps.length,10)
   for(const [i,p] of pumps.entries()){
     const q=state.pumps[i]
     assert.ok(Math.abs(p.x-q.x)<=.005&&Math.abs(p.y-q.y)<=.005&&Math.abs(p.z-q.z)<=.005&&Math.abs(p.yaw-q.yaw)<=.0005)
   }
   const again=JSON.parse(JSON.stringify(game.report('P1',first.lootVersion)))
   assert.equal(again.pumps,undefined);assert.equal(again.shops,undefined);assert.equal(again.loot,undefined)
   restore(state,again,'P1')
   assert.equal(state.pumps.length,10)
   // A snapshot from a room that knows no fuel: shorter rows, no stations.
   const old={...first,vehicles:first.vehicles.map(r=>r[7]?r.slice(0,8):r.slice(0,7)),pumps:undefined},past=blankState()
   restore(past,JSON.parse(JSON.stringify(old)),'P1')
   assert.deepEqual(past.pumps,[])
   for(const [i,v] of past.vehicles.entries()){
     assert.equal('fuel' in v,false)
     assert.equal(v.kind,state.vehicles[i].kind);assert.deepEqual([v.x,v.y,v.z,v.yaw,v.hp,v.crew],[state.vehicles[i].x,state.vehicles[i].y,state.vehicles[i].z,state.vehicles[i].yaw,state.vehicles[i].hp,state.vehicles[i].crew])
   }
   // A state without gauges writes the rows it always wrote.
   const bare={...game.state,vehicles:vehicles.map(v=>{const c={...v};delete c.fuel;return c}),pumps:[]}
   const plain=snapshot(bare,'P1',game.people.get('P1').report())
   // (A car in another body keeps its place for the level empty, to name the body after it.)
   assert.deepEqual(plain.vehicles.map(r=>r.length),vehicles.map(v=>v.body?10:v.float||v.fly||v.kind==='Quad'?8:7));assert.equal('pumps' in plain,false)
   assert.ok(plain.vehicles.every((r,i)=>!vehicles[i].body||r[8]===null&&r[9]===vehicles[i].body))
 }finally{game.close()}
})
