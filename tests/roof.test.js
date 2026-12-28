import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {ready,simulation} from '../src/physics.js'
import {district} from '../src/district.js'
import {country,decode} from '../src/region.js'
import {glide} from '../src/drill.js'
import {chase} from '../src/actor.js'
import {scenery,hipRoof,roofBox,roofTank} from '../src/scenery.js'
import {field,withinField} from '../src/field.js'
import {coverMap} from '../src/climate.js'
import {overlaps,vehicle} from '../src/motor.js'
await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
const down={x:0,y:-1,z:0}

function roofRoute(level,server,point,offsets=[[0,0],[1.05,.28],[-2,1],[1,-2],[-1,-1]]){
 const sim=simulation(level.solids,level.bounds,level)
 const peer=server&&simulation(server.solids,server.bounds,server)
 try{
   const {x,z}=point,y=level.site.ground(x,z)+50
   if(level.viewer){
     const view=level.viewer(sim)
     sim.teleport({x,y,z})
     for(let n=0;n<60;n++)view({x,y,z},'Low')
     peer.stream(new Set(server.tiles),{x,y,z})
   }
   level.scene.updateMatrixWorld(true)
   const ray=new T.Raycaster(),eye=new T.PerspectiveCamera()
   const follow=chase([],sim.cameraSweep)
   const group=level.solids.find(b=>b[7]?.some(([u,,t])=>Math.hypot(b[0]+u-x,b[2]+t-z)<.01))
   for(const [dx,dz] of offsets){
     const at={x:x+dx,y,z:z+dz}
     ray.set(new T.Vector3(at.x,y,at.z),new T.Vector3(0,-1,0))
     const drawn=ray.intersectObjects(level.scene.children,true)[0]
     assert.ok(drawn,'roof geometry missing')
     const surface=y-drawn.distance
     const collision=y-sim.ray(at,down,100)
     assert.ok(surface-level.site.ground(at.x,at.z)>3,'not a rooftop')
     assert.ok(Math.abs(collision-surface)<.002,JSON.stringify({at,collision,surface}))
     if(peer)assert.ok(Math.abs(y-peer.ray(at,down,100)-surface)<.002,'server roof differs')
     for(const s of [sim,...peer?[peer]:[]]){
       s.teleport({...at,y:surface+12})
       const flags={chute:true},command={a:0,b:0,yaw:0,jump:false}
       let landed=false,ticks=0
       while(!landed&&ticks++<200){
         landed=glide(s,level.site.ground,1000,level.inside,command,flags)
         assert.ok(s.free(s.position()),'capsule pierced roof')
       }
       assert.ok(landed,'drop stalled above roof')
       const p=s.position()
       assert.ok(p.y>=surface+.87&&p.y<surface+1.05,JSON.stringify({p,surface}))
       for(let j=0;j<30;j++)s.tick(0,0,false)
       assert.ok(s.free(s.position())&&s.grounded(),'unsafe contact after touchdown')
     }
     eye.position.copy(sim.position());eye.position.y+=.68
     eye.rotation.set(-.19,Math.PI,0,'YXZ')
     follow(eye,1/60)
     ray.set(new T.Vector3(eye.position.x,y,eye.position.z),new T.Vector3(0,-1,0))
     const under=ray.intersectObjects(level.scene.children,true)[0]
     assert.ok(under&&eye.position.y>y-under.distance+.16,JSON.stringify({eye:eye.position.toArray(),under:y-under?.distance}))
   }
   assert.ok(group&&group[7].length>=1)
   if(peer){
     const {half,cell,inside}=server,options={half,size:cell,inside}
     const grid=field(server.site.ground,server.solids,server.site.base,options)
     const before=field(server.site.ground,server.solids.flatMap(b=>b[7]?[b.slice(0,7).concat([b[7].filter(p=>p[7])])]:[b]),server.site.base,options)
     assert.deepEqual(grid.open,before.open,'overhead roof pieces must not change ground routes')
     const original=sim.ray({x,y,z},down,100)
     sim.shift(256,-256)
     assert.ok(Math.abs(original-sim.ray({x:x-256,y,z:z+256},down,100))<.002)
   }
 }finally{sim.dispose();peer?.dispose()}
}
test('Baalbek district pitched roof agrees with actual rendered surface and safe touchdown',()=>{
 const level=district(12)
 const [x,z]=level.lots.find(([x,z])=>Math.abs(x)<170&&Math.abs(z)<170)
 roofRoute(level,null,{x,z})
})
test('Baalbek countryside roof is solid in streamed client and authoritative server',()=>{
 roofRoute(country(data,12),country(data,12).server(),{x:15.67903718422167,z:-389.92272950615734})
})


