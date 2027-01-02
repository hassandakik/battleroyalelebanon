import {canvasStub} from './canvas-stub.js'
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
globalThis.document={createElement:canvasStub}
const data=decode(gunzipSync(readFileSync('public/south.bin')))
test('map data covers twelve towns, stays inside Lebanon and matches the district maps',()=>{
 assert.equal(data.spots.length,12);assert.ok(data.ways.length>50000)
 let out=0,n=0
 for(const [,...p] of data.ways)for(let i=0;i<p.length;i+=2){n++;if(!data.inside(p[i],p[i+1]))out++}
 assert.ok(out/n<.002,out+' of '+n)
 for(const [i,t] of data.spots.entries()){
   assert.ok(data.inside(t.x,t.z),t.place.name)
   for(const [x,z] of [[0,0],[120,-90],[-250,250]])assert.ok(Math.abs(data.height(t.x+x,t.z+z)-t.site.base-t.site.ground(x,z))<1e-9)
   assert.equal(placeOf(connected+i),places[towns[i]])
 }
 for(const [a,ok] of [[0,1],[26,1],[27,0],[99,0],[100,1],[111,1],[112,0],[-1,0],[1.5,0]])assert.equal(known(a),!!ok)
})
test('terrain has no steps where a town meets the countryside',()=>{
 for(const t of data.spots)for(let a=-256;a<=256;a+=8)for(const [x,z,u,v] of [[256,a,1,0],[-256,a,-1,0],[a,256,0,1],[a,-256,0,-1]]){
   const step=Math.abs(data.height(t.x+x,t.z+z)-data.height(t.x+x+u*.5,t.z+z+v*.5))
   assert.ok(step<1,t.place.name+' '+step)
 }
})
test('a trip from Sidon to Tyre always has ground, crosses origin shifts and unloads what it leaves',()=>{
 const level=country(data,0),sim=simulation(level.solids,level.bounds,level)
 let shifts=0,cars
 const view=level.viewer(sim,(dx,dz)=>{shifts++;cars.shift(dx,dz)})
 cars=fleet(level,sim,noop)
 const [a,b]=data.spots,at=()=>{const p=sim.position(),o=level.site.where();return {x:p.x+o.x,z:p.z+o.z}}
 view(sim.position())
 for(const door of level.doors)assert.ok(sim.ray({x:door.shape[0],y:door.shape[1],z:door.shape[2]+3},{x:0,y:0,z:-1},4)<4||door.axis==='z')
 let most=0
 for(let s=0;s<=400;s++){
   const o=level.site.where(),x=a.x+(b.x-a.x)*s/400,z=a.z+(b.z-a.z)*s/400+8
   if(!data.inside(x,z))continue
   const y=level.ground(x-o.x,z-o.z)
   sim.teleport({x:x-o.x,y:y+60,z:z-o.z})
   for(let i=0;i<30;i++)most=Math.max(most,view(sim.position()))
   const p=sim.position(),here=level.site.where(),down=sim.ray(p,{x:0,y:-1,z:0},200)
   const floor=p.y-down,want=level.ground(x-here.x,z-here.z)
   assert.ok(floor>want-.6,'no ground at '+s+' '+floor+' '+want)
   assert.ok(Math.hypot(p.x,p.z)<6200)
 }
 assert.ok(shifts>=3);assert.ok(most<70,most+' squares')
 assert.ok(sim.counts().tiles<40);assert.ok(level.solids.length<2500)
 assert.ok(Math.hypot(at().x-b.x,at().z-b.z)<300);assert.equal(level.site.nearest(sim.position()).place.name,'Tyre')
 // The town just reached has its vehicles on its streets.
 assert.ok(cars.cars.filter(v=>Math.hypot(v.x-sim.position().x,v.z-sim.position().z)<120).length>=2)
 sim.reset()
 assert.deepEqual(level.site.where(),{x:a.x,z:a.z})
 view(sim.position());for(let i=0;i<120;i++)sim.tick(0,0,false)
 assert.ok(Math.abs(sim.position().y-.885)<.1)
 sim.dispose()
})
test('the border and walls stop free travel, with the numeric origin far away',()=>{
 const level=country(data,8)
 let p={x:0,z:8}
 for(let i=0;i<4000;i++)p=level.limit({x:p.x,z:p.z+2})
 const o=level.site.where();assert.ok(data.inside(p.x+o.x,p.z+o.z))
})
test('main roads between towns can be driven',()=>{
 // Every trunk or primary point near the network has drivable slope.
 let steep=0,n=0
 for(const [type,...p] of data.ways)if(type<4)for(let i=0;i+3<p.length;i+=2){
   const d=Math.hypot(p[i+2]-p[i],p[i+3]-p[i+1])
   if(d<8)continue
   n++;if(Math.abs(data.height(p[i],p[i+1])-data.height(p[i+2],p[i+3]))/d>.55)steep++
 }
 assert.ok(steep/n<.01,steep+' of '+n)
})
test('big matches finish around every town with vehicles, loot and one winner',()=>{
 for(let i=0;i<12;i++){
   const level=country(data,i).server(),g=field(level.site.ground,level.solids,level.site.base,{half:level.half,size:level.cell,inside:level.inside})
   let s=i+1;const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
   const spots=parking(level.site,g,random,level.vehicles)
   assert.equal(spots.length,24,placeOf(100+i).name)
   for(const p of spots){assert.ok(level.inside(p.x,p.z));assert.ok(!level.solids.some(b=>overlaps(crewed('Truck',p.x,p.y,p.z,p.yaw),b)))}
   const m=royale({field:g,count:40,crates:240,scale:4,size:1+i%4,seed:i+2,humans:[],vehicles:spots.map((p,n)=>crewed(['Car','Bike','Truck'][n%3],p.x,p.y,p.z,p.yaw)),doors:level.doors.map(d=>({...d,open:false}))})
   assert.ok(m.state.loot.length>=240)
   for(const c of m.state.loot)assert.ok(level.inside(c.x,c.z))
   while(m.state.winner===null&&m.state.t<20*800)m.step()
   assert.ok(m.state.winner>=0,placeOf(100+i).name);assert.ok(m.state.t>20*120)
 }
})

