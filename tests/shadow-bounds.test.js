import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {environment} from '../src/lighting.js'
import {scenery} from '../src/scenery.js'

test('shadow pass retires nonintersecting static chunk boxes, not visible geometry or dynamic casters',()=>{
 for(const system of [T.WebGPUCoordinateSystem,T.WebGLCoordinateSystem]){
   const scene=new T.Scene(),camera=new T.PerspectiveCamera()
   const light=environment(scene,{district:true,solids:[],mat:{},wet:{}},system)
   const sun=scene.children.find(o=>o.isDirectionalLight)
   const group=new T.Group()
   scene.add(group)
   function batch(x,y,z,w,h,d){
     const kit=scenery(x===40?group:scene)
     kit.box(x,y,z,w,h,d,0xffffff)
     kit.finish()
     return (x===40?group:scene).children.at(-1)
   }
   // Noon light has no lateral x component. This long narrow box cannot
   // reach the +/-30 m shadow volume, but its 25 m sphere intersects it.
   const outside=batch(40,2,0,2,4,50),edge=batch(30,2,0,2,4,6),behind=batch(-10,2,18,4,4,6)
   const door=new T.Mesh(new T.BoxGeometry(2,4,50))
   door.position.x=40;door.castShadow=true;scene.add(door)
   function update(x=0,period='Noon',tier='High',shadows=true){
     camera.position.set(x,2,0)
     camera.lookAt(x,2,-30)
     light(0,camera,tier,period,'Clear',true,shadows)
     scene.updateMatrixWorld(true);sun.shadow.updateMatrices(sun)
   }
   update()
   assert.ok(sun.shadow.getFrustum().intersectsObject(outside),'fixture must pass the renderer sphere test')
   assert.equal(outside.castShadow,false,'unnecessary static shadow submission')
   assert.ok(outside.visible&&outside.receiveShadow&&edge.castShadow&&behind.castShadow&&door.castShadow)
   update(40)
   assert.equal(outside.castShadow,true,'camera movement must restore a caster before drawing')
   group.position.x=100
   update(40)
   assert.equal(outside.castShadow,false,'parent shift must apply immediately')
   group.position.x=0
   update(40,'Sunset','Low',false)
   update(40,'Noon','High',true)
   assert.equal(outside.castShadow,true,'quality promotion must restore a caster')
   assert.ok(door.castShadow)
 }
})

test('shadow bounds skip unrelated rigs and still follow streamed static scenery',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 camera.position.set(0,2,0)
 const light=environment(scene,{district:true,solids:[],mat:{},wet:{}})
 // Stand-ins for the real nested vehicle/operator transform hierarchy.
 const rig=new T.Group()
 let parent=rig,visits=0
 for(let i=0;i<20;i++){
   const joint=new T.Group()
   const next=joint.traverseVisible
   joint.traverseVisible=function(fn){visits++;return next.call(this,fn)}
   parent.add(joint);parent=joint
 }
 scene.add(rig)
 const group=new T.Group()
 const kit=scenery(group)
 kit.box(40,2,0,2,4,50,0xffffff);kit.finish()
 const caster=group.children[0]
 const update=()=>light(0,camera,'High','Noon','Clear',true)
 scene.add(group)
 update()
 assert.equal(caster.castShadow,false)
 assert.equal(visits,0,'shadow bounds should not traverse unrelated dynamic descendants')
 // A removed chunk must not be refreshed while detached; reattachment
 // and a changed parent transform must take effect in the next update.
 scene.remove(group)
 camera.position.x=40;update()
 assert.equal(caster.castShadow,false)
 scene.add(group);update()
 assert.equal(caster.castShadow,true)
 group.visible=false;camera.position.x=0;update()
 assert.equal(caster.castShadow,true)
 group.visible=true;update()
 assert.equal(caster.castShadow,false)
})

