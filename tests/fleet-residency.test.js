import {canvasStub} from './canvas-stub.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {country,decode} from '../src/region.js'
import {simulation,ready} from '../src/physics.js'
import {fleet} from '../src/fleet.js'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
await ready
const noop=()=>{}
globalThis.document={createElement:canvasStub}
const data=decode(gunzipSync(readFileSync('public/lebanon.bin')),true)

test('national fleet shares immutable mesh buffers and keeps independent wheel poses and vehicle state',t=>{
 const level=country(data,8),sim=simulation(level.solids,level.bounds,level)
 t.after(()=>sim.dispose())
 const view=level.viewer(sim,(dx,dz)=>cars.shift(dx,dz))
 const cars=fleet(level,sim,noop)
 const meshes=cars.cars.flatMap(v=>v.model.root.children)
 const geometries=new Set(meshes.map(m=>m.geometry)),materials=new Set(meshes.map(m=>m.material))
 const bytes=[...geometries].reduce((n,g)=>n+g.index.array.byteLength+Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,0),0)
 console.log({vehicles:cars.cars.length,meshes:meshes.length,geometries:geometries.size,materials:materials.size,bytes})
 assert.equal(cars.cars.length,55)
 assert.equal(new Set(meshes).size,meshes.length)
 // Two shared buffers for each of the four vehicle types.
 assert.ok(geometries.size<=8&&materials.size<=8,'fleet duplicates immutable model buffers')
 const home=cars.cars[0],other=cars.cars[4]
 assert.equal(home.kind,other.kind)
 assert.equal(home.model.root.children[0].geometry,other.model.root.children[0].geometry)
 assert.notEqual(home.model.root,other.model.root)
 const visit=i=>{
   const town=data.spots[i],o=level.site.where(),x=town.x-o.x,z=town.z-o.z+9
   sim.teleport({x,y:level.ground(x,z)+1,z})
   for(let j=0;j<60;j++)view(sim.position(),'Low')
   const p=sim.position()
   cars.view(p)
   for(const v of cars.cars){
     const near=Math.hypot(v.x-p.x,v.z-p.z)<=700
     assert.equal(v.model.root.parent===level.scene,near)
   }
   const {props,tiles,colliders}=sim.counts()
   assert.equal(colliders,props+tiles+level.doors.length+cars.cars.length+1)
 }
 visit(8)
 cars.view({x:home.x+699.9,z:home.z});assert.equal(home.model.root.parent,level.scene)
 cars.view({x:home.x+700.1,z:home.z});assert.equal(home.model.root.parent,null)
 // A perspective far plane is not a 650 m sphere. At a wide
 // viewport edge the chassis can still be in view beyond 700 m.
 const lens=new PerspectiveCamera(70,2,.05,650)
 lens.position.set(home.x+800,home.y+1,home.z+600)
 lens.lookAt(lens.position.clone().add(new Vector3(0,0,-1)))
 lens.updateMatrixWorld()
 const projected=new Vector3(home.x,home.y+1,home.z).project(lens)
 assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1&&projected.z<1)
 cars.view(lens.position,lens);assert.ok(home.model.root.parent===level.scene,"wide far-plane corner was detached")
 lens.position.x+=3000;cars.view(lens.position,lens);assert.equal(home.model.root.parent,null)
 cars.view(sim.position())
 const wheel=home.model.root.children[1],farWheel=other.model.root.children[1]
 const farAngle=farWheel.rotation.x
 home.wheel=.7;home.steer=.2;cars.refresh()
 assert.equal(wheel.rotation.x,.7)
 assert.equal(farWheel.rotation.x,farAngle)
 assert.equal(home.model.root.parent,level.scene)
 home.hp=43;home.wheel=.8
 const q=()=>sim.ray({x:home.x,y:home.y+home.h/2,z:home.z+home.l/2+1},{x:0,y:0,z:-1},1.5)
 assert.ok(q()<1.01)
 visit(14)
 assert.equal(home.model.root.parent,null)
 assert.ok(q()<1.01,'render-only retirement removed vehicle collision')
 cars.force(0,0);cars.view(sim.position());assert.equal(home.model.root.parent,level.scene)
 cars.release();cars.view(sim.position());assert.equal(home.model.root.parent,null)
 visit(12);visit(8)
 assert.equal(home.hp,43)
 assert.equal(home.model.root.children[1].rotation.x,.8)
 assert.ok(Math.hypot(home.model.root.position.x-home.x,home.model.root.position.z-home.z)<1e-6)
 assert.ok(q()<1.01)
 // Fixed rounds keep the entire active fleet available for bots/spectators.
 level.fixed=true
 const spots=cars.cars.slice(0,6).map((v,i)=>({x:i*160,y:0,z:14,yaw:0}))
 cars.scatter(spots);cars.view({x:0,z:0})
 assert.ok(cars.cars.every(v=>v.model.root.parent===level.scene))
 assert.equal(cars.cars.length,6)
 cars.scatter(null);level.fixed=false;sim.reset();cars.reset();cars.view(sim.position())
 assert.equal(cars.cars.length,55)
 assert.equal(home.hp,100)
 assert.equal(home.model.root.children[1].rotation.x,0)
 assert.ok(cars.cars.filter(v=>v.model.root.parent===level.scene).length<=5)
})