test('separate roofs are one collision group but do not create a wall or rain cover between houses',t=>{
 const kit={solids:[],add(g){g.dispose()}}
 hipRoof(kit,10,5,10,12);hipRoof(kit,40,5,10,12)
 assert.equal(kit.solids.length,1)
 const group=kit.solids[0]
 assert.equal(group[7].length,2)
 assert.ok(withinField(group,40),'group centre can be outside while a roof is inside the field')
 assert.equal(withinField([48,5,48,1,1,1],40),false)
 const sim=simulation(kit.solids)
 t.after(()=>sim.dispose())
 assert.equal(sim.counts().colliders,2) // one capsule + one roof collider
 assert.equal(sim.ray({x:25,y:10,z:10},down,20),Infinity)
 assert.ok(Math.abs(sim.ray({x:10,y:10,z:10},down,20)-3.7)<.001)
 const cover=coverMap(kit.solids,25,10,-10)
 assert.ok(Math.abs(cover(10,10)-6.3)<.001)
 assert.ok(cover(13,10)<5.3&&cover(13,10)>5)
 assert.equal(cover(25,10),-10)
 assert.equal(overlaps(vehicle('Car',25,4,10),group),false)
 assert.equal(overlaps(vehicle('Car',10,4,10),group),true)
})


test('flat district roof trim, service room and water tank agree with visible surfaces',()=>{
 const level=district(0)
 const [x,z]=level.lots.find(([x,z])=>Math.abs(x)<150&&Math.abs(z)<150)
 roofRoute(level,null,{x,z},[[2,0],[-2,0],[0,3],[3,-3],[-3.8,3.5]])
})
test('flat national roof and tank match the streamed client and authoritative room',()=>{
 roofRoute(country(data,8),country(data,8).server(),{x:384.38634472270496,z:-73.84223560476676},[[-2,0],[-1.58,-.74],[2,0],[0,3],[3,-3]])
})

test('bot sight and rain cover follow roof fixtures without blocking the gaps',t=>{
 const scene=new T.Scene(),kit=scenery(scene)
 hipRoof(kit,10,5,10,12)
 roofBox(kit,24,5,10,3,1.86,3,0)
 roofTank(kit,40,5,10,0)
 kit.finish();scene.updateMatrixWorld(true)
 t.after(()=>scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose()}))
 assert.equal(kit.solids.length,1)
 const sim=simulation(kit.solids),grid=field(()=>0,kit.solids,100,{half:48,size:3,home:false})
 t.after(()=>sim.dispose())
 assert.equal(sim.counts().colliders,2)
 const cover=coverMap(kit.solids,25,10,-10)
 assert.ok(Math.abs(cover(24,10)-5.93)<.001)
 assert.ok(Math.abs(cover(40,10)-5.81)<.001)
 assert.equal(cover(41.11,11.11),-10,'no rain shelter at a tank corner')
 const cases=[
   [[10,5,0],[10,5,20],false], // pitched roof
   [[16,6,0],[16,6,20],true], // under the AABB top, outside the slope
   [[24,5,0],[24,5,20],false],
   [[40,5,0],[40,5,20],false],
   [[38.95,5,11.05],[39.01,5,11.05],true], // outside the cylinder polygon
   [[34,5,0],[34,5,20],true],
   [[20,7,10],[44,7,10],true]
 ]
 const ray=new T.Raycaster()
 function compareRay(a,dir,len){
   ray.set(new T.Vector3(a.x,a.y,a.z),new T.Vector3(dir.x,dir.y,dir.z))
   ray.far=len
   const visible=ray.intersectObjects(scene.children,true)[0]?.distance??Infinity
   const physical=sim.ray(a,dir,len)
   assert.ok(visible===physical||Math.abs(visible-physical)<.002,JSON.stringify({a,dir,visible,physical}))
   return physical
 }
 const p=([x,y,z])=>({x,y,z})
 for(const [start,end,clear] of cases){
   const a=p(start),b=p(end),len=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
   const dir={x:(b.x-a.x)/len,y:(b.y-a.y)/len,z:(b.z-a.z)/len}
   assert.equal(compareRay(a,dir,len)>=len,clear,JSON.stringify({a,b}))
   assert.equal(grid.sight(a,b),clear,JSON.stringify({a,b}))
   assert.equal(grid.sight(b,a),clear)
 }
 // All ten tank sides and the corner directions use the actual painted
 // cylinder, not a circular or rectangular approximation.
 for(let i=0;i<20;i++){
   const a=i*Math.PI/10,x=Math.sin(a),z=Math.cos(a)
   assert.ok(compareRay({x:40+3*x,y:5,z:10+3*z},{x:-x,y:0,z:-z},4)>1.8)
 }
 // Deterministic varied rays compare the shared geometric shapes with
 // Rapier, including diagonal views across the empty parts of the group.
 let seed=379
 const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<240;i++){
   const a={x:rnd()*46,y:3+rnd()*4,z:0},b={x:rnd()*46,y:3+rnd()*4,z:20}
   const len=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)
   const dir={x:(b.x-a.x)/len,y:(b.y-a.y)/len,z:(b.z-a.z)/len}
   assert.equal(grid.sight(a,b),compareRay(a,dir,len)>=len,JSON.stringify({a,b}))

 }
})
