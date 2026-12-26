import * as T from 'three/webgpu'
import {vehicle,drive,overlaps,vehiclesOverlap,seat,exitPoint,resetVehicle} from './motor.js'
import {motorModel} from './models.js'
export function fleet(level,sim,notify){
 function build(kind,x){
   const v=vehicle(kind,x,0,14.2)
   const model=motorModel(v)
   level.scene.add(model.root)
   v.model=model
   v.place=sim.vehicle(v.w,v.h,v.l)
   return v
 }
 const parked=['Car','Bike','Truck'].map((kind,i)=>build(kind,[0,-3.5,3.65][i])),spare=[]
 const home=parked.map(v=>v.spawn)
 let cars=parked,current=null
 function sync(v){
   v.model.draw()
   v.place({x:v.x,y:v.y+v.h/2,z:v.z},v.yaw,v!==current)
 }
 function reset(){
   current=null
   for(const v of cars){resetVehicle(v);sync(v)}
 }
 reset()
 // Matches spread vehicles over the roads. Pass null to park them again.
 function scatter(spots){
   current=null
   if(spots)while(parked.length+spare.length<spots.length)spare.push(build(['Car','Bike','Truck'][spare.length%3],0))
   cars=spots?[...parked,...spare].slice(0,spots.length):parked
   for(const v of [...parked,...spare]){
     v.model.root.visible=cars.includes(v)
     if(!cars.includes(v))v.place(v,0,false)
   }
   cars.forEach((v,i)=>{v.spawn=spots?spots[i]:home[i]})
   reset()
 }
 const nearby=()=>{
   const p=sim.position()
   const dist=v=>Math.hypot(v.x-p.x,v.z-p.z)
   return cars.filter(v=>Math.abs(v.y+.9-p.y)<1.8&&dist(v)<v.l/2+1.5).sort((a,b)=>dist(a)-dist(b))[0]
 }
 function ground(x,z){
   const y=current.y+1.4,dist=sim.ray({x,y,z},{x:0,y:-1,z:0},3.2)
   return y-dist
 }
 function blocked(v){
   const q=level.limit?level.limit({...v}):v
   if(q.x!==v.x||q.z!==v.z||!level.limit&&(Math.abs(v.x)>219||Math.abs(v.z)>219))return true
   if(level.solids.some(b=>overlaps(v,b))||level.doors?.some(d=>!d.open&&overlaps(v,d.shape)))return true
   return cars.some(w=>w!==current&&vehiclesOverlap(v,w))
 }
 function enter(){
   const v=nearby()
   if(!v||sim.vaulting()||!sim.grounded())return notify('Stand beside a parked vehicle')
   if(!v.hp)return notify('Recover vehicle · X')
   if(!sim.crouch(false)||!seat(v,0))return
   current=v;sync(v)
   sim.teleport({x:v.x,y:v.y+1,z:v.z})
   notify(v.kind+' · Driver')
 }
 function exit(){
   const p=exitPoint(current,(x,z)=>{
     const y=ground(x,z)+.885
     if(!Number.isFinite(y)||Math.abs(y-.885-current.y)>.6)return null
     const q={x,y,z}
     if(!sim.free(q))return null
     return q
   })
   if(!p)return notify('Stop beside a clear exit')
   const v=current
   v.seat=-1;current=null;sync(v);sim.teleport(p)
 }
 function recover(){
   const v=current||nearby()
   if(!v||Math.abs(v.speed)>.6)return notify('Stop beside a vehicle')
   const p=sim.position()
   if(cars.some(w=>w!==v&&vehiclesOverlap({...v,...v.spawn},w))||
      !current&&Math.hypot(p.x-v.spawn.x,p.z-v.spawn.z)<v.l/2+.36)return notify('Clear the parking spot')
   resetVehicle(v)
   if(current){v.seat=0;sim.teleport({x:v.x,y:v.y+1,z:v.z})}
   sync(v);notify('Vehicle recovered')
 }
 function tick(throttle,steer,brake,state){
   const v=current
   const impact=drive(v,throttle,steer,brake,ground,blocked)
   if(impact){state.hurt(Math.ceil(impact*.4));notify('Impact · '+impact)}
   sync(v);sim.teleport({x:v.x,y:v.y+1,z:v.z})
 }
 function camera(view){
   const v=current
   const pos=new T.Vector3(v.x,v.y+v.h+.52,v.z)
   const delta=new T.Vector3(0,1.18,v.l+3.6).applyQuaternion(view.quaternion)
   const length=delta.length()
   const dist=sim.ray(pos,delta.normalize(),length)
   view.position.copy(pos).addScaledVector(delta,Math.max(0,Math.min(length,dist-.24)))
   view.lookAt(v.x-Math.sin(v.yaw)*3,v.y+v.h*.67,v.z-Math.cos(v.yaw)*3)
 }
 return {get current(){return current},get cars(){return cars},reset,scatter,nearby,enter,exit,recover,tick,camera,
   change(){
     const v=current
     if(v&&!seat(v,(v.seat+1)%v.seats))notify('Stop to change seat')
   }}
}
