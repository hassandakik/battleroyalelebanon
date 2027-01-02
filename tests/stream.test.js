import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {scenery,tree} from '../src/scenery.js'
import {district} from '../src/district.js'
import {routeData,prepare,streamer,windowAt} from '../src/stream.js'
import {ready,simulation} from '../src/physics.js'
import {vehicle,seat,drive} from '../src/motor.js'
import {tiles,districtExposure,bakeGroundExposure,groundExposureTexture} from '../src/land.js'
import {places,plan} from '../src/geo.js'
await ready
test('adjoining east and west edges share heights and stable local origins',()=>{
 const a=routeData(0),b=routeData(1)
 for(const [i,t] of a.tiles.entries()){
   const u=b.tiles[i]
   for(let k=0;k<t.vertices.length;k+=3){
     for(let j=0;j<3;j++)assert.ok(Math.abs(t.vertices[k+j]-u.vertices[k+j]-a.offset[j])<.0003)
   }
 }
 for(const p of [a,b]){
   const [x,y,z]=p.offset
   assert.ok(Math.abs(p.ground(x,z)-y)<.001)
   const keys=new Map()
   for(const t of p.tiles){
     for(let k=0;k<t.vertices.length;k+=3){
       const key=t.vertices[k]+','+t.vertices[k+2]
       if(keys.has(key))assert.equal(t.vertices[k+1],keys.get(key))
       keys.set(key,t.vertices[k+1])
     }
   }
   assert.equal(keys.size,417*129)
   for(let row=0;row<=128;row++){
     const east=p.tiles[Math.min(3,Math.floor(row/32))]
     const line=(row===128?32:row%32)*99
     assert.ok(Math.abs(east.vertices[line+1]-p.ground(p.ox-256,p.oz-256+4*row))<.0001)
     const west=p.tiles[48+Math.min(3,Math.floor(row/32))]
     assert.ok(Math.abs(west.vertices[line+97]-p.ground(p.ox-256-(Math.abs(x)-512),p.oz-256+4*row+Math.abs(z)))<.0001)
   }
 }
})
test('all local district windows include the player tile within budget',()=>{
 for(const place of places){
   const all=tiles(plan(place).ground)
   for(const t of all){t.x=t.vertices[1632];t.z=t.vertices[1634]}
   for(let x=-222;x<223;x+=14)for(let z=-222;z<223;z+=14){
     const selected=windowAt(all,{x,z})
     assert.ok(selected.length<=24&&selected.some(t=>Math.abs(t.x-x)<=64&&Math.abs(t.z-z)<=64))
   }
 }
})
test('streaming round trips retire colliders and dispose terrain without seam holes',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>{delete globalThis.document})
 const level=prepare(district(0),0)
 const sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const update=streamer(level,sim),route=level.site.route
 const [dx,,dz]=route.offset
 update({x:0,z:0})
 for(let j=0;j<130;j++)sim.tick(0,-3,false)
 const door=sim.nearby()
 assert.ok(door&&sim.interact()&&door.open)
 const before=sim.position()
 let high=0,retired=0,start
 for(let trip=0;trip<4;trip++){
   for(let j=0;j<=240;j++){
     const a=trip%2?1-j/240:j/240,p={x:dx*a,z:dz*a}
     const count=update(p)
     high=Math.max(high,count)
     for(const tile of level.tiles)if(tile.mesh&&!tile.mesh.userData.watched){
       tile.mesh.userData.watched=true
       tile.mesh.geometry.addEventListener('dispose',()=>retired++)
     }
     const summary=sim.counts()
     assert.equal(summary.tiles,count)
     assert.equal(summary.colliders,count+summary.props+level.doors.length+1)
     assert.equal(level.tiles.filter(t=>t.mesh).length,count)
     const h=route.ground(p.x,p.z)
     assert.ok(Number.isFinite(sim.ray({...p,y:h+80},{x:0,y:-1,z:0},160)))
     if(a===0){
       start??=summary
       assert.deepEqual(summary,start)
     }
   }
 }
 assert.deepEqual(sim.position(),before)
 assert.ok(door.open&&!door.mesh.visible)
 sim.reset();assert.ok(!door.open&&door.mesh.visible)
 console.log({high,retired,start})
 assert.ok(high<=24&&retired>200)
})
test('vehicle and pedestrian cross streamed tile edges on real relief',t=>{
 const path=routeData(0),sim=simulation([],null,{streaming:true})
 t.after(()=>sim.dispose())
 const v=vehicle('Car',-300,0,5,Math.PI/2)
 seat(v,0)
 let previous=0
 function ground(x,z){
   sim.stream(new Set(windowAt(path.tiles,{x,z})),{x,z})
   const y=path.ground(x,z)+10
   const hit=sim.ray({x,y,z},{x:0,y:-1,z:0},25)
   assert.ok(Number.isFinite(hit)&&Math.abs(hit-10)<1,JSON.stringify({x,y,z,hit}))
   return y-hit
 }
 v.y=ground(v.x,v.z)
 for(let i=0;i<3600;i++){
   assert.equal(drive(v,1,0,false,ground,()=>false),0)
   assert.ok(v.x<previous);previous=v.x
   if(v.x< -1880)break
 }
 assert.ok(v.x< -1880)
 const x=-256-Math.abs(path.offset[0]+512)/13+3
 const h=ground(x,2)
 sim.teleport({x,y:h+.9,z:2})
 for(let i=0;i<150;i++)sim.tick(-3,0,false)
 assert.ok(sim.position().x<x-6&&sim.grounded())
})

