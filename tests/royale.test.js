import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {places} from '../src/geo.js'
import {district} from '../src/district.js'
import {prepare,streamer} from '../src/stream.js'
import {ready,simulation} from '../src/physics.js'
import {chain} from '../src/indoors.js'
import {field} from '../src/field.js'
import {royale,rings,strikeZone} from '../src/royale.js'
import {parking} from '../src/parking.js'
import {range} from '../src/range.js'
import {fleet,crewed} from '../src/fleet.js'
import {vehicle,overlaps} from '../src/motor.js'
import {gunfire} from '../src/effects.js'
await ready
const noop=()=>{}
globalThis.document={createElement:canvasStub}
const levels=places.map((_,i)=>district(i))
const grids=levels.map(l=>field(l.site.ground,l.solids,l.site.base))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const run=m=>{while(m.state.winner===null&&m.state.t<20*400)m.step();return m.state}
const garage=(i,seed=1)=>{let s=seed;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);return parking(levels[i].site,grids[i],random,6).map((p,n)=>crewed(['Car','Bike','Truck'][n%3],p.x,p.y,p.z,p.yaw))}
const shut=i=>levels[i].doors.map(d=>({...d,open:false}))

test('every district has one large connected play area with clear routes',()=>{
 for(const [i,g] of grids.entries()){
   assert.ok(g.open.length>10000,places[i].name+' '+g.open.length)
   for(let n=0;n<12;n++){
     const a=g.center(g.open[Math.floor(n*g.open.length/12)]),b=g.center(g.open[Math.floor((11.5-n)*g.open.length/12)])
     const route=g.path(a,b)
     assert.deepEqual(route.at(-1),b)
     let p=a
     for(const q of route){assert.ok(g.direct(p,q),places[i].name);p=q}
   }
 }
})
test('open cells hold a standing player in the real physics world',()=>{
 for(const i of [0,4,10,14]){
   const level=district(i),sim=simulation(level.solids,level.bounds,level),g=grids[i]
   let bad=0
   for(let n=0;n<400;n++){
     const p=g.center(g.open[Math.floor(n*g.open.length/400)])
     if(!sim.free({x:p.x,y:g.ground(p.x,p.z)+1.15,z:p.z}))bad++
   }
   sim.dispose()
   assert.equal(bad,0,places[i].name)
 }
})
test('squads of every size finish in every district, using vehicles and the building',()=>{
 let rode=0,indoors=0
 for(const [i,g] of grids.entries()){
   const size=1+i%4,vehicles=garage(i,i+1),doors=shut(i)
   const m=royale({field:g,skill:i%3,size,seed:i+7,humans:[],vehicles,doors}),{players}=m.state
   while(m.state.winner===null&&m.state.t<20*400){
     m.step()
     for(const p of players)if(p.hp>0){
       if(p.ride){rode++;assert.ok(p.ride.crew.includes(p.id))}
       if(p.node){indoors++;assert.ok(Math.abs(p.x)<7.6&&p.y>-.2&&p.y<7)}
     }
   }
   assert.ok(m.state.t<20*330,places[i].name)
   assert.ok(players.reduce((n,p)=>n+p.kills,0)>=10,places[i].name)
   assert.equal(new Set(players.filter(p=>p.hp>0).map(p=>p.team)).size,1)
   assert.deepEqual(Object.values(m.state.places).sort((a,b)=>a-b),Array.from({length:Math.ceil(20/size)},(_,n)=>n+1))
 }
 assert.ok(rode>2000&&indoors>2000,rode+' '+indoors)
})
test('bot vehicles never drive through walls',()=>{
 for(const i of [0,4,9,17]){
   // Whether any bot takes a vehicle depends on the seed and on small changes
   // to the map, so try up to three seeds until one does.
   let moving=0
   for(let seed=5+i;!moving&&seed<8+i;seed++){
     const vehicles=garage(i,3),m=royale({field:grids[i],seed,humans:[],vehicles,doors:shut(i)})
     while(m.state.winner===null&&m.state.t<20*330){
       m.step()
       if(m.state.t%5===0)for(const v of vehicles)if(v.speed>1){moving++;assert.ok(!levels[i].solids.some(b=>b[4]>1&&Math.max(b[3],b[5])>.6&&overlaps({...v,w:.8,l:1.6},b)),places[i].name)}
     }
   }
   assert.ok(moving>0,places[i].name)
 }
})
test('indoor routes are walkable in the real physics world',()=>{
 const level=district(9),sim=simulation(level.solids,level.bounds,level)
 for(const d of level.doors)d.open=true
 sim.doors();sim.teleport({x:0,y:1,z:7.5})
 for(const goal of ['A3','R3','S']){
   for(const q of [...chain('O',goal)]){
     let n=0
     for(;n<900;n++){
       const p=sim.position(),d=flat(p,q)
       if(d<.12)break
       sim.tick((q.x-p.x)/d*3,(q.z-p.z)/d*3,false)
     }
     assert.ok(n<900,goal+' '+q.id);assert.ok(Math.abs(sim.position().y-.885-q.y)<.35,goal+' '+q.id+' '+sim.position().y)
   }
   sim.teleport({x:0,y:1,z:7.5})
 }
 sim.dispose()
})
test('matches replay exactly from a seed',()=>{
 const play=()=>{const s=run(royale({field:grids[2],seed:33,size:2,humans:[],vehicles:garage(2),doors:shut(2)}));return JSON.stringify([s.t,s.events,s.players.map(p=>[p.x,p.z,p.kills])])}
 assert.equal(play(),play())
})
test('bot squad mates follow a person, never shoot them, and carry on after their elimination',()=>{
 const m=royale({field:grids[5],size:4,seed:12,see:()=>false}),{players}=m.state,g=grids[5]
 // A fixed place in the east of the map, whatever the grid's cell numbering.
 const p=g.center(g.closest(118.5,-55.5));m.sync('You',{...p,y:g.ground(p.x,p.z),air:false})
 assert.equal(players.filter(q=>q.team===0).length,4)
 assert.equal(m.hit(players[1],50,players[0]),false)
 while(m.state.t<20*45)m.step()
 const near=players.filter(q=>q.team===0&&q.bot&&q.hp>0)
 for(const q of near)assert.ok(q.target||flat(q,p)<45,flat(q,p))
 m.down('You')
 if(near.length)assert.equal(m.state.places[0],undefined)
 run(m);assert.ok(m.state.places[0]>=1)
})
test('each ring stays inside the last one and closes completely',()=>{
 const m=royale({field:grids[9],count:2,seed:5,humans:[]}),{zone,players}=m.state
 for(const p of players)Object.assign(p,{air:true,top:1e9,y:1e9})
 let before=null
 while(m.state.t<20*320){
   if(zone.from!==before){before=zone.from;assert.ok(flat(zone.from,zone.to)<=zone.from.r-zone.to.r+.001)}
   m.step()
 }
 assert.equal(zone.r,0);assert.equal(zone.phase,rings.length-1)
})
test('an idle player is shot or caught by the ring and gets a correct place',()=>{
 let hp=100
 const m=royale({field:grids[0],seed:3,see:()=>true,hurt:(p,n)=>hp=Math.max(0,hp-n)})
 const p=grids[0].center(grids[0].open[9000]);m.sync('You',{...p,y:grids[0].ground(p.x,p.z),air:false})
 run(m)
 assert.equal(hp,0);const place=m.state.places[0]
 assert.ok(place>=2&&place<=20);assert.equal(m.state.alive,place-1);assert.equal(m.state.winner,-1)
 const t=m.state.t;m.step();assert.equal(m.state.t,t)
})
test('armor, loot drops, kills and victory are accounted for once',()=>{
 const m=royale({field:grids[1],count:3,seed:8}),{state}=m,[you,a,b]=state.players
 m.sync('You',{x:0,y:0,z:20,air:false})
 assert.equal(m.hit(a,34,you),false,'No damage during the drop')
 for(const p of [a,b])Object.assign(p,p.land,{y:grids[1].ground(p.land.x,p.land.z),air:false})
 a.armor=50;m.hit(a,34,you)
 assert.equal(a.hp,89);assert.equal(a.armor,27)
 const n=state.loot.length
 m.hit(a,999,you);assert.equal(m.hit(a,999,you),false)
 assert.equal(state.loot.length,n+1);assert.equal(state.alive,2);assert.equal(you.kills,1)
 m.hit(b,999,you);assert.equal(state.places[0],1);assert.equal(state.winner,0);assert.equal(you.kills,2)
})
test('shots pick the nearest figure and score the head separately',()=>{
 const near={x:0,y:0,z:10,hp:100},far={x:0,y:0,z:20,hp:100},o={x:0,y:1.15,z:0},d={x:0,y:0,z:1}
 assert.equal(strikeZone([far,near],o,d,100).p,near)
 assert.equal(strikeZone([near],o,d,5),null)
 assert.equal(strikeZone([{...near,air:true}],o,d,100),null)
 assert.equal(strikeZone([near],{...o,y:1.7},d,100).head,true)
})
test('roads provide clear parking for six vehicles in every district',()=>{
 for(const [i,g] of grids.entries()){
   let s=i+1
   const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
   const spots=parking(levels[i].site,g,random,6)
   assert.equal(spots.length,6,places[i].name)
   for(const p of spots)assert.ok(!levels[i].solids.some(b=>overlaps(vehicle('Truck',p.x,p.y,p.z,p.yaw),b)),places[i].name)
 }
})
test('a match swaps in its own loot and vehicles, then restores the district',t=>{
 const level=prepare(district(10),10),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 streamer(level,sim)(sim.position())
 const combat=range(level.scene,sim,true,noop),cars=fleet(level,sim,noop),colliders=sim.counts().colliders
 const home=cars.cars.map(v=>[v.x,v.z])
 combat.engage({cast:()=>null})
 assert.equal(combat.crates.length,0)
 const box=combat.add(0,0,8,{ammo:24});combat.pickup()
 assert.equal(combat.state.bag.ammo,72);assert.ok(!combat.crates.includes(box))
 const spots=parking(level.site,grids[10],Math.random,6)
 cars.scatter(spots);assert.equal(cars.cars.length,6)
 assert.deepEqual(cars.cars.map(v=>[v.x,v.z]),spots.map(v=>[v.x,v.z]))
 // The kinds follow parking order, as on the room server.
 assert.deepEqual(cars.cars.map(v=>v.kind),['Car','Bike','Truck','Pickup','Car','Bike'])
 cars.scatter(null);combat.reset()
 assert.deepEqual(cars.cars.map(v=>[v.x,v.z]),home);assert.equal(combat.crates.length,2)
 cars.scatter(spots);cars.scatter(null)
 assert.equal(sim.counts().colliders,colliders+3,'Spare vehicles are reused')
})
test('gunfire pans with the camera and ignores distant or old shots',()=>{
 const camera=new T.PerspectiveCamera(),q={x:20,z:0,shot:{t:9}}
 assert.ok(gunfire([q],8,camera)[0].pan>.9)
 camera.rotation.y=Math.PI
 assert.ok(gunfire([q],8,camera)[0].pan<-.9)
 assert.equal(gunfire([q],9,camera).length,0)
 assert.equal(gunfire([{...q,x:400}],8,camera).length,0)
 assert.equal(gunfire([{...q,y:220}],8,camera).length,0)
 assert.ok(gunfire([{...q,y:50}],8,camera)[0].level<gunfire([q],8,camera)[0].level)
})

