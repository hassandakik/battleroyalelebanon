import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import {fleet} from '../src/fleet.js'
import {simulation,ready} from '../src/physics.js'
await ready
function hill(t,degrees,yaw=0,extra=[]){
 const a=degrees*Math.PI/180,ground=(x,z)=>-z*Math.tan(a)
 const solids=[[0,-.5/Math.cos(a),0,100,1,100,a],...extra]
 const sim=simulation(solids)
 t.after(()=>sim.dispose())
 const garage=()=>[0,10,20].map(x=>({x,y:0,z:0,yaw}))
 const f=fleet({garage,scene:new T.Scene(),site:{ground},solids},sim,()=>{})
 sim.teleport({x:0,y:1,z:0})
 return {sim,f,ground,a}
}
test('car can dismount across a walkable incline and stand clear of the floor',t=>{
 for(const angle of [-20,20]){
   const {sim,f,ground}=hill(t,angle,Math.PI/2)
   f.force(0,0)
   f.exit()
   assert.ok(!f.current,'failed to leave parked car at '+angle)
   const p=sim.position()
   assert.ok(sim.free(p)&&Math.abs(p.y-ground(p.x,p.z)-.885)<.03)
   for(let i=0;i<10;i++)sim.tick(0,0,false)
   assert.ok(sim.grounded()&&sim.free(sim.position()))
 }
})
test('dismount still rejects both obstructed doors, excess drop and unwalkable grade',t=>{
 for(const [angle,heading,walls] of [[20,Math.PI/2,[-1.65,1.65].map(z=>[0,1,z,6,4,.25])],[30,Math.PI/2],[50,0]]){
   const {f}=hill(t,angle,heading,walls)
   f.force(0,0);f.exit()
   assert.equal(f.current,f.cars[0])
 }
})
test('parked and remote vehicles keep every wheel on the plane through full turns',t=>{
 const {f,ground,a}=hill(t,20)
 for(let i=0;i<24;i++){
   for(const v of f.cars)v.yaw=i*Math.PI/12
   f.refresh()
   for(const v of f.cars){
     const root=v.model.root
     for(const wheel of root.children.slice(1)){
       const p=wheel.getWorldPosition(new T.Vector3())
       const gap=(p.y-ground(p.x,p.z))*Math.cos(a)-.355
       // A bike stays upright across the slope, so its wheel radius projects too.
       const expected=v.kind==='Bike'?.355*(Math.cos(a)/Math.cos(root.rotation.x)-1):0
       assert.ok(Math.abs(gap-expected)<1e-6,v.kind+' wheel gap '+gap)
     }
     assert.equal(v.slope,0)
   }
 }
})
test('on entry the chase lens follows the road uphill and downhill',t=>{
 for(const angle of [-24,24]){
   const {f,ground,sim}=hill(t,angle)
   sim.teleport({x:1.65,y:.95,z:0})
   for(let i=0;i<20;i++)sim.tick(0,0,false)
   f.enter()
   assert.equal(f.current,f.cars[0])
   const eye=new T.PerspectiveCamera()
   eye.rotation.set(-.16,0,0,'YXZ')
   f.camera(eye)
   const {x,y,z}=eye.position
   assert.ok(z>7&&y-ground(x,z)>4&&y-ground(x,z)<4.5,JSON.stringify(eye.position))
   const look=eye.getWorldDirection(new T.Vector3())
   const aim=y+look.y*(-3-z)/look.z
   assert.ok(Math.abs(aim-ground(0,-3)-f.current.h*.67)<1e-6)
 }
})
test('a leaning rider follows the pitched seat, parked terrain samples are reused',t=>{
 const {sim}=hill(t,12)
 let samples=0
 const ground=(x,z)=>{samples++;return -.25*z}
 const f=fleet({scene:new T.Scene(),garage:()=>[0,8].map(x=>({x,y:0,z:0,yaw:0})),site:{ground}},sim,()=>{})
 const bike=f.cars[1],rig=new T.Group()
 const count=samples
 assert.ok(count>0)
 bike.bank=-.35
 f.refresh()
 bike.model.rider(rig)
 const root=bike.model.root
 assert.ok(root.rotation.x>.2&&root.rotation.z===bike.bank)
 assert.ok(rig.position.distanceTo(root.localToWorld(new T.Vector3(0,.28,0)))<1e-8)
 assert.ok(rig.quaternion.equals(root.quaternion))
 assert.equal(samples,count)
 // Elevated span above the sampled terrain must not inherit the hill.
 bike.y=10;bike.bank=0
 f.refresh()
 assert.equal(root.rotation.x,0)
 assert.equal(bike.model.rise(0,3),0)
})
