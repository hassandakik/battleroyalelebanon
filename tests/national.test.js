import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {ready,simulation} from '../src/physics.js'
import {decode,country,towns,connected,known,placeOf} from '../src/region.js'
import {places} from '../src/geo.js'
import {field} from '../src/field.js'
import {royale} from '../src/royale.js'
import {parking} from '../src/parking.js'
import {crewed,fleet} from '../src/fleet.js'
import {overlaps} from '../src/motor.js'
await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
import {known as accepted} from '../server/district-host.js'
const raw=gunzipSync(readFileSync('public/lebanon.bin'))
const data=decode(raw,true)
test('national coordinates, elevation, area validation and tile index',()=>{
 assert.equal(data.spots.length,27)
 assert.throws(()=>decode(raw))
 assert.throws(()=>decode(raw.subarray(0,-1),true))
 for(const id of [199,200,226,227,201.5]){
   assert.equal(known(id),[200,226].includes(id))
   assert.equal(accepted(id),known(id))
 }
 const {north,west,mx,mz}=data.head
 assert.ok(Math.abs(data.height((36.11513-west)*mx,(north-34.30128)*mz)-3088)<35)
 for(const [i,t] of data.spots.entries()){
   assert.equal(placeOf(200+i),places[i])
   assert.ok(data.inside(t.x,t.z))
   const roads=[]
   for(let x=-2;x<=2;x++)for(let z=-2;z<=2;z++)roads.push(...data.roads(Math.floor(t.x/256)+x,Math.floor(t.z/256)+z))
   assert.ok(roads.some(s=>Math.hypot(s.a.x-t.x,s.a.z-t.z)<500),places[i].name)
 }
})
test('national matches finish around every town with vehicles, loot and one winner',()=>{
 for(let i=0;i<27;i++){
   console.log(i,places[i].name)
   const level=country(data,i).server(),g=field(level.site.ground,level.solids,level.site.base,{half:level.half,size:level.cell,inside:level.inside})
   let s=i+1;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
   const spots=parking(level.site,g,random,level.vehicles)
   assert.equal(spots.length,24,placeOf(200+i).name)
   for(const p of spots){assert.ok(level.inside(p.x,p.z));assert.ok(!level.solids.some(b=>overlaps(crewed('Truck',p.x,p.y,p.z,p.yaw),b)))}
   const m=royale({field:g,count:40,crates:240,scale:4,size:1+i%4,seed:i+2,humans:[],vehicles:spots.map((p,n)=>crewed(['Car','Bike','Truck'][n%3],p.x,p.y,p.z,p.yaw)),doors:level.doors.map(d=>({...d,open:false}))})
   assert.ok(m.state.loot.length>=240)
   for(const c of m.state.loot)assert.ok(level.inside(c.x,c.z))
   while(m.state.winner===null&&m.state.t<20*800)m.step()
   assert.ok(m.state.winner>=0,placeOf(200+i).name);assert.ok(m.state.t>20*120)
 }
})

test('terrain has no steps where a town meets the countryside',()=>{
 for(const t of data.spots)for(let a=-256;a<=256;a+=8)for(const [x,z,u,v] of [[256,a,1,0],[-256,a,-1,0],[a,256,0,1],[a,-256,0,-1]]){
   const step=Math.abs(data.height(t.x+x,t.z+z)-data.height(t.x+x+u*.5,t.z+z+v*.5))
   assert.ok(step<1,t.place.name+' '+step)
 }
})
test('national travel streams ground across distant towns, then returns home',t=>{
 const level=country(data,8),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 let shifts=0,peak=0,cars
 const view=level.viewer(sim,(dx,dz)=>{shifts++;cars.shift(dx,dz)})
 cars=fleet(level,sim,noop)
 for(const i of [8,14,12,11,0,9,10,23,10,9,0,11,12,14,8]){
   const town=data.spots[i],o=level.site.where()
   const x=town.x-o.x,z=town.z-o.z+8
   sim.teleport({x,y:level.ground(x,z)+50,z})
   const revision=level.roof.coverRevision
   for(let j=0;j<90;j++)peak=Math.max(peak,view(sim.position(),'Low'))
   assert.ok(level.roof.coverRevision>revision,'streamed covers must invalidate rainfall')
   assert.equal(level.roof.origin,level.site.where(),'rain must share the live absolute origin')
   const settled=level.roof.coverRevision
   view(sim.position(),'Low')
   assert.equal(level.roof.coverRevision,settled,'stationary streamed cover must stay cached')
   const p=sim.position(),floor=p.y-sim.ray(p,{x:0,y:-1,z:0},120)
   assert.ok(floor>level.ground(p.x,p.z)-.6,town.place.name)
   assert.equal(level.site.nearest(p).place.name,town.place.name)
   assert.ok(sim.counts().tiles<40)
   if(i===14){
     const revision=level.roof.coverRevision
     level.recenter()
     assert.ok(level.roof.coverRevision>revision,'recenter must invalidate rainfall')
     const settled=level.roof.coverRevision
     level.recenter()
     assert.equal(level.roof.coverRevision,settled,'no-op recenter must stay cached')
   }
 }
 console.log({peak,shifts,doors:level.doors.length})
 assert.ok(peak<70&&shifts>=10)
})
test('coastline reaches Tyre and Naqoura on both connected grids',()=>{
 const south=decode(gunzipSync(readFileSync('public/south.bin')))
 assert.equal(south.coastEnd,56000)
 for(const region of [south,data]){
   for(const id of [9,10,23]){
     const t=region.spots.find(t=>t.place.name===places[id].name)
     assert.ok(region.offshore(0,t.z),places[id].name)
     assert.equal(region.offshore(t.x,t.z),false)
   }
   assert.equal(region.offshore(0,region.coastEnd+1),false)
 }
 assert.ok(Math.abs((data.head.north-data.coastEnd/data.head.mz)-(south.head.north-south.coastEnd/south.head.mz))<1e-8)
})