test('human-led squad picks a nearby safe ring entry instead of scattering',()=>{
 const g=field(()=>0,[],100,{half:216,size:3,home:false})
 const m=royale({field:g,size:4,seed:12,see:()=>false,home:false})
 const {zone,players}=m.state
 m.state.t=zone.until-200
 zone.to={x:-60,z:0,r:165}
 const lead={x:127.5,z:1.5,y:0,air:false}
 m.sync('You',lead)
 const mates=players.filter(q=>q.team===0&&q.bot)
 for(const [i,q] of mates.entries())Object.assign(q,{...lead,z:4.5+i*3,route:[],goal:null,next:0,wait:0})
 for(let n=0;n<20;n++)m.step()
 for(const q of mates){
   assert.ok(q.goal)
   assert.ok(flat(q.goal,zone.to)<=zone.to.r-2)
   assert.ok(flat(q.goal,lead)<35,'squad split from its leader')
 }
 assert.deepEqual(mates[0].goal,mates[1].goal)
})
test('a small house is entered on foot through its doorway and not through its walls',()=>{
 const seen=new Set()
 for(const i of (process.env.HOUSES==='all'?places.map((_,n)=>n):[1,3,13])){
   const level=district(i),sim=simulation(level.solids,level.bounds,level),g=field(level.site.ground,level.solids,level.site.base)
   if(process.env.HOUSES!=='all')assert.ok(g.houses.length>0,places[i].name)
   for(const h of g.houses){
     seen.add(h.kind)
     // Every kind records its way in: from level ground outside, over the sill, to the case.
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z),{floor}=h,name=places[i].name+' '+h.kind+' '+JSON.stringify([h.x,h.z])
     assert.equal(side,h.z<0?1:-1,'the doorway faces the middle of the map')
     const walk=(from,stops,steps=600)=>{
       sim.teleport(from)
       for(let n=0;n<40;n++)sim.tick(0,0,false)
       for(const to of stops)for(let n=0;n<steps;n++){
         const p=sim.position(),d=flat(p,to)
         if(d<.25)break
         sim.tick((to.x-p.x)/d*3,(to.z-p.z)/d*3,false)
       }
       return sim.position()
     }
     const start={x:foot.x,z:foot.z+side*.9},out=level.site.ground(start.x,start.z)
     const inside=walk({...start,y:out+1.2},h.way.slice(1))
     assert.ok(flat(inside,h)<.4,name+' door reached '+flat(inside,h).toFixed(2))
     assert.ok(Math.abs(inside.y-.88-h.y)<.15,name+' standing on the floor: '+(inside.y-.88-h.y).toFixed(2))
     // The same way leads out again, down the steps to the ground.
     const back=[...h.way].reverse().slice(1),left=walk(inside,[...back,start])
     assert.ok(flat(left,start)<.4,name+' left by the door '+flat(left,start).toFixed(2))
     assert.ok(Math.abs(left.y-.88-out)<.2,name+' back on the ground: '+(left.y-.88-out).toFixed(2))
     // From behind and from either side, the walls stop the walk outside.
     const far=level.site.ground(floor.x,floor.z-side*(floor.d/2+3.75)),held=walk({x:floor.x,y:far+1.2,z:floor.z-side*(floor.d/2+3.75)},[{x:floor.x,z:floor.z}],400)
     assert.ok(Math.abs(held.z-floor.z)>floor.d/2+.25,name+' the back wall holds: '+Math.abs(held.z-floor.z).toFixed(2))
     for(const s of [-1,1]){
       const x=floor.x+s*(floor.w/2+3.75),z=floor.z-side,stopped=walk({x,y:level.site.ground(x,z)+1.2,z},[{x:floor.x,z}],400)
       assert.ok(Math.abs(stopped.x-floor.x)>floor.w/2+.25,name+' a side wall holds: '+Math.abs(stopped.x-floor.x).toFixed(2))
     }
   }
   sim.dispose?.()
 }
 // The three default districts hold every kind between them.
 assert.deepEqual([...seen].sort(),['cabin','duplex','shop','workshop'])
})