import {fleet} from '../src/fleet.js'
import {loadout} from '../src/loadout.js'
test('drive actual fleet from Downtown through the full connector into Hamra',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>{delete globalThis.document})
 const level=prepare(district(0),0)
 const sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const update=streamer(level,sim)
 update(sim.position())
 const motor=fleet(level,sim,()=>{}),state=loadout()
 for(let j=0;j<65;j++)sim.tick(0,3.6,false)
 motor.enter()
 const v=motor.current
 assert.equal(v.kind,'Car')
 const [dx,,dz]=level.site.route.offset
 const goal=[[-.1,29],[-7,36],[dx+4,dz+36]]
 let frames=0
 for(let k=0;k<goal.length;k++){
   const [x,z]=goal[k]
   for(let j=0;j<14000;j++){
     const dist=Math.hypot(x-v.x,z-v.z)
     if(dist<4)break
     const angle=Math.atan2(v.x-x,v.z-z)-v.yaw
     const turn=-Math.atan2(Math.sin(angle),Math.cos(angle))
     const speed=k===2&&dist>20&&Math.abs(turn)<.25?17:5
     motor.tick(v.speed<speed?1:0,Math.max(-1,Math.min(1,turn*3)),v.speed>speed+2,state)
     update(sim.position());frames++
     if(j>80&&v.speed===0)break
   }
   assert.ok(Math.hypot(x-v.x,z-v.z)<4,JSON.stringify({x,z,px:v.x,pz:v.z,y:v.y,hp:v.hp}))
 }
 assert.equal(v.hp,100)
 console.log({frames,arrival:[v.x,v.y,v.z]})
})
import {rainfall} from '../src/climate.js'
import {Scene} from 'three/webgpu'
test('rain follows the route below sea reference and stops at remote roofs',()=>{
 const scene=new Scene(),camera={position:{x:0,y:0,z:0}}
 const rain=rainfall(scene,[[-2192,-24,15,36,1,36]],true)
 const geo=scene.getObjectByName('Rain').geometry
 for(const x of [0,-2192,0,-2192]){
   camera.position={x,y:-30,z:15}
   rain(camera,{seconds:2,rain:1},'High')
   assert.ok(geo.drawRange.count>0)
   if(x)for(let i=0;i<geo.drawRange.count;i++)assert.ok(geo.attributes.position.getY(i)>=-23.5)
   else assert.equal(geo.drawRange.count,2400)
 }
})

test('stationary tier changes trim distant buffers without losing palm crowns',()=>{
 const scene=new Scene(),kit=scenery(scene)
 tree(kit,120,0,0,false)
 kit.box(120,2,0,1,1,1,0xff0000,false,1)
 kit.finish()
 const full=scene.children[0].geometry
 const update=streamer({scene,tiles:[]},{stream(){}})
 const at=(x,tier)=>{
   update({x,z:0},tier)
   assert.equal(scene.children.length,1)
   return scene.children[0].geometry
 }
 const low=at(0,'Low')
 assert.equal(low.index.count/3,12+7*8)
 assert.ok(Math.max(...low.index.array)<low.attributes.position.count)
 for(const [key,a] of Object.entries(low.attributes)){
   assert.equal(a.count,low.attributes.position.count)
   assert.equal(a.array.buffer,full.attributes[key].array.buffer)
   assert.ok(a.count<full.attributes[key].count)
 }
 assert.equal(Math.max(...low.attributes.glow.array),0)
 let disposed=0
 low.addEventListener('dispose',()=>disposed++)
 assert.equal(at(1,'Low'),low)
 const high=at(0,'High')
 assert.equal(disposed,1)
 assert.equal(high.index.count,full.index.count)
 assert.equal(Math.max(...high.attributes.glow.array),1)
 const restored=at(0,'Low')
 assert.notEqual(restored,low)
 assert.deepEqual(restored.index.array,low.index.array)
 assert.equal(at(60,'Low').index.count,full.index.count)
 update({x:-190,z:0},'Low')
 assert.equal(scene.children.length,0)
})

