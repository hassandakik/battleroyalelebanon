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
