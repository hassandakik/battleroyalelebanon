import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {country,decode} from '../src/region.js'
import {ready,simulation} from '../src/physics.js'
await ready
const data=decode(gunzipSync(readFileSync('public/south.bin')))
test('South skips hidden ground and shares shading across independently streamed borders',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>delete globalThis.document)
 const level=country(data,0),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const stream=level.viewer(sim)
 for(const tier of ['High','Low']){
   let matches=0,empty=0,peak=0
   for(const p of [sim.position(),{x:1100,z:730},{x:1200,z:960}]){
     for(let i=0;i<70;i++)stream(p,tier)
     const edges=new Map()
     level.scene.traverse(o=>{
       if(!o.isMesh||o.geometry.attributes.position.count!==65*65||!level.roof.grounds.has(o.material))return
       const {index,attributes:{position,normal,uv}}=o.geometry
       if(!index.count)empty++
       const faces=index.array,expected=[]
       for(let v=0;v<=64;v++)for(let u=0;u<=64;u++){
         const k=v*65+u
         assert.equal(uv.getX(k),u/64)
         assert.equal(uv.getY(k),1-v/64)
         if(u===64||v===64)continue
         const x=4*u+2+o.parent.position.x+data.spots[0].x,z=4*v+2+o.parent.position.z+data.spots[0].z
         if(data.spots.some(t=>Math.abs(t.x-x)<256&&Math.abs(t.z-z)<256))continue
         expected.push(k,k+65,k+1,k+65,k+66,k+1)
       }
       const used=new Set(faces)
       if(faces.length!==expected.length){
         assert.equal(tier,'Low')
         assert.equal(expected.length,24576,'cutout must remain exact')
         assert.ok(faces.length<expected.length)
         // Unlike coarse and full patches still use every shared edge vertex.
         for(let k=0;k<4225;k++)if(k%65===0||k%65===64||k<65||k>=4160)assert.ok(used.has(k))
       }else assert.deepEqual(Array.from(faces),expected)
       for(const k of used){
         const x=position.getX(k),z=position.getZ(k)
         if(x&&x!==256&&z&&z!==256)continue
         const key=[x+o.parent.position.x,z+o.parent.position.z].join(',')
         const v=[normal.getX(k),normal.getY(k),normal.getZ(k)]
         assert.ok(Math.abs(Math.hypot(...v)-1)<1e-6&&v[1]>0)
         if(edges.has(key)){
           const other=edges.get(key)
           matches++
           peak=Math.max(peak,Math.hypot(...v.map((n,j)=>n-other[j])))
         }else edges.set(key,v)
       }
     })
   }
   console.log(tier,{matches,empty,peak})
   assert.ok(matches>500)
   assert.equal(peak,0)
   assert.equal(empty,0)
 }
})

test('coast rendering and Rapier share one tapered seabed and leave walkable ground untouched',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>delete globalThis.document)
 const level=country(data,0),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const tiles=new Set()
 const stream=level.viewer({...sim,stream(batch,p){
   for(const tile of batch)if(tile.i!=null)tiles.add(tile)
   sim.stream(batch,p)
 }})
 for(let n=0;n<90;n++)stream({x:-990,z:730},'Low')
 let wet=0,dry=0,physics=0,seams=0,lowered=0
 const boundary=new Map()
 const {x,z,site}=data.spots[0]
 // Boats float and people wade where the picture shows water, so the
 // collision mesh is the drawn buffer. Land inside the border, and dry
 // ground beyond it away from the sea, keeps the height map exactly.
 const drawn=new Set()
 level.scene.traverse(o=>{if(o.isMesh&&o.geometry.attributes.position)drawn.add(o.geometry.attributes.position.array)})
 for(const tile of tiles){
   const v=tile.vertices
   assert.ok(drawn.has(v),'collision and drawing share the buffer')
   for(let k=0;k<v.length;k+=3){
     const a=tile.ox+v[k],b=tile.oz+v[k+2],h=Math.fround(level.ground(a,b))
     if(level.inside(a,b)||h+site.base>.001&&!data.offshore(a+x,b+z))assert.equal(v[k+1],h)
     else{assert.ok(v[k+1]<=h);if(v[k+1]<h)lowered++}
     physics++
   }
 }
 level.scene.traverse(o=>{
   if(!o.isMesh||!level.roof.grounds.has(o.material)||o.geometry.attributes.position.count!==4225)return
   const v=o.geometry.attributes.position
   for(let k=0;k<v.count;k++){
     const a=o.parent.position.x+v.getX(k),b=o.parent.position.z+v.getZ(k)
     const h=Math.fround(level.ground(a,b)),y=v.getY(k)
     if(level.inside(a,b)||h+site.base>.001){
       assert.equal(y,h)
       dry++
     }else if(y<h){
       assert.equal(y,Math.fround(-site.base-data.depth(a+x,b+z)))
       wet++
     }
     if(k%65===0||k%65===64||k<65||k>=4160){
       const key=a+','+b
       if(boundary.has(key)){assert.equal(y,boundary.get(key));seams++}
       boundary.set(key,y)
     }
   }
 })
 console.log({wet,dry,physics,seams,lowered})
 assert.ok(wet>1000&&dry>1000&&physics>1000&&seams>500&&lowered>1000)
})