test('rain stays above a continuous roof while the camera travels inside the cover cache',()=>{
 const scene=new Scene(),camera={position:{x:0,y:0,z:0}}
 const update=rainfall(scene,[[0,3,0,128,1,128]],true)
 const g=scene.getObjectByName('Rain').geometry
 for(const x of [0,14,15,16,17,20,30,31,32]){
   camera.position.x=x
   update(camera,{seconds:1,rain:1},'High')
   assert.ok(g.drawRange.count>0)
   for(let i=0;i<g.drawRange.count;i++)assert.ok(g.attributes.position.getY(i)>=3.5,'leak at '+x)
 }
})
test('corridor travel releases both district maps only after the last shared tile leaves',t=>{
 globalThis.document={createElement:canvasStub}
 t.after(()=>{delete globalThis.document})
 const level=prepare(district(0),0),update=streamer(level,{stream(){}})
 const releases=[]
 for(const mat of [level.roof.mat,...level.roof.routeMats]){
   for(const tex of [mat.map,mat.aoMap])if(tex)tex.addEventListener('dispose',()=>releases.push(tex))
 }
 update({x:0,z:0},'Low')
 update({x:-280,z:30},'Low')
 assert.equal(releases.length,0)
 update({x:-900,z:30},'Low')
 assert.ok(releases.length===2&&releases.includes(level.roof.mat.map)&&releases.includes(level.roof.mat.aoMap))
 update({x:-2192,z:0},'Low')
 update({x:0,z:0},'Low')
 assert.equal(new Set(releases).size,5)
})

test('district AO follows terrain, north-facing UVs and grounded footprints only',()=>{
 const slope=(x,z)=>z*.5
 const mask=districtExposure([[0,9,10,4,8,6],[12,10,10,4,8,6],[0,0,0,4,.1,4]],slope)
 const {data,width,height}=mask.image
 assert.deepEqual([width,height,data.byteLength,mask.generateMipmaps],[512,512,262144,true])
 const read=(x,z)=>data[(255-z)*512+x+256]
 assert.ok(read(0,10)<read(2,10)&&read(2,10)<read(3,10)&&read(3,10)<255)
 for(const [x,z] of [[0,-10],[0,0],[12,10],[7,10]])assert.equal(read(x,z),255)
})

test('pooled terrain exposure clears old footprints at two metres per texel',()=>{
 const mask=groundExposureTexture(128)
 const {data}=mask.image
 const bake=solids=>bakeGroundExposure(mask,solids,()=>2,0,256,256)
 const read=(x,z)=>data[Math.floor((256-z)/2)*128+Math.floor(x/2)]
 const house=(x,z)=>[x,6,z,10,8,10]
 bake([house(21,41),[81,12,41,10,8,10]])
 assert.equal(data.byteLength,16384)
 assert.ok(read(21,41)<read(27,41)&&read(27,41)<255)
 assert.equal(read(21,215),255)
 assert.equal(read(81,41),255)
 const previous=mask.version
 assert.equal(bake([house(141,181)]),mask)
 assert.equal(mask.image.data,data)
 assert.equal(mask.version,previous+1)
 assert.equal(read(21,41),255)
 assert.ok(read(141,181)<255)
})

test('ridge cedars retain every tier on Low with the original trunk and face budget',()=>{
 const build=x=>{
   const scene=new Scene(),kit=scenery(scene)
   tree(kit,x,0,0,true)
   kit.finish()
   assert.deepEqual(kit.solids,[[x,1.65,0,.38,4.3,.38]])
   assert.equal(scene.children.length,1)
   const mesh=scene.children[0],g=mesh.geometry
   assert.equal(mesh.userData.chunk.indices,g.index.count)
   assert.equal(g.index.count/3,12+4*40)
   assert.ok(g.attributes.position.count<=24+4*64)
   const {position,normal,color}=g.attributes
   assert.equal(position.count,color.count)
   for(let i=24;i<position.count;i++){
     assert.ok(Math.hypot(position.getX(i)-x,position.getZ(i))<=2.651)
     assert.ok(Math.abs(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i))-1)<1e-5)
   }
   for(let i=24;i<position.count;i+=32){
     assert.ok(normal.getY(i)>.95&&normal.getY(i+1)<-.95)
     assert.ok(color.getY(i)>color.getY(i+1))
   }
   const crown=position.array.slice(72)
   mesh.material.dispose();g.dispose()
   return crown
 }
 assert.deepEqual(build(120),build(120))
 assert.notEqual(build(120)[8],build(105)[8])
})