test('unchanged static shadow bounds reuse the transformed boxes until scenery moves',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera()
 const group=new T.Group(),kit=scenery(group)
 kit.box(40,2,0,2,4,50,0xffffff);kit.finish();scene.add(group)
 const mesh=group.children[0]
 const light=environment(scene,{district:true,solids:[],mat:{},wet:{}})
 camera.position.set(0,2,0)
 const original=T.Box3.prototype.applyMatrix4
 let transforms=0
 T.Box3.prototype.applyMatrix4=function(matrix){transforms++;return original.call(this,matrix)}
 try{
   const update=()=>light(0,camera,'High','Noon','Clear',true)
   update()
   assert.equal(transforms,1);assert.equal(mesh.castShadow,false)
   camera.position.x=40
   for(let n=0;n<10;n++)update()
   assert.equal(mesh.castShadow,true,'camera movement still changes intersection')
   assert.equal(transforms,1,'unchanged scenery should not rebuild world bounds each frame')
   group.position.x=100
   update()
   assert.equal(transforms,2);assert.equal(mesh.castShadow,false)
   // Replacing an immutable source is also valid even if its transform stays fixed.
   mesh.geometry=new T.BoxGeometry(2,4,6).translate(-60,2,0)
   update()
   assert.equal(transforms,3);assert.equal(mesh.castShadow,true)
 }finally{T.Box3.prototype.applyMatrix4=original}
})

test('connected-map rebasing keeps the same ground point on the same shadow texels',()=>{
 for(const system of [T.WebGPUCoordinateSystem,T.WebGLCoordinateSystem]){
   const scene=new T.Scene(),camera=new T.PerspectiveCamera()
   const origin={x:19724,z:-58788}
   const light=environment(scene,{district:true,solids:[],mat:{},wet:{},origin},system)
   const sun=scene.children.find(o=>o.isDirectionalLight)
   function project(dx,dz,period){
     origin.x=19724+dx;origin.z=-58788+dz
     camera.position.set(6421.332-dx,5.4,-794.529-dz)
     light(0,camera,'High',period,'Clear',true)
     const p=new T.Vector3(6410-dx,2,-805-dz).applyMatrix4(sun.shadow.matrix)
     return [p.x*1024,p.y*1024,p.z]
   }
   for(const period of ['Dawn','Noon','Sunset','Night']){
     const before=project(0,0,period)
     for(const [dx,dz] of [[6400,-768],[-2048,7168],[0,0]]){
       const after=project(dx,dz,period)
       assert.ok(after.every((v,i)=>Math.abs(v-before[i])<1e-7),
         `${period}: shadow projection moved from ${before} to ${after}`)
     }
   }
 }
})

test('static shadow culling reuses a stationary projection and refreshes returning chunks',()=>{
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(),group=new T.Group()
 const kit=scenery(group)
 kit.box(40,2,0,2,4,50,0xffffff);kit.finish();scene.add(group)
 const mesh=group.children[0]
 const light=environment(scene,{district:true,solids:[],mat:{},wet:{}})
 const original=T.Frustum.prototype.intersectsBox
 let queries=0
 T.Frustum.prototype.intersectsBox=function(box){queries++;return original.call(this,box)}
 try{
   const update=(x,period='Noon')=>{
     camera.position.set(x,2,0)
     light(0,camera,'High',period,'Clear',true)
   }
   update(0)
   assert.equal(queries,1);assert.equal(mesh.castShadow,false)
   for(let i=0;i<12;i++)update(0)
   assert.equal(queries,1,'stationary frames should reuse the culling result')
   group.visible=false
   update(40);update(40)
   assert.equal(queries,1)
   group.visible=true
   update(40)
   assert.equal(queries,2);assert.equal(mesh.castShadow,true)
   group.position.x=100
   update(40)
   assert.equal(queries,3);assert.equal(mesh.castShadow,false)
   update(40,'Dawn');update(40,'Dawn')
   assert.equal(queries,4,'the changed light projection should be queried once')
 }finally{T.Frustum.prototype.intersectsBox=original}
})