test('incomplete terrain, mask and road data fail instead of hanging or silently filling gaps',()=>{
 const raw=gunzipSync(readFileSync('public/south.bin'))
 const begin=4+raw.readUInt32LE(0)
 for(const n of [0,3,begin-1,begin+8,raw.length-1])assert.throws(()=>decode(raw.subarray(0,n)),/Invalid South/)
 const partial=Buffer.from(raw)
 let at=begin
 for(let i=0;i<data.heights.length;i++)while(partial[at++]>=128){}
 assert.throws(()=>decode(partial.subarray(0,at)),/Invalid South/)
 partial.fill(0,at,at+2)
 assert.throws(()=>decode(partial),/Invalid South/)
 assert.throws(()=>decode(Buffer.concat([raw,Buffer.of(0)])),/Invalid South/)
})

test('out-of-town doors retain one interaction point across re-centering and a return trip',t=>{
 const level=country(data,0),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const view=level.viewer(sim)
 const [home,tyre]=data.spots
 const visit=town=>{
   const o=level.site.where(),x=town.x-o.x,z=town.z-o.z+4.3
   sim.teleport({x,y:level.ground(x,z)+.885,z})
   view(sim.position(),'Low')
 }
 visit(home)
 visit(tyre)
 const door=sim.nearby()
 assert.ok(door&&door.axis==='x')
 assert.ok(sim.interact()&&door.open)
 sim.reset()
 view(sim.position(),'Low')
 assert.equal(door.open,false)
 for(const d of level.doors){
   const {x,y,z}=d.mesh.position
   assert.ok(Math.hypot(d.shape[0]-x,d.shape[1]-y,d.shape[2]-z)<.001,'detached door '+d.shape.slice(0,3)+' vs '+[x,y,z])
 }
 visit(tyre)
 assert.ok(sim.nearby()===door)
 const {x,y,z}=door.mesh.position
 const ray=()=>sim.ray({x,y,z:z+1},{x:0,y:0,z:-1},1.5)
 assert.ok(ray()<1)
 assert.ok(sim.interact())
 assert.equal(ray(),Infinity)
 assert.equal(door.mesh.visible,false)
})

test('major road markings retain their spacing across successive segments and shared tiles',()=>{
 const seen=new Set()
 let repeats=0,checked=0
 for(let i=-1;i<=235;i++)for(let j=-1;j<=229;j++){
   for(const id of data.roadIds(i,j)){
     if(seen.has(id))repeats++
     seen.add(id)
   }
 }
 let id=0
 for(const way of data.ways){
   let length=0
   for(let i=1;i+2<way.length;i+=2,id++){
     assert.ok(seen.has(id))
     if(way[0]<=4){
       assert.ok(Math.abs(data.dashOffset(id)-length%7)<=1/64)
       length+=Math.hypot(way[i+2]-way[i],way[i+3]-way[i+1])
       checked++
     }
   }
   id++
 }
 assert.ok(repeats>0&&checked>1000)
})

test('connected town road centres stay clear of large ground-level building footprints',()=>{
 const national=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
 for(const network of [data,national]){
   let checked=0
   for(const [id,town] of network.spots.entries()){
     const {site,solids}=country(network,id,false)
     const ground=site.ground
     const walls=solids.filter(([x,y,z,w,h,d,,roof])=>!roof&&w>4&&h>4&&d>4&&y-h/2<ground(x,z)+.3)
     for(const {a,b} of site.segments){
       const steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/4)
       for(let k=0;k<steps;k++){
         const x=a.x+(b.x-a.x)*(k+.5)/steps,z=a.z+(b.z-a.z)*(k+.5)/steps
         if(Math.max(Math.abs(x),Math.abs(z))>256)continue
         assert.ok(!walls.some(([cx,,cz,w,,d])=>Math.abs(x-cx)<w/2&&Math.abs(z-cz)<d/2),
           town.place.name+' has a painted road centre inside a wall at '+x+', '+z)
         checked++
       }
     }
   }
   console.log({towns:network.spots.length,checked})
   assert.ok(checked>1000)
 }
})
