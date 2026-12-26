import test from 'node:test'
import assert from 'node:assert/strict'
import {places,checks,local,geographic,plan,roads} from '../src/geo.js'
import {district} from '../src/district.js'
import {ready,simulation} from '../src/physics.js'
await ready
test('geographic anchors and height controls',()=>{
 assert.equal(places.length,17)
 assert.equal(new Set(places.map(p=>p.name)).size,17)
 assert.ok(Math.abs(checks[0][2]-3088)<=35)
 assert.equal(checks[1][2],0)
 for(const p of places){
   assert.ok(p.heights.length===361&&p.heights.every(h=>Number.isFinite(h)&&h>=0&&h<3200))
   for(const [x,z] of [[-250,250],[0,0],[200,-222]]){
     const [a,b]=local(p,...geographic(p,x,z))
     assert.ok(Math.hypot(a-x,b-z)<1e-6)
   }
 }
 const site=plan(places[0])
 const controls=[[33.89668425,35.5045628],[33.8952519184452,35.5060132270223]]
 site.landmarks.forEach(({x,z},i)=>{
   const [a,b]=local(site.place,...controls[i])
   assert.ok(Math.hypot(x-a,z-b)<.01)
 })
})
test('OSM graph preserves source lines, junctions, motorway and local connectivity',()=>{
 let count=0,ways=0,junctions=0,motorways=0,components=0
 for(const p of places){
   const {segments,graph}=roads(p)
   assert.ok(segments.length>10)
   ways+=p.ways.length
   for(const s of segments){
     assert.ok(s.id>0&&s.a.next.has(s.b)&&s.b.next.has(s.a))
     assert.equal(s.a.grade,s.b.grade)
     if(!s.type)motorways++
     count++
   }
   assert.equal(segments.length,p.ways.reduce((n,w)=>n+(w.length-5)/2,0))
   assert.ok([...graph.values()].some(n=>n.next.size>2))
   const seen=new Set()
   let largest=0
   for(const n of graph.values()){
     if(n.next.size>2)junctions++
     if(seen.has(n))continue
     components++
     const q=new Set([n])
     for(const node of q){seen.add(node);for(const m of node.next)q.add(m)}
     largest=Math.max(largest,q.size)
   }
   assert.ok(largest>=30,p.name)
 }
 assert.ok(motorways>0)
 console.log({ways,count,junctions,motorways,components})
})
test('all district meshes and colliders, continuous tile edges, stair and roof routes',t=>{
 // Canvas drawing is independently exercised by the two browser suites.
 const noop=()=>{}
 globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:(o,k)=>o[k]??noop})})}
 t.after(()=>{delete globalThis.document})
 let total=0,maxTriangles=0,maxSolids=0
 for(let i=0;i<places.length;i++){
   const level=district(i)
   const {site,tiles,solids,lots}=level
   assert.ok(lots.length>0)
   total+=lots.length
   for(const [x,z] of lots)assert.ok(site.clear(x+site.origin.x,z+site.origin.z,10))
   const corners=new Map()
   assert.equal(tiles.length,16)
   for(const {vertices,indices} of tiles){
     assert.ok(vertices.every(Number.isFinite)&&indices.every(j=>3*j<vertices.length))
     for(let k=0;k<vertices.length;k+=3){
       const key=vertices[k]+','+vertices[k+2]
       if(corners.has(key))assert.equal(corners.get(key),vertices[k+1])
       corners.set(key,vertices[k+1])
     }
   }
   assert.equal(corners.size,129*129)
   const sim=simulation(solids,level.bounds,level)
   const go=(x,z,y)=>{
     for(let j=0;j<260;j++){
       const p=sim.position(),dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
       if(d<.045)break
       sim.tick(3*dx/d,3*dz/d,false)
     }
     const p=sim.position()
     assert.ok(Math.hypot(x-p.x,z-p.z)<.08&&Math.abs(p.y-y-.885)<.09,JSON.stringify({i,p,x,z,y}))
   }
   for(let n=0;n<20;n++)sim.tick(0,0,false)
   assert.ok(sim.grounded())
   go(0,4,0);assert.ok(sim.interact());go(0,1.8,0);go(3.8,1.8,0);go(3.8,-7,3.2)
   go(1.4,-7,3.2);assert.ok(sim.interact());go(-1.7,-7,3.2);go(1.4,-7,3.2)
   go(1.4,1.8,6.4);go(-2,1.8,6.4)
   sim.dispose()
   let triangles=0
   level.scene.traverse(obj=>{
     if(!obj.isMesh)return
     assert.ok(obj.geometry.attributes.position.array.every(Number.isFinite))
     triangles+=obj.geometry.index.count/3
     obj.geometry.dispose();obj.material.map?.dispose();obj.material.dispose()
   })
   maxTriangles=Math.max(maxTriangles,triangles)
   maxSolids=Math.max(maxSolids,solids.length)
 }
 console.log({total,maxTriangles,maxSolids})
 assert.ok(maxTriangles<250000&&maxSolids<700)
})
