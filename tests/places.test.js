// Small buildings to go inside: where they stand, what their walls stop and
// who can get in. HOUSES=all runs the slow cases on all 27 districts.
import test from 'node:test'
import assert from 'node:assert/strict'
import {places} from '../src/geo.js'
import {district} from '../src/district.js'
import {field} from '../src/field.js'
import {covers} from '../src/indoors.js'
import {ready,simulation} from '../src/physics.js'
import {royale} from '../src/royale.js'
import {parking} from '../src/parking.js'
import {helipads} from '../src/helipad.js'
import {vehicle,drive,overlaps,kinds} from '../src/motor.js'
await ready
const every=process.env.HOUSES==='all',some=every?places.map((_,i)=>i):[1,3,13]
const levels=places.map((_,i)=>district(i,undefined,false))
const grids=levels.map(l=>field(l.site.ground,l.solids,l.site.base))
const flat=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
// Inside the outer walls of a small building, with `pad` metres to spare.
const within=(h,p,pad=0)=>Math.abs(p.x-h.floor.x)<h.floor.w/2+.25+pad&&Math.abs(p.z-h.floor.z)<h.floor.d/2+.25+pad

test('the plots keep their places and each small building takes its kind from a sequence of its own',()=>{
 const count={}
 let lots=0,houses=0
 for(const [i,g] of grids.entries()){
   lots+=levels[i].lots.length;houses+=g.houses.length
   for(const h of g.houses){
     count[h.kind]=(count[h.kind]||0)+1
     assert.ok(h.gate&&g.walkable(h.gate.x,h.gate.z),places[i].name+' '+h.kind+' has an open cell before its doorway')
     assert.ok(!g.walkable(h.x,h.z)&&!g.walkable(h.floor.x,h.floor.z),'the floor is off the grid')
   }
   // Built twice, a district is the same.
   const again=field(levels[i].site.ground,district(i,undefined,false).solids,levels[i].site.base)
   assert.deepEqual(again.houses,g.houses);assert.deepEqual(again.open,g.open)
 }
 // The same lots and the same 172 plots as when every one was a one-room house.
 assert.equal(lots,5696);assert.equal(houses,172)
 for(const kind of ['cabin','shop','workshop','duplex'])assert.ok(count[kind]>=15,kind+': '+count[kind])
 // Walls, steps and furniture share the roofs' mesh collider: a building costs one solid.
 assert.ok(Math.max(...levels.map(l=>l.solids.length))<650)
})

test('walls and roofs of every kind stop sight and shots, and the doorway does not',()=>{
 const seen=new Set()
 for(const i of some){
   const level=levels[i],g=grids[i],sim=simulation(level.solids,level.bounds,level)
   for(const h of g.houses){
     seen.add(h.kind)
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z),y=h.y+1.2,eye={x:h.x,y,z:h.z},name=places[i].name+' '+h.kind
     const {floor}=h,out=[[floor.w/2+4,0],[-floor.w/2-4,0],[0,-side*(floor.d/2+4)]].map(([u,v])=>({x:floor.x+u,y,z:floor.z+v}))
     // Nobody outside sees the case through a wall, nor from above through the roof.
     for(const p of out){assert.equal(g.sight(eye,p),false,name+' wall');assert.equal(g.sight(p,eye),false)}
     assert.equal(g.sight({x:h.x,y:h.y+7,z:h.z},eye),false,name+' roof')
     const door={x:foot.x,y,z:foot.z}
     if(h.kind==='duplex'){
       // The inner wall hides the back room from the doorway. Each room sees the next.
       assert.equal(g.sight(eye,door),false,'the back room is out of sight of the street')
       const [, ,front,back]=h.way
       assert.equal(g.sight({...front,y},door),true);assert.equal(g.sight({...front,y},{...back,y}),true);assert.equal(g.sight({...back,y},eye),true)
     }else assert.equal(g.sight(eye,door),true,name+' doorway')
     // A shot is stopped by the same walls, and passes through the opening.
     for(const p of out){
       const d=flat(p,eye),hit=sim.ray(p,{x:(eye.x-p.x)/d,y:0,z:(eye.z-p.z)/d},d)
       assert.ok(hit<d-1,name+' shot through a wall: '+hit)
     }
     const from={x:foot.x,y,z:foot.z+side*2},reach=Math.abs(from.z-sill.z)+1
     assert.ok(sim.ray(from,{x:0,y:0,z:-side},reach)>=reach,name+' shot through the doorway')
     assert.ok(sim.ray({x:h.x,y:h.y+9,z:h.z},{x:0,y:-1,z:0},9)<7,name+' shot through the roof')
   }
   sim.dispose()
 }
 assert.deepEqual([...seen].sort(),['cabin','duplex','shop','workshop'])
})

