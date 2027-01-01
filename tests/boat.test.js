// Boats: moored only where a map has sea, afloat only on water, boarded
// from the beach and left again in the shallows.
import test from 'node:test'
import assert from 'node:assert/strict'
import {districtGame,terrain} from '../server/district-game.js'
import {simulation} from '../src/physics.js'
import {walk,residency} from '../src/drill.js'
import {fleet,crewed} from '../src/fleet.js'
import {types,kinds,drive,draft,keel,vehicle} from '../src/motor.js'
import {moorings} from '../src/mooring.js'
import {parking} from '../src/parking.js'
import {royale} from '../src/royale.js'
import {snapshot,blankState,restore} from '../src/duty.js'
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// One person's private world, as the room server builds it.
function person(area,vehicles){
 const {level:base,grid}=terrain(area),level={...base,limit:base.guard()},notes=[]
 const sim=simulation(level.solids,level.bounds,level),stream=residency(level,sim)
 const cars=fleet(level,sim,t=>notes.push(t),{shared:vehicles,me:'P'})
 return {level,grid,sim,cars,notes,
   put(x,z){sim.teleport({x,y:grid.ground(x,z)+1,z});stream(sim.position());for(let i=0;i<40;i++)walk(sim,{a:0,b:0,yaw:0})},
   step(to,run=false){const p=sim.position();walk(sim,{a:0,b:-1,run,yaw:Math.atan2(p.x-to.x,p.z-to.z)});stream(sim.position())}}
}
test('boats are moored at the water\'s edge on maps with sea and nowhere inland',()=>{
 // Single districts have no water inside their bounds, including the two with sea-level ground.
 for(const area of [0,4,16]){
   const {level,grid}=terrain(area)
   assert.equal(level.sea,undefined);assert.deepEqual(moorings(level,grid,5),[])
 }
 for(const area of [102,103,211,214]){
   const {level,grid}=terrain(area)
   for(const seed of [1,2,3])assert.deepEqual(moorings(level,grid,seed),[],'inland '+area)
 }
 for(const area of [100,101,108,206,210]){
   const {level,grid}=terrain(area),berths=moorings(level,grid,7)
   assert.ok(berths.length>=3&&berths.length<=level.boats,area+' has '+berths.length)
   assert.deepEqual(moorings(level,grid,7),berths)
   // Each match draws its own berths where the coast offers a choice.
   if(area===101)assert.notDeepEqual(moorings(level,grid,8),berths)
   for(const [i,b] of berths.entries()){
     const depth=level.sea(b.x,b.z),land=grid.center(grid.closest(b.x,b.z))
     assert.equal(b.kind,'Boat');assert.equal(b.y,level.waterline-keel)
     assert.ok(!level.inside(b.x,b.z)&&depth>=draft&&depth<=.6,'afloat in wading depth')
     assert.ok(flat(b,land)<=45&&level.inside(land.x,land.z),'open ground beside it')
     // The bow points at deeper water.
     const ahead={x:b.x-Math.sin(b.yaw)*6,z:b.z-Math.cos(b.yaw)*6}
     assert.ok(level.sea(ahead.x,ahead.z)>depth)
     for(const other of berths.slice(0,i))assert.ok(flat(b,other)>=30)
   }
 }
})
test('a match appends its boats after the unchanged road parking',()=>{
 for(const [area,seed] of [[101,5],[102,5]]){
   const {level,grid}=terrain(area)
   let s=seed;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
   const roads=parking(level.site,grid,random,level.vehicles),game=districtGame({ids:['P1'],teams:[0],size:1,area,seed,count:40})
   // Road vehicles first, then the boats, then the helicopters, then the quad bikes and planes added since.
   const {vehicles}=game.state,rest=vehicles.slice(roads.length),boats=rest.filter(v=>v.float),helis=rest.filter(v=>v.fly&&!v.wing)
   assert.deepEqual(rest.map(v=>v.kind),[...boats.map(()=>'Boat'),...helis.map(()=>'Helicopter'),...rest.slice(boats.length+helis.length).map((v,i,all)=>i<all.length-level.planes?'Quad':'Plane')])
   for(const [i,p] of roads.entries()){
     assert.equal(vehicles[i].kind,kinds[i%kinds.length])
     assert.deepEqual([vehicles[i].x,vehicles[i].y,vehicles[i].z,vehicles[i].yaw],[p.x,p.y,p.z,p.yaw])
   }
   assert.equal(boats.length,area===101?level.boats:0)
   assert.ok(boats.every(v=>v.kind==='Boat'&&v.seats===4&&v.crew.length===4))
   // Only boats carry the extra flag on the wire, and the browser rebuilds them by it.
   const wire=JSON.parse(JSON.stringify(snapshot(game.state,'P1',game.people.get('P1').report()))),state=blankState()
   restore(state,wire,'P1')
   assert.deepEqual(state.vehicles.map(v=>v.kind),vehicles.map(v=>v.float?'Boat':v.wing?'Plane':v.fly?'Helicopter':v.kind==='Quad'?'Quad':undefined))
   // Since fuel, every row ends with that flag (0 for a road vehicle) and its tank.
   assert.ok(wire.vehicles.every((row,i)=>row.length===(vehicles[i].body?10:9)&&row[7]===(vehicles[i].float?1:vehicles[i].wing?4:vehicles[i].fly?2:vehicles[i].kind==='Quad'?3:0)))
   game.close()
 }
})
test('a hull keeps to the water and runs softly onto the beach; wheels stay on land',()=>{
 const {level,grid}=terrain(101),[spot]=moorings(level,grid,7)
 const boat=crewed('Boat',spot.x,spot.y,spot.z,spot.yaw+Math.PI),land=grid.center(grid.closest(spot.x,spot.z))
 const car=crewed('Car',land.x,grid.ground(land.x,land.z),land.z,Math.atan2(land.x-spot.x,land.z-spot.z))
 const me=person(101,[boat,car])
 try{
   // Bow to the beach, full ahead: it never leaves the water and takes no damage.
   me.put(land.x,land.z);me.cars.force(0,0)
   for(let i=0;i<600;i++){
     me.cars.tick(1,0,false,{hurt(){assert.fail('a beach is not a crash')}})
     assert.ok(!level.inside(boat.x,boat.z)&&level.sea(boat.x,boat.z)>=draft)
     assert.equal(boat.y,level.waterline-keel)
   }
   assert.equal(boat.speed,0);assert.equal(boat.hp,100);assert.ok(flat(boat,spot)<20)
   // Astern it floats off again.
   for(let i=0;i<240;i++)me.cars.tick(-1,0,false,{hurt(){}})
   assert.ok(flat(boat,spot)>8&&level.sea(boat.x,boat.z)>=draft)
   me.cars.release()
   // A car driven at the sea stops on the land mask.
   me.put(land.x,land.z);me.cars.force(1,0)
   for(let i=0;i<600;i++){me.cars.tick(1,0,false,{hurt(){}});assert.ok(level.inside(car.x,car.z))}
   assert.ok(flat(car,land)<60)
 }finally{me.sim.dispose()}
 // The rule itself: no water ahead stops a hull without harm, a wall hurts it.
 const hull={...vehicle('Boat',0,0,0,0),seat:0,speed:12},solid={...hull}
 assert.equal(drive(hull,1,0,false,()=>NaN,()=>false),0)
 assert.deepEqual([hull.speed,hull.hp,hull.z],[0,100,0])
 assert.ok(drive(solid,1,0,false,()=>0,()=>true)>0);assert.ok(solid.hp<100)
 assert.equal(types.Boat.seats,4);assert.ok(types.Boat.top<types.Car.top)
})
test('a player boards from the beach, crosses open water and lands in the shallows',()=>{
 const {level,grid}=terrain(101),[spot]=moorings(level,grid,7)
 const boat=crewed('Boat',spot.x,spot.y,spot.z,spot.yaw),land=grid.center(grid.closest(spot.x,spot.z))
 const me=person(101,[boat])
 try{
   me.put(land.x,land.z)
   assert.equal(me.cars.nearby(),undefined)
   let steps=0
   while(!me.cars.nearby()&&steps++<900)me.step(spot)
   const start=me.sim.position()
   assert.equal(me.cars.nearby(),boat)
   assert.ok(level.ashore(start.x,start.z)&&level.sea(start.x,start.z)<=.6,'no deeper than the knee')
   me.cars.enter()
   assert.equal(me.cars.current,boat);assert.equal(me.cars.mine,0);assert.deepEqual(me.notes,['Boat · Driver'])
   // Six seconds ahead reach top speed over deep water, where nobody can get out.
   let top=0
   for(let i=0;i<360;i++){me.cars.tick(1,0,false,{hurt(){}});top=Math.max(top,boat.speed)}
   assert.ok(Math.abs(top-types.Boat.top)<.01&&flat(boat,spot)>60&&level.sea(boat.x,boat.z)>.6)
   for(let i=0;i<200;i++)me.cars.tick(0,0,true,{hurt(){}})
   assert.equal(boat.speed,0)
   me.cars.exit()
   assert.equal(me.cars.current,boat);assert.equal(me.notes.at(-1),'Bring the boat into the shallows')
   // Home again: steer for the beach until the hull touches.
   for(let i=0,still=0;i<3000&&still<20;i++){
     const want=Math.atan2(boat.x-land.x,boat.z-land.z),turn=Math.atan2(Math.sin(want-boat.yaw),Math.cos(want-boat.yaw))
     me.cars.tick(1,Math.max(-1,Math.min(1,-turn*2)),false,{hurt(){}});still=boat.speed?0:still+1
   }
   me.cars.exit()
   const out=me.sim.position()
   assert.equal(me.cars.current,null);assert.deepEqual(boat.crew,[null,null,null,null])
   assert.ok(level.ashore(out.x,out.z)&&level.sea(out.x,out.z)<=.6&&flat(out,boat)<5)
   // And up the beach to dry land.
   steps=0
   while(!level.inside(me.sim.position().x,me.sim.position().z)&&steps++<900)me.step(land)
   const home=me.sim.position()
   assert.ok(level.inside(home.x,home.z)&&me.sim.grounded())
   console.log({walked:steps,top,landed:[out.x,out.z],depth:level.sea(out.x,out.z)})
 }finally{me.sim.dispose()}
})
test('bots never take a boat, and leave one for open ground',()=>{
 const {level,grid}=terrain(101)
 const berths=moorings(level,grid,7),boats=berths.map(p=>crewed('Boat',p.x,p.y,p.z,p.yaw))
 const m=royale({field:grid,count:40,crates:240,scale:4,size:2,seed:11,humans:[],vehicles:boats,doors:[]})
 for(let t=0;t<2400&&m.state.winner===null;t++){
   m.step()
   for(const v of boats){assert.ok(!v.crew.some(Boolean));assert.equal(v.x,v.spawn.x);assert.equal(v.z,v.spawn.z)}
 }
 // A squad mate riding as a passenger is put ashore when the boat is left.
 const g=royale({field:grid,count:4,size:2,seed:3,humans:[{id:'P'}],vehicles:boats,doors:[]}),boat=boats[0]
 const mate=g.state.players.find(p=>p.bot&&p.team===g.get('P').team)
 Object.assign(mate,{x:boat.x,z:boat.z,air:false,chute:false,ride:boat});boat.crew[1]=mate.id
 for(let i=0;i<5;i++)g.step()
 assert.equal(mate.ride,null);assert.ok(!boat.crew.includes(mate.id))
 assert.ok(grid.walkable(mate.x,mate.z)&&flat(mate,boat)<=45)
})
test('the boat model is one small shared hull with a steering outboard',async()=>{
 const {motorModel}=await import('../src/models.js')
 const cache=new Map(),a=vehicle('Boat',0,0,0,0),b=vehicle('Boat',9,0,0,1)
 const one=motorModel(a,null,cache),two=motorModel(b,null,cache)
 const triangles=one.root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
 console.log('Boat',one.root.children.length,'meshes',triangles,'triangles')
 assert.equal(one.root.children.length,2);assert.ok(triangles<=600)
 assert.equal(one.root.children[0].geometry,two.root.children[0].geometry)
 assert.equal(one.root.children[1].material,two.root.children[1].material)
 // The hull fits its collision box, the waterline crosses it, and only the windscreen stands above.
 one.root.children[0].geometry.computeBoundingBox()
 const {min,max}=one.root.children[0].geometry.boundingBox
 assert.ok(max.x-min.x<=a.w+.2&&max.z-min.z<=a.l+.1&&min.y>=0&&min.y<keel&&max.y<=a.h+.1,JSON.stringify([min,max]))
 a.steer=.3;a.bank=-.1;one.draw();two.draw()
 assert.equal(one.root.children[1].rotation.y,.3);assert.equal(two.root.children[1].rotation.y,0)
 assert.equal(one.root.rotation.z,-.1);assert.equal(two.root.position.x,9)
})