for(const [town,x,z] of [[1,-760,56],[8,-828,32]]){
 const home=data.spots[town]
 test(home.place.name+' keeps coastal normals continuous and preserves raised playable land',t=>{
   globalThis.document={createElement:canvasStub}
   t.after(()=>delete globalThis.document)
   const level=country(data,town),sim=simulation(level.solids,level.bounds,level)
   t.after(()=>sim.dispose())
   const tiles=new Set(),edges=new Map()
   const stream=level.viewer({...sim,stream(batch,p){
     for(const tile of batch)if(tile.i!=null)tiles.add(tile)
     sim.stream(batch,p)
   }})
   for(let i=0;i<90;i++)stream({x,z},'Low')
   let physics=0,land=0,submerged=0,joins=0
   // Collision keeps raised playable land and follows the drawn seabed beyond it.
   for(const tile of tiles){
     const v=tile.vertices
     for(let i=0;i<v.length;i+=3){
       const a=tile.ox+v[i],b=tile.oz+v[i+2],h=Math.fround(level.ground(a,b))
       if(level.inside(a,b))assert.equal(v[i+1],h)
       else assert.ok(v[i+1]<=h)
       physics++
     }
   }
   level.scene.traverse(o=>{
     if(!o.isMesh||o.geometry.attributes.position.count!==4225||!level.roof.grounds.has(o.material))return
     const {position:v,normal:n}=o.geometry.attributes
     for(let k=0;k<v.count;k++){
       const a=v.getX(k)+o.parent.position.x,b=v.getZ(k)+o.parent.position.z
       const h=Math.fround(level.ground(a,b)),y=v.getY(k)
       if(level.inside(a,b)){
         assert.equal(y,h)
         land++
       }else if(h+home.site.base>1&&y+home.site.base<-1){
         assert.ok(data.offshore(a+home.x,b+home.z))
         submerged++
       }
       if(k%65===0||k%65===64||k<65||k>=4160){
         const key=a+','+b,values=[y,n.getX(k),n.getY(k),n.getZ(k)]
         if(edges.has(key)){assert.deepEqual(values,edges.get(key));joins++}
         edges.set(key,values)
       }
     }
   })
   console.log(home.place.name,{physics,land,submerged,joins})
   assert.ok(physics>10000&&land>5000&&submerged>5000&&joins>500)
 })
}

test('district ground normals agree inside towns and at countryside joins after recentering',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>delete globalThis.document)
 const level=country(data,0),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const stream=level.viewer(sim)
 for(const town of [data.spots[0],data.spots[8]]){
   const before={...level.site.where()},x=town.x-before.x+235,z=town.z-before.z+180
   sim.teleport({x,z,y:level.ground(x,z)+2})
   for(let i=0;i<70;i++)stream(sim.position(),'High')
   const origin=level.site.where()
   if(town!==data.spots[0])assert.notDeepEqual(origin,before)
   const samples=new Map(),stats={district:{matches:0,peak:0},join:{matches:0,peak:0}}
   level.scene.traverse(mesh=>{
     if(!mesh.isMesh||!level.roof.grounds.has(mesh.material))return
     const {position,normal}=mesh.geometry.attributes
     const district=position.count===33*33,stride=33
     const offset=district?mesh.position:mesh.parent.position
     for(const k of new Set(mesh.geometry.index.array)){
       const x=position.getX(k)+offset.x+origin.x-town.x,z=position.getZ(k)+offset.z+origin.z-town.z
       const boundary=Math.max(Math.abs(x),Math.abs(z))
       if(boundary>256||boundary<16)continue
       if(district&&k%stride!==0&&k%stride!==stride-1&&k>=stride&&k<stride*(stride-1))continue
       const normalAt=[normal.getX(k),normal.getY(k),normal.getZ(k)]
       const key=x+','+z,previous=samples.get(key)
       if(!previous)samples.set(key,{district,normal:normalAt})
       else if(district||previous.district){
         const s=district===previous.district?stats.district:stats.join
         s.matches++
         s.peak=Math.max(s.peak,Math.hypot(...normalAt.map((v,j)=>v-previous.normal[j])))
       }
     }
   })
   console.log(town.place.name,stats)
   for(const s of Object.values(stats)){
     assert.ok(s.matches>100)
     assert.equal(s.peak,0)
   }
 }
})