test('no vehicle gets into a workshop, at any speed or angle',()=>{
 let tried=0
 for(const i of some){
   const level=levels[i],shops=grids[i].houses.filter(h=>h.kind==='workshop')
   if(!shops.length)continue
   const sim=simulation(level.solids,level.bounds,level)
   for(const h of shops){
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z)
     for(const kind of kinds)for(const [offset,turn,pace] of [[0,0,1],[0,0,.3],[.9,0,1],[-.9,0,.6],[2.5,-.35,1],[-2.5,.35,1],[0,.12,.1]]){
       // Pointed at the opening with its nose at the foot of the steps, already at speed.
       const v=vehicle(kind,foot.x+offset,0,0,(side>0?0:Math.PI)+turn)
       v.z=foot.z+side*(v.l/2+.4);v.y=level.site.ground(v.x,v.z)
       v.seat=0;v.speed=v.top*pace
       // The ground as the player's vehicle feels it, and the walls in its way.
       const ground=(x,z)=>{const y=v.y+1.4;return y-sim.ray({x,y,z},{x:0,y:-1,z:0},3.2)}
       const blocked=q=>level.solids.some(b=>overlaps(q,b))
       // A long vehicle may have no room to line up between two buildings.
       if(blocked(v))continue
       for(let n=0;n<420;n++){
         drive(v,1,0,false,ground,blocked)
         assert.ok(!within(h,v),places[i].name+' '+kind+' inside a workshop after '+n+' ticks from '+[offset,turn,pace])
       }
       // Driven straight at the opening it is stopped on the steps, short of the sill.
       if(!offset&&!turn){
         assert.ok((v.z-sill.z)*side>.3&&(v.z-foot.z)*side<v.l/2,kind+' stopped at '+((v.z-sill.z)*side).toFixed(2))
         assert.equal(v.speed,0)
       }
       tried++
     }
   }
   sim.dispose()
 }
 assert.ok(tried>=40,'approaches tried: '+tried)
})

test('small buildings leave roads, the furnished building, buy stations, parking and helipads alone',()=>{
 for(const [i,level] of levels.entries()){
   const g=grids[i],{site}=level,name=places[i].name
   for(const h of g.houses){
     const [foot,sill]=h.way,side=Math.sign(foot.z-sill.z),{floor}=h,a=floor.w/2+.5,b=floor.d/2+.5
     // The walls, the roof edge, the steps and the ground before them are off every road.
     const points=[[-a,-b],[a,-b],[-a,b],[a,b],[0,-b],[-a,0],[a,0]].map(([u,v])=>[floor.x+u,floor.z+v])
     for(let z=sill.z;(z-foot.z)*side<=0;z+=side*.5)points.push([foot.x-1.2,z],[foot.x+1.2,z])
     for(const [x,z] of points){
       assert.ok(site.clear(x+site.origin.x,z+site.origin.z,.3),name+' '+h.kind+' on a road at '+[x,z])
       assert.ok(!covers({x,z})&&Math.hypot(x,z)>15,name+' too near the furnished building')
       // The vehicles of an open session wait on the lane south of it.
       assert.ok(!(Math.abs(x)<7&&z>9&&z<19),name+' on the parking lane')
     }
   }
   for(const seed of [1,2,3]){
     const m=royale({field:g,seed,count:4,crates:4,doors:[],humans:[{id:'A'}]})
     for(const s of m.state.shops)for(const h of g.houses)assert.ok(!within(h,s,1.2),name+' buy station at a wall')
     let r=seed
     const random=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296),cars=parking(site,g,random,8)
     assert.ok(cars.length>=4,name+' parking '+cars.length)
     for(const p of cars)for(const h of g.houses)assert.ok(!within(h,p,4),name+' parking by a wall')
     for(const p of helipads(level,g,seed,cars,2))for(const h of g.houses)assert.ok(!within(h,p,7),name+' helipad by a wall')
   }
 }
})
