import assert from 'node:assert/strict'
import test from 'node:test'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import * as T from 'three/webgpu'
import {ready,simulation} from '../src/physics.js'
import {district} from '../src/district.js'
import {prepare,windowAt} from '../src/stream.js'
import {country,decode} from '../src/region.js'
import {coverMap} from '../src/climate.js'
import {field} from '../src/field.js'

await ready
const noop=()=>{}
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
const down={x:0,y:-1,z:0}
function match(level,sim,p,dir,len,expected,peer){
 const ray=new T.Raycaster(new T.Vector3(p.x,p.y,p.z),new T.Vector3(dir.x,dir.y,dir.z),0,len)
 const visible=ray.intersectObjects(level.scene.children,true)[0]?.distance??Infinity
 const solid=sim.ray(p,dir,len)
 const near=(a,b)=>a===b||Math.abs(a-b)<.003
 assert.ok(near(visible,expected),JSON.stringify({p,visible,expected}))
 assert.ok(near(solid,visible),JSON.stringify({p,solid,visible}))
 if(peer)assert.ok(near(peer.ray(p,dir,len),visible),'authoritative facade differs')
}

for(const area of [0,1])test('corridor roof cap and ledges match the painted geometry from district '+area,t=>{
 const level=prepare(district(area),area),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 // The strip's 12 x 11 metre buildings have a separate cap and ledges.
 const ox=level.site.route.ox
 const [x,cy,z,,h]=level.solids.find(b=>b[3]===12&&b[5]===11&&b[4]>=22&&Math.abs(b[0]-ox)>260)
 const y=cy+h/2,ground=y-(h-12)
 sim.stream(new Set(windowAt(level.tiles,{x,z})),{x,z})
 level.scene.updateMatrixWorld(true)
 for(const dx of [0,6.25,-6.25])
   match(level,sim,{x:x+dx,y:y+5,z},down,8,4.775)
 for(const s of [-1,1]){
   // Face the first projecting ledge, and then a real empty gap between floors.
   const p={x,y:ground+1.17,z:z+s*8},dir={x:0,y:0,z:-s}
   match(level,sim,p,dir,3,1.5)
   match(level,sim,{...p,y:p.y+.4},dir,2,Infinity)
 }
 // Land on the cap, not inside its visible top.
 sim.teleport({x,y:y+4,z});for(let i=0;i<180;i++)sim.tick(0,0,false)
 assert.ok(sim.grounded()&&sim.free(sim.position()))
 assert.ok(Math.abs(sim.position().y-y-.225-.885)<.045)
 const cover=coverMap(level.solids,x,z,-Infinity)
 assert.ok(Math.abs(cover(x+6.25,z)-y-.225)<.003)
})

test('district balcony slab and rail block contact without filling the gap above',t=>{
 const level=district(0),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const [x,z]=level.lots.find(([x,z])=>Math.hypot(x,z)<100&&Math.abs(z)>30)
 const side=z<0?1:-1,y=level.site.ground(x,z)
 level.scene.updateMatrixWorld(true)
 const dir={x:0,y:0,z:-side}
 const slab={x,y:y+.12+3.25,z:z+side*8}
 match(level,sim,slab,dir,3,1.685)
 const rail={x,y:y+.61+3.25,z:z+side*8}
 match(level,sim,rail,dir,3,1.67)
 match(level,sim,{...rail,y:rail.y+.6},dir,2,Infinity)
 // A capsule can stand on the second-floor balcony and the rail prevents
 // walking straight through the facade. The adjacent floor remains open.
 const floor=y+3.25+.12+.115
 sim.teleport({x,y:floor+1.2,z:z+side*5.7})
 for(let i=0;i<90;i++)sim.tick(0,0,false)
 assert.ok(sim.grounded()&&sim.free(sim.position()))
 assert.ok(Math.abs(sim.position().y-floor-.885)<.045)
 for(let i=0;i<60;i++)sim.tick(0,3*side,false)
 assert.ok(sim.grounded()&&sim.free(sim.position()))
 assert.ok(Math.abs(sim.position().z-z)<6)
 const grid=field(level.site.ground,level.solids,level.site.base,{half:216,size:3})
 const before=field(level.site.ground,level.solids.filter(b=>!b[7]),level.site.base,{half:216,size:3})
 // A steep Downtown street exposes a first-floor slab at standing
 // height. Route around the real obstruction, not the whole roof group.
 const at={x:4.5,z:58.5}
 assert.ok(before.walkable(at.x,at.z)&&!grid.walkable(at.x,at.z))
 assert.ok(!sim.free({...at,y:grid.ground(at.x,at.z)+1.15}))
 assert.ok(grid.open.length>10000&&grid.open.every(k=>before.walkable(grid.center(k).x,grid.center(k).z)))
})

test('national countryside facade ledge is solid on client and server',t=>{
 const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)
 const level=country(data,8),server=country(data,8).server()
 const sim=simulation(level.solids,level.bounds,level),peer=simulation(server.solids,server.bounds,server)
 t.after(()=>{sim.dispose();peer.dispose()})
 const x=384.38634472270496,z=-73.84223560476676
 const y=level.site.ground(x,z)
 const view=level.viewer(sim)
 sim.teleport({x,y:y+30,z})
 for(let i=0;i<60;i++)view(sim.position(),'Low')
 peer.stream(new Set(server.tiles),{x,z})
 level.scene.updateMatrixWorld(true)
 const [,,,,h]=server.solids.find(b=>Math.hypot(b[0]-x,b[2]-z)<.01&&b[5]===10)
 assert.ok(h>=14.5)
 for(const s of [-1,1]){
   const p={x,y:y+.6+3.25,z:z+s*8},dir={x:0,y:0,z:-s}
   match(level,sim,p,dir,3,1.85,peer)
   match(level,sim,{...p,y:p.y+1},dir,2,Infinity,peer)
 }
 // Above the highest protruding ledge, the capsule can land with the
 // same clearance on the streamed client and authoritative world.
 const floor=y+(h-8)-3.25+.6+.45
 const p={x,y:floor+2.5,z:z+5.7}
 for(const s of [sim,peer])s.teleport(p)
 for(let i=0;i<120;i++){
   sim.tick(0,0,false);peer.tick(0,0,false)
   const a=sim.position(),b=peer.position()
   assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.003)
 }
 assert.ok(sim.grounded()&&peer.grounded()&&sim.free(sim.position())&&peer.free(peer.position()))
 assert.ok(Math.abs(sim.position().y-floor-.885)<.045)
})
