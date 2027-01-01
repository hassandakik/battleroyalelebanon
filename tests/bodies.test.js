// Car bodies: a parked Car may be the saloon, a hatchback, a sport utility or
// a van. A scramble of the match seed and the spot's place in the parking
// order picks one, so parking and everything after it stay where they were. All four drive alike and seat
// four; the two tall ones have a taller box, built from the same number on
// both sides.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {crewed} from '../src/fleet.js'
import {types,kinds,bodies,label,drive,vehicle} from '../src/motor.js'
import {lineup,coachwork} from '../src/lineup.js'
import {parking} from '../src/parking.js'
import {royale} from '../src/royale.js'
import {walk} from '../src/drill.js'
import {snapshot,blankState,restore} from '../src/duty.js'
const sequence=seed=>{let s=seed;return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
test('the match seed gives each parked car a body and leaves every parking spot and every sequence where it was',()=>{
 const seen=[0,0,0,0]
 for(const area of [0,9,22,101,206]){
   const {level,grid}=terrain(area)
   for(const seed of [1,2,3,7,12]){
     const bare=parking(level.site,grid,sequence(seed),level.vehicles||6),random=sequence(seed)
     const dressed=coachwork(parking(level.site,grid,random,level.vehicles||6),seed)
     // The match's own sequence is exactly as far on as it was.
     const after=sequence(seed);parking(level.site,grid,after,level.vehicles||6)
     assert.equal(random(),after())
     assert.deepEqual(dressed.map(({body,...p})=>p),bare)
     assert.deepEqual(coachwork(bare.map(p=>({...p})),seed),dressed)
     for(const [i,p] of dressed.entries()){
       if(kinds[i%kinds.length]==='Car')seen[p.body||0]++
       else assert.equal(p.body,undefined,'only cars change body')
       assert.ok(p.body===undefined||p.body>=1&&p.body<=3)
     }
     // The shared line-up starts with exactly these.
     assert.deepEqual(lineup(level,grid,seed,sequence(seed)).spots.slice(0,dressed.length),dressed)
   }
   assert.notDeepEqual(coachwork(Array.from({length:40},()=>({})),1),coachwork(Array.from({length:40},()=>({})),2))
 }
 // Every body turns up, and none crowds out the others.
 const all=seen.reduce((a,b)=>a+b)
 for(const n of seen)assert.ok(n>all*.12&&n<all*.4,JSON.stringify(seen))
})
test('parking, boats, helicopters, stations, quads, tanks, loot and bot landings are the same with and without car bodies',()=>{
 for(const [area,seed] of [[9,4],[22,6],[101,5],[102,8]]){
   const {level,grid}=terrain(area),count=area>=100?40:20,{spots,pumps}=lineup(level,grid,seed,sequence(seed))
   assert.ok(spots.some(p=>p.body))
   const world=plain=>royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:2,skill:1,seed,humans:[],doors:[],pumps,
     vehicles:spots.map((p,i)=>crewed(p.kind||kinds[i%kinds.length],p.x,p.y,p.z,p.yaw,plain?0:p.body))})
   const plain=world(true),dressed=world(false)
   assert.ok(dressed.state.vehicles.some(v=>v.body)&&plain.state.vehicles.every(v=>!v.body))
   const picture=m=>JSON.stringify({loot:m.state.loot,shops:m.state.shops,pumps:m.state.pumps,zone:m.state.zone,
     vehicles:m.state.vehicles.map(v=>[v.kind,v.x,v.y,v.z,v.yaw,v.fuel,v.w,v.l,v.seats]),players:m.state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.land,p.lean,p.gun,p.helmet,p.frag])})
   assert.equal(picture(dressed),picture(plain))
   // Bots drive whatever stands near them: a minute of the match is the same either way.
   const run=m=>{
     const out=new Map()
     for(let t=0;t<1200;t++){
       m.step()
       for(const p of m.state.players)if(!p.air&&!out.has(p.id))out.set(p.id,[p.x,p.y,p.z,m.state.t])
     }
     return JSON.stringify([[...out],m.state.players.map(p=>[p.x,p.y,p.z,p.hp,p.alive]),m.state.vehicles.map(v=>[v.x,v.y,v.z,v.yaw,v.speed,v.hp,v.fuel])])
   }
   assert.equal(run(dressed),run(plain))
   // The room builds the same line-up, bodies included.
   const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count})
   assert.deepEqual(game.state.vehicles.map(v=>[v.kind,v.body||0,v.x,v.z]),spots.map((p,i)=>[p.kind||kinds[i%kinds.length],p.body||0,p.x,p.z]))
   game.close()
 }
})
test('every car body has the same footprint, seats and motor; only the height of the tall ones differs',()=>{
 assert.deepEqual(bodies.map(b=>b.name),['Car','Hatchback','SUV','Van'])
 const cars=bodies.map((_,i)=>crewed('Car',0,0,0,0,i)),[saloon]=cars
 assert.equal(saloon.body,undefined);assert.deepEqual(vehicle('Car',1,2,3,.5),vehicle('Car',1,2,3,.5,0))
 for(const [i,v] of cars.entries()){
   assert.deepEqual([v.kind,v.w,v.l,v.seats,v.top,v.power,v.turn,v.crew.length,v.thirst,v.clear],[saloon.kind,saloon.w,saloon.l,4,saloon.top,saloon.power,saloon.turn,4,saloon.thirst,saloon.clear])
   assert.equal(v.h,[types.Car.h,types.Car.h,1.7,1.9][i]);assert.equal(label(v),bodies[i].name)
 }
 // Nothing else wears a body, and a number that names none is the saloon.
 for(const kind of ['Bike','Truck','Pickup','Quad','Boat','Helicopter']){
   const v=vehicle(kind,0,0,0,0,2)
   assert.equal(v.body,undefined);assert.equal(v.h,types[kind].h);assert.equal(label(v),kind)
 }
 for(const odd of [9,-1,1.5,'2x',null])assert.deepEqual(vehicle('Car',0,0,0,0,odd),vehicle('Car',0,0,0,0))
 assert.deepEqual(types.Car,{w:1.85,l:4,h:1.46,seats:4,top:29,power:8,turn:.56})
 // The same hands drive all four along the same line, over a bump and into a wall.
 const ground=(x,z)=>z<-30&&z>-34?.12:0,wall=(x,z)=>z<-70
 const trips=cars.map(v=>{
   const out=[]
   v.crew[0]='P1';v.seat=0
   for(let i=0;i<600;i++){
     drive(v,i<400?1:0,i>60&&i<120?.5:i>200&&i<230?-1:0,i>520,ground,u=>wall(u.x,u.z)?'wall':false)
     if(i%20===0)out.push([v.x,v.y,v.z,v.yaw,v.speed,v.hp])
   }
   return out
 })
 assert.ok(Math.hypot(trips[0].at(-1)[0],trips[0].at(-1)[2])>30)
 for(const t of trips.slice(1))assert.deepEqual(t,trips[0])
})
test('a car that is not the saloon names its body in a tenth place on the wire, and old rows read as they did',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:4,count:40}),{vehicles}=game.state
 try{
   const wire=JSON.parse(JSON.stringify(snapshot(game.state,'P1',game.people.get('P1').report()))),state=blankState()
   restore(state,wire,'P1')
   assert.ok(new Set(vehicles.map(v=>v.body||0)).size===4)
   for(const [i,v] of vehicles.entries()){
     assert.equal(wire.vehicles[i].length,v.body?10:9);assert.equal(wire.vehicles[i][9],v.body||undefined)
     assert.equal(state.vehicles[i].body,v.body||undefined);assert.equal(state.vehicles[i].fuel,Math.ceil(v.fuel))
   }
   // As the browser does: a row names its kind or takes the next road kind, and a car row may name its body.
   let turn=0
   const built=state.vehicles.map(v=>crewed(v.kind||kinds[turn++%kinds.length],v.x,v.y,v.z,v.yaw,v.body))
   for(const [i,v] of vehicles.entries())assert.deepEqual([built[i].kind,built[i].body,built[i].w,built[i].l,built[i].h,built[i].seats],[v.kind,v.body,v.w,v.l,v.h,v.seats])
   // A row cut back to what it was before bodies is a saloon with its tank.
   const past=blankState()
   restore(past,{...wire,vehicles:wire.vehicles.map(r=>r.slice(0,9))},'P1')
   assert.ok(past.vehicles.every(v=>v.body===undefined))
   assert.deepEqual(past.vehicles.map(v=>v.fuel),state.vehicles.map(v=>v.fuel))
   // Free roam has no gauge: a bodied car there still names its body and no fuel.
   const loose={...game.state,vehicles:[crewed('Car',1,2,3,0,3),crewed('Car',4,2,3,0)]},row=JSON.parse(JSON.stringify(snapshot(loose,'P1',game.people.get('P1').report()))).vehicles
   assert.deepEqual([row[0].slice(7),row[1].length],[[0,null,3],7])
   const free=blankState();restore(free,{...wire,vehicles:row},'P1')
   assert.deepEqual(free.vehicles.map(v=>[v.body,v.fuel]),[[3,undefined],[undefined,undefined]])
 }finally{game.close()}
})
test('each body is its own shared model inside its collision box, on the same four wheels',async()=>{
 const {motorModel}=await import('../src/models.js')
 const cache=new Map(),shapes=[]
 for(const [i,b] of bodies.entries()){
   const v=crewed('Car',0,0,0,0,i),one=motorModel(v,null,cache),two=motorModel(crewed('Car',5,0,0,1,i),null,cache)
   const [body,...wheels]=one.root.children,triangles=one.root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
   console.log(b.name,one.root.children.length,'meshes',triangles,'triangles')
   assert.equal(one.root.children.length,5);assert.ok(triangles>=700&&triangles<=1100)
   assert.equal(body.geometry,two.root.children[0].geometry,'one geometry for every car of a body')
   body.geometry.computeBoundingBox()
   const {min,max}=body.geometry.boundingBox
   // Mirrors may stand out a hand's width, as they do on the saloon.
   // The roof skin may stand a hand above the box, as the saloon's always has.
   assert.ok(max.x-min.x<=v.w+.32&&max.z-min.z<=v.l+.02&&min.y>.2&&max.y<=v.h+.1&&max.y>=v.h-.12,b.name+JSON.stringify([min,max]))
   shapes.push({body,wheels,max,count:body.geometry.index.count})
   v.wheel=1;v.steer=.2;one.draw()
   for(const w of wheels)assert.deepEqual([w.rotation.x,w.rotation.y],[1,w.position.z<0?-.2:0])
 }
 const [saloon,...rest]=shapes
 for(const s of rest){
   assert.notEqual(s.body.geometry,saloon.body.geometry);assert.notEqual(s.count,saloon.count)
   assert.deepEqual(s.wheels.map(w=>[w.position.x,w.position.y,w.position.z]),saloon.wheels.map(w=>[w.position.x,w.position.y,w.position.z]))
   assert.equal(s.wheels[0].geometry.index.count,saloon.wheels[0].geometry.index.count)
 }
 assert.equal(new Set(shapes.map(s=>s.count)).size,4)
 assert.ok(shapes[3].max.y>shapes[2].max.y&&shapes[2].max.y>shapes[1].max.y)
 assert.equal(cache.size,4)
})
test('free roam keeps its saloons, and a match sets out each car in the body its spot names',async t=>{
 const {canvasStub}=await import('./canvas-stub.js')
 globalThis.document={createElement:canvasStub}
 const [{district},{prepare,streamer},{ready,simulation},{fleet}]=await Promise.all([import('../src/district.js'),import('../src/stream.js'),import('../src/physics.js'),import('../src/fleet.js')])
 await ready
 const level=prepare(district(9),9),sim=simulation(level.solids,level.bounds,level),{grid}=terrain(9)
 t.after(()=>sim.dispose())
 streamer(level,sim)(sim.position())
 const notes=[],cars=fleet(level,sim,n=>notes.push(n)),home=cars.cars.map(v=>[v.kind,v.body,v.h,v.x,v.z])
 assert.ok(home.length>=3&&home.every(([,body])=>body===undefined),'free roam parks the cars it always did')
 for(const seed of [4,5]){
   const {spots}=lineup(level,grid,seed,sequence(seed)),roads=spots.filter(p=>!p.kind)
   assert.ok(roads.some(p=>p.body))
   cars.scatter(roads)
   assert.deepEqual(cars.cars.map(v=>[v.kind,v.body||0,v.x,v.z]),roads.map((p,i)=>[kinds[i%kinds.length],p.body||0,p.x,p.z]))
   for(const v of cars.cars){
     assert.equal(v.h,v.body?bodies[v.body].h||types.Car.h:types[v.kind].h)
     assert.ok(v.model.root.visible)
   }
   // One geometry for each body on the field.
   const shapes=new Map(cars.cars.filter(v=>v.kind==='Car').map(v=>[v.body||0,v.model.root.children[0].geometry]))
   assert.equal(new Set(shapes.values()).size,shapes.size)
   cars.scatter(null)
   assert.deepEqual(cars.cars.map(v=>[v.kind,v.body,v.h,v.x,v.z]),home)
 }
 // Sitting in one reads its name.
 const {spots}=lineup(level,grid,4,sequence(4)),i=spots.findIndex(p=>p.body)
 cars.scatter(spots.filter(p=>!p.kind))
 const v=cars.cars[i]
 sim.teleport({x:v.x+Math.cos(v.yaw)*1.9,y:v.y+1,z:v.z-Math.sin(v.yaw)*1.9})
 for(let n=0;n<40;n++)walk(sim,{a:0,b:0,yaw:0})
 cars.enter()
 assert.equal(cars.current,v);assert.equal(notes.at(-1),bodies[v.body].name+' · Driver')
})
