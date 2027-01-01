// Check the actual merged meshes from the rear, including anything that
// might cover the reflectors after a cargo or fairing change.
import assert from 'node:assert/strict'
import {Color,Vector3,Raycaster} from 'three/webgpu'
import {motorModel} from '../src/models.js'
import {vehicle} from '../src/motor.js'
for(const [kind,body] of [['Truck'],['Car'],['Bike'],['Quad'],['Car',1],['Car',2],['Car',3]]){
 const v=vehicle(kind,0,0,0,0,body),bike=kind==='Bike'
 const {root,draw}=motorModel(v)
 draw()
 root.updateMatrixWorld(true)
 const triangles=root.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
 console.log(kind,body||'',root.children.length,'meshes',triangles,'triangles')
 assert.equal(root.children.length,bike?3:5)
 assert.ok(triangles<=(body?1100:{Truck:1200,Car:960,Bike:480,Quad:880}[kind]))
 for(const side of bike?[0]:[-1,1]){
   const ray=new Raycaster(new Vector3(side*v.w*.36,bike?.86:.75,5),new Vector3(0,0,-1))
   const hit=ray.intersectObject(root)[0]
   const color=new Color().fromBufferAttribute(hit.object.geometry.attributes.color,hit.face.a)
   assert.equal(color.getHex(),0xf93725,kind+' rear light hidden')
 }
}
