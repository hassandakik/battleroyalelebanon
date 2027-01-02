// Quad bikes: a two-seat road vehicle that is never part of the parking
// order. A few stand off the roads on a seeded sequence of their own, after
// every earlier vehicle and the petrol stations. Bots leave them alone.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {crewed} from '../src/fleet.js'
import {types,kinds,drive,seat,vehicle,wheeled,astride} from '../src/motor.js'
import {quadStands} from '../src/quad.js'
import {lineup,coachwork} from '../src/lineup.js'
import {stations} from '../src/fuel.js'
import {helipads} from '../src/helipad.js'
import {moorings} from '../src/mooring.js'
import {parking,roadGap} from '../src/parking.js'
import {approach} from '../src/drill.js'
import {royale} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const sequence=seed=>{let s=seed;return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)}
// What stood ready before quad bikes existed.
function earlier(level,grid,seed,random=sequence(seed)){
 const spots=[...coachwork(parking(level.site,grid,random,level.vehicles||6),seed),...moorings(level,grid,seed)]
 spots.push(...helipads(level,grid,seed,spots))
 return {spots,pumps:stations(level,grid,seed,spots),random}
}
test('quad bikes stand on gentle open ground off the roads, clear of every other vehicle, of the pumps and of each other',()=>{
 let offRoad=0,all=0
 for(const area of [0,4,9,16,22,101,102,206]){
   const {level,grid}=terrain(area),{site}=level,most=area>=100?8:2
   assert.equal(level.quads,area>=100?8:undefined)
   for(const seed of [1,2,3,7]){
     const {spots,pumps}=earlier(level,grid,seed),taken=[...spots,...pumps]
     const stands=quadStands(level,grid,seed,taken)
     assert.deepEqual(quadStands(level,grid,seed,taken),stands)
     assert.equal(stands.length,most,area+' has '+stands.length)
     for(const [i,p] of stands.entries()){
       assert.equal(p.kind,'Quad');assert.equal(p.y,site.ground(p.x,p.z))
       assert.ok(Math.max(Math.abs(p.x),Math.abs(p.z))<=grid.half-30&&Math.hypot(p.x,p.z)>=25&&level.inside?.(p.x,p.z)!==false)
       // Room on every side, and no more than a gentle slope under the wheels.
       assert.ok(grid.lanes.some(k=>{const c=grid.center(k);return c.x===p.x&&c.z===p.z}),'a cell with open ground all round')
       for(const [u,w] of [[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]])assert.ok(Math.abs(site.ground(p.x+u,p.z+w)-p.y)<=.6)
       for(const o of taken)assert.ok(flat(p,o)>=14,'clear of vehicles and pumps')
       // A vehicle can drive from the stand to the first one parked on a road.
       assert.ok(grid.path(p,spots[0],true).length>0,'a way out of '+[area,seed,p.x,p.z])
       for(const o of stands.slice(0,i))assert.ok(flat(p,o)>=30,'apart from each other')
       all++
       if(site.segments.every(r=>roadGap(p.x+site.origin.x,p.z+site.origin.z,r)>=r.width/2+6))offRoad++
     }
     assert.deepEqual(quadStands(level,grid,seed,taken,0),[])
   }
   assert.notDeepEqual(quadStands(level,grid,1),quadStands(level,grid,2))
 }
 // Six metres or more from the edge of any road wherever the map has such ground.
 assert.ok(offRoad>=all*.9,offRoad+' of '+all+' off the road')
 // Never part of the road parking order, which free roam and old matches share.
 assert.deepEqual(kinds,['Car','Bike','Truck','Pickup'])
 const {w,l,h,seats,top,power,turn}=types.Quad
 assert.deepEqual([w,l,h,seats,top,power,turn],[1.25,2.05,1.2,2,27,13,.6])
 assert.ok(wheeled(types.Quad)&&astride(types.Quad)&&astride(types.Bike)&&astride(types.Boat)&&!astride(types.Car)&&!astride(null))
})
test('road parking, boats, helicopters, petrol stations, loot, bot landings and the first start are the same with and without quad bikes',()=>{
 for(const [area,seed] of [[9,4],[9,12],[22,6],[101,5],[101,12],[102,8]]){
   const {level,grid}=terrain(area),count=area>=100?40:20
   const before=earlier(level,grid,seed),turn=before.random()*Math.PI*2,{spots,pumps}=lineup(level,grid,seed,sequence(seed))
   // The shared line-up only appends: everything before the quads is as it was.
   // (Planes were added after the quad bikes since; on the large maps they follow them.)
   const n=before.spots.length,quads=spots.slice(n).filter(p=>p.kind!=='Plane')
   assert.deepEqual(spots.slice(n+quads.length).map(p=>p.kind),Array(level.planes||0).fill('Plane'))
   assert.deepEqual(spots.slice(0,n),before.spots);assert.deepEqual(pumps,before.pumps)
   assert.ok(quads.length===(area>=100?8:2)&&quads.every(p=>p.kind==='Quad'))
   assert.deepEqual(quads,quadStands(level,grid,seed,[...before.spots,...before.pumps]))
   // The room builds exactly that, in that order.
   const game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count}),{vehicles}=game.state
   assert.equal(vehicles.length,spots.length)
   for(const [i,p] of spots.entries()){
     assert.equal(vehicles[i].kind,p.kind||kinds[i%kinds.length])
     assert.deepEqual([vehicles[i].x,vehicles[i].y,vehicles[i].z,vehicles[i].yaw],[p.x,p.y,p.z,p.yaw])
   }
   assert.deepEqual(game.state.pumps,before.pumps)
   assert.ok(vehicles.slice(n,n+quads.length).every(v=>v.kind==='Quad'&&v.seats===2&&v.crew.length===2&&v.fuel>=35))
   // The match's own sequence ran on undisturbed: the first person starts where they always did.
   const start=approach(level,turn),[x,,z]=game.report('P1').me.at
   assert.ok(Math.hypot(x-start.x,z-start.z)<.01)
   game.close()
   // Two matches on one seed, with and without the quad bikes.
   const world=list=>royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:2,skill:1,seed,humans:[],doors:[],pumps,
     vehicles:list.map((p,i)=>crewed(p.kind||kinds[i%kinds.length],p.x,p.y,p.z,p.yaw))})
   const plain=world(before.spots),ridden=world(spots)
   // Earlier tanks keep their levels; the quads' come after them in the same sequence.
   assert.deepEqual(ridden.state.vehicles.slice(0,n).map(v=>v.fuel),plain.state.vehicles.map(v=>v.fuel))
   const picture=m=>JSON.stringify({loot:m.state.loot,shops:m.state.shops,zone:m.state.zone,players:m.state.players.map(p=>[p.id,p.team,p.x,p.y,p.z,p.land,p.lean,p.gun,p.helmet,p.frag])})
   assert.equal(picture(ridden),picture(plain))
   const landings=m=>{
     const out=new Map()
     for(let t=0;t<420;t++){
       m.step()
       for(const p of m.state.players)if(!p.air&&!out.has(p.id))out.set(p.id,[p.x,p.y,p.z,m.state.t])
     }
     return [...out]
   }
   const first=landings(plain),second=landings(ridden)
   assert.equal(first.length,count);assert.deepEqual(second,first)
 }
})
test('bots never take a quad bike, even one standing beside them on a long way to go',()=>{
 // Seeds in which bots take to the road for long enough to tell.
 for(const [area,seed,ticks] of [[101,5,2400],[9,5,1500]]){
   const {level,grid}=terrain(area),count=area>=100?40:20,{spots,pumps}=lineup(level,grid,seed,sequence(seed))
   const vehicles=spots.map((p,i)=>crewed(p.kind||kinds[i%kinds.length],p.x,p.y,p.z,p.yaw))
   const match=royale({field:grid,count,crates:level.crates||70,scale:level.scale||1,long:!!level.long,size:1,skill:1,seed,humans:[],doors:[],pumps,vehicles})
   const quads=vehicles.filter(v=>v.kind==='Quad'),road=vehicles.filter(v=>kinds.includes(v.kind))
   let driven=0
   for(let t=0;t<ticks&&match.state.winner===null;t++){
     match.step()
     for(const v of road)if(v.crew[0]&&Math.abs(v.speed)>3)driven++
     for(const v of quads)assert.deepEqual([v.crew,v.x,v.z,v.speed],[[null,null],v.spawn.x,v.spawn.z,0])
   }
   assert.ok(driven>200,'bots drove the road vehicles for '+driven+' ticks')
 }
 // A field with nothing but a quad within reach: the bot walks the whole way.
 const {grid}=terrain(9),a=grid.center(grid.lanes[0]),far=grid.lanes.map(k=>grid.center(k)).find(c=>flat(c,a)>150&&grid.path(a,c).length)
 for(const kind of ['Quad','Car']){
   const v=crewed(kind,a.x+3,grid.ground(a.x+3,a.z),a.z,0)
   const match=royale({field:grid,count:1,crates:0,seed:5,humans:[],doors:[],vehicles:[v],home:false})
   const bot=match.state.players[0]
   Object.assign(bot,a,{y:grid.ground(a.x,a.z),air:false,chute:false,hp:100})
   Object.assign(match.state.zone,{x:far.x,z:far.z,r:6,to:{x:far.x,z:far.z,r:6},moving:false,until:1e9})
   let rode=false
   for(let t=0;t<600;t++){match.step();rode||=!!bot.ride}
   assert.equal(rode,kind==='Car',kind)
 }
})
test('a quad bike is quicker off the mark than a car, turns tighter, and rides over ledges and banks that stop a car',()=>{
 const level=()=>0,free=()=>false,fresh=(kind,more={})=>({...vehicle(kind,0,0,0,0),seat:0,...more})
 const quad=fresh('Quad'),car=fresh('Car'),bike=fresh('Bike')
 for(let i=0;i<120;i++)for(const v of [quad,car,bike])drive(v,1,0,false,level,free)
 assert.ok(quad.speed>car.speed+8&&quad.speed>bike.speed&&quad.z<car.z-10,JSON.stringify([quad.speed,car.speed,bike.speed]))
 for(let i=0;i<900;i++)for(const v of [quad,car,bike])drive(v,1,0,false,level,free)
 assert.deepEqual([quad.speed,car.speed,bike.speed],[27,29,34])
 // Full lock at a steady ten metres a second: the quad comes round in far less room.
 const circle=kind=>{
   const v=fresh(kind,{speed:10});let low=Infinity,high=-Infinity
   for(let i=0;i<1200;i++){drive(v,v.speed<10?1:0,1,false,level,free);low=Math.min(low,v.x);high=Math.max(high,v.x)}
   return high-low
 }
 assert.ok(circle('Quad')<circle('Car')*.62,circle('Quad')+' against '+circle('Car'))
 // It does not lean like a bike.
 const lean=fresh('Quad',{speed:12});for(let i=0;i<60;i++)drive(lean,1,1,false,level,free)
 assert.equal(lean.bank,0)
 // Terraces a third of a metre high, met at a walking pace: the car and the
 // bike are stopped at the first, the quad rides up all of them.
 assert.deepEqual([types.Quad.clear,types.Car.clear,types.Bike.clear],[.4,undefined,undefined])
 const terraces=(x,z)=>.35*Math.max(0,Math.min(5,Math.ceil((-z-10)/6)))
 const climb=(kind,ground,pace=99,n=900)=>{
   const v=fresh(kind);let hits=0
   for(let i=0;i<n;i++)hits+=drive(v,v.speed<pace?1:0,0,false,ground,free)>0
   return {v,hits}
 }
 const up=climb('Quad',terraces,5),stuck=climb('Car',terraces,5),fallen=climb('Bike',terraces,5)
 assert.ok(up.hits===0&&Math.abs(up.v.y-1.75)<1e-9&&up.v.z<-40&&up.v.hp===100,JSON.stringify([up.hits,up.v.y,up.v.z]))
 assert.ok(stuck.hits>0&&stuck.v.y===0&&stuck.v.z>-10.5&&fallen.hits>0&&fallen.v.y===0,JSON.stringify([stuck.v.y,stuck.v.z,fallen.v.y]))
 // A bank rising three in two, taken flat out: the same.
 const bank=(x,z)=>Math.max(0,-z-20)*1.5
 const over=climb('Quad',bank),under=climb('Car',bank)
 assert.ok(over.hits===0&&over.v.y>100&&over.v.hp===100&&over.v.slope>.9,JSON.stringify([over.hits,over.v.y,over.v.slope]))
 // The car is thrown back again and again until it is a wreck part of the way up.
 assert.ok(under.hits>2&&under.v.hp===0&&under.v.y<over.v.y/2,JSON.stringify([under.hits,under.v.y,under.v.hp]))
 // A ledge of half a metre, or a bank twice as steep again, stops a quad too.
 const ledge=climb('Quad',(x,z)=>z<-10?.5:0,5),wall=climb('Quad',(x,z)=>Math.max(0,-z-20)*3)
 assert.ok(ledge.hits>0&&ledge.v.y===0&&wall.hits>0&&wall.v.hp<100,JSON.stringify([ledge.hits,ledge.v.y,wall.hits,wall.v.hp]))
 // Two seats, taken at a standstill.
 const two=fresh('Quad',{seat:-1})
 assert.ok(seat(two,1)&&!seat(two,2)&&seat(two,0));two.speed=5;assert.ok(!seat(two,1))
})
test('only quad bikes carry a 3 on the wire, and the browser rebuilds them by it',()=>{
 const game=districtGame({ids:['P1'],teams:[0],size:1,area:101,seed:5,count:40}),{vehicles}=game.state
 try{
   const wire=JSON.parse(JSON.stringify(snapshot(game.state,'P1',game.people.get('P1').report()))),state=blankState()
   restore(state,wire,'P1')
   assert.deepEqual(wire.vehicles.map(row=>row[7]),vehicles.map(v=>v.kind==='Quad'?3:v.wing?4:v.fly?2:v.float?1:0))
   assert.equal(vehicles.filter(v=>v.kind==='Quad').length,8)
   // As the browser does: a row names its kind, or takes the next road kind in parking order.
   let turn=0
   const built=state.vehicles.map(v=>crewed(v.kind||kinds[turn++%kinds.length],v.x,v.y,v.z,v.yaw,v.body))
   for(const [i,v] of vehicles.entries())assert.deepEqual([built[i].kind,built[i].w,built[i].l,built[i].h,built[i].seats,built[i].crew.length,built[i].clear],[v.kind,v.w,v.l,v.h,v.seats,v.crew.length,v.clear])
   // Rows from before quad bikes, and from before any mark, still read as they did.
   const past=blankState()
   restore(past,{...wire,vehicles:wire.vehicles.filter(r=>r[7]!==3).map(r=>r[7]?r.slice(0,8):r.slice(0,7))},'P1')
   assert.deepEqual(past.vehicles.map(v=>v.kind),vehicles.filter(v=>v.kind!=='Quad').map(v=>v.wing?'Plane':v.fly?'Helicopter':v.float?'Boat':undefined))
 }finally{game.close()}
})
test('the quad model is one shared body on four fat tyres that roll and steer',async()=>{
 const {motorModel}=await import('../src/models.js')
 const cache=new Map(),a=crewed('Quad',0,0,0,0),b=crewed('Quad',9,3,0,1),car=motorModel(crewed('Car',0,0,0,0),null,cache)
 const one=motorModel(a,null,cache),two=motorModel(b,null,cache)
 const triangles=one.root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
 console.log('Quad',one.root.children.length,'meshes',triangles,'triangles')
 assert.equal(one.root.children.length,5);assert.ok(triangles>=300&&triangles<=880)
 assert.equal(one.root.children[0].geometry,two.root.children[0].geometry)
 assert.notEqual(one.root.children[0].geometry,car.root.children[0].geometry)
 // The body stays inside its collision box; the tyres stand on the ground at its corners.
 const [body,...wheels]=one.root.children
 body.geometry.computeBoundingBox();wheels[0].geometry.computeBoundingBox()
 const {min,max}=body.geometry.boundingBox,tyre=wheels[0].geometry.boundingBox
 assert.ok(max.x-min.x<=a.w+.01&&max.z-min.z<=a.l+.1&&min.y>.2&&max.y<=a.h+.06,JSON.stringify([min,max]))
 for(const w of wheels){
   assert.ok(Math.abs(w.position.y+tyre.min.y)<.001&&Math.abs(Math.abs(w.position.x)+tyre.max.x-a.w/2)<.13&&Math.abs(w.position.z)<a.l/2)
 }
 // Smaller wheels than a car's, and wide for their size.
 car.root.children[1].geometry.computeBoundingBox()
 assert.ok(tyre.max.y<car.root.children[1].geometry.boundingBox.max.y&&tyre.max.x-tyre.min.x>=.29)
 a.wheel=1.25;a.steer=.3;one.draw();two.draw()
 for(const w of wheels)assert.deepEqual([w.rotation.x,w.rotation.y],[1.25,w.position.z<0?-.3:0])
 assert.deepEqual([two.root.position.x,two.root.position.y,two.root.rotation.y],[9,3,1])
 // The rider sits on the saddle, a little behind the middle.
 const rig={position:new (await import('three/webgpu')).Vector3(),quaternion:new (await import('three/webgpu')).Quaternion()}
 one.rider(rig)
 assert.ok(rig.position.y>.3&&rig.position.y<.4&&rig.position.z>0&&rig.position.z<.3)
})
