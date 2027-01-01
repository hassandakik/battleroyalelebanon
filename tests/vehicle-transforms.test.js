import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Matrix4,Vector3} from 'three/webgpu'
import {vehicle} from '../src/motor.js'
import {motorModel} from '../src/models.js'

test('parked vehicle transforms are reused and wheels update independently',()=>{
 const parent=new Group(),assets=new Map()
 const ground=(x,z)=>x*.05-z*.035
 const all=['Car','Bike','Truck','Helicopter'].map((kind,i)=>{
   const v=vehicle(kind,5+i*4,0,0,.4*i)
   v.y=ground(v.x,v.z)
   const model=motorModel(v,ground,assets)
   parent.add(model.root)
   return {v,model}
 })
 const counts=new Map()
 for(const {model:{root}} of all)for(const node of [root,...root.children]){
   const original=node.updateMatrix
   counts.set(node,0)
   node.updateMatrix=function(){
     counts.set(node,counts.get(node)+1)
     original.call(this)
   }
 }
 const render=()=>{
   for(const {model} of all)model.draw()
   parent.updateMatrixWorld()
 }
 const reset=()=>{for(const node of counts.keys())counts.set(node,0)}
 const actual=()=>[...counts.values()].reduce((a,b)=>a+b,0)
 const check=(node,world)=>{
   const local=new Matrix4().compose(node.position,node.quaternion,node.scale)
   const expected=new Matrix4().multiplyMatrices(world,local)
   assert.ok(node.matrixWorld.equals(expected))
   for(const child of node.children)check(child,expected)
 }
 render();reset()
 for(let i=0;i<120;i++)render()
 console.log('Stationary vehicle local matrix compositions in 120 frames:',actual())
 assert.equal(actual(),0)
 for(const {model:{root}} of all)check(root,parent.matrixWorld)
 const [{v,model:{root}},bike]=all
 v.steer=.25;render()
 assert.equal(actual(),2)
 assert.equal(root.children[1].rotation.y,-.25)
 assert.equal(root.children[2].rotation.y,0)
 reset()
 v.wheel=.7;render()
 assert.equal(actual(),4)
 reset()
 v.x+=4;v.y=ground(v.x,v.z);v.yaw+=.2;v.bank=.1
 render()
 assert.equal(actual(),1)
 assert.equal(root.position.x,v.x)
 assert.equal(root.rotation.y,v.yaw)
 reset()
 parent.position.set(-256,0,256);render()
 assert.equal(actual(),0)
 for(const {model:{root}} of all)check(root,parent.matrixWorld)
 const {v:air,model:{root:helicopter}}=all.at(-1)
 const [,rotor,tail]=helicopter.children
 air.crew=['Pilot'];reset();render()
 assert.equal(actual(),2,'a hovering pilot spins both rotors without changing the chassis pose')
 assert.ok(rotor.rotation.y>0&&tail.rotation.x>0)
 air.y+=4;air.bank=.2;air.slope=-.1;reset();render()
 assert.equal(actual(),3,'flight updates the moving chassis and both rotors')
 assert.deepEqual([helicopter.position.y,helicopter.rotation.x,helicopter.rotation.z],[air.y,-.1,.2])
 check(helicopter,parent.matrixWorld)
 const rig=new Group(),expected=new Vector3(0,.28,0)
 bike.model.rider(rig)
 assert.ok(rig.position.equals(expected.applyQuaternion(bike.model.root.quaternion).add(bike.model.root.position)))
})
