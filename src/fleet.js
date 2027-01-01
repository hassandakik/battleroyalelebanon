import {cameraDistance} from './camera.js'
import * as T from 'three/webgpu'
import {vehicle,drive,overlaps,vehiclesOverlap,seat,exitPoint,resetVehicle,kinds,draft,keel} from './motor.js'
import {motorModel} from './models.js'
export const crewed=(kind,x,y,z,yaw)=>{const v=vehicle(kind,x,y,z,yaw);v.crew=Array(v.seats).fill(null);return v}
// Pass shared to operate a match's vehicles without drawing them.
export function fleet(level,sim,notify,{shared=null,me='You',ally=()=>false}={}){
 const places=new Map(),assets=new Map(),travel=!!level.travels&&!shared
 function adopt(v){
   places.set(v,sim.vehicle(v.w,v.h,v.l))
   if(!shared){v.model=motorModel(v,level.site?.ground,assets);if(!travel)level.scene.add(v.model.root)}
   return v
 }
 const parked=(shared||(level.garage?level.garage().map((p,i)=>crewed(p.kind||kinds[i%kinds.length],p.x,p.y,p.z,p.yaw)):kinds.slice(0,3).map((kind,i)=>crewed(kind,[0,-3.5,3.65][i],0,14.2)))).map(adopt),spare=[]
 const home=parked.map(v=>v.spawn)
 let cars=parked,current=null,mine=-1
 function sync(v){
   if(v.model&&(v.model.root.parent||v===current))v.model.draw()
   places.get(v)({x:v.x,y:v.y+v.h/2,z:v.z},v.yaw,v!==current)
 }
 // Keep the whole perspective far-plane diagonal plus a model margin.
 // A point outside that sphere also lies outside the nearby shadow
 // volume. Keep its authoritative state and collider when detached.
 function view(p,lens){
   if(!travel)return
   const t=lens?Math.tan(lens.getEffectiveFOV()*Math.PI/360):0
   const radius=lens?Math.max(700,lens.far*Math.hypot(1,t,t*lens.aspect)+50):700
   for(const v of cars){
     const root=v.model.root,near=level.fixed||v===current||Math.hypot(v.x-p.x,v.z-p.z)<=radius
     if(near&&!root.parent){v.model.draw();level.scene.add(root)}
     else if(!near&&root.parent)level.scene.remove(root)
   }
 }
 function reset(){
   current=null;mine=-1
   for(const v of cars){resetVehicle(v);v.crew.fill(null);sync(v)}
   view(sim.position())
 }
 if(shared)cars.forEach(sync);else reset()
 // Matches spread vehicles over the roads. Pass null to park them again.
 function scatter(spots){
   current=null;mine=-1
   if(spots){
     // A spot may name its kind, as a mooring does. The others take the
     // wheeled kinds in parking order, exactly as the room server does, so
     // both sides agree on every vehicle's size and seats.
     const free=[...parked,...spare]
     let wheeled=0
     cars=spots.map(s=>{
       const kind=s.kind||kinds[wheeled++%kinds.length],i=free.findIndex(v=>v.kind===kind)
       if(i>=0)return free.splice(i,1)[0]
       const v=adopt(crewed(kind,0,0,0))
       spare.push(v);return v
     })
   }else cars=parked
   for(const v of [...parked,...spare]){
     v.model.root.visible=cars.includes(v)
     if(!cars.includes(v)){places.get(v)(v,0,false);if(travel)level.scene.remove(v.model.root)}
   }
   if(spots)cars.forEach((v,i)=>{v.spawn=spots[i]})
   else parked.forEach((v,i)=>{v.spawn=home[i]})
   reset()
 }
 const nearby=()=>{
   const p=sim.position()
   const dist=v=>Math.hypot(v.x-p.x,v.z-p.z)
   // A boat is boarded from the shallows or from the sand just above it.
   return cars.filter(v=>Math.abs(v.y+.9-p.y)<(v.float?2.6:1.8)&&dist(v)<v.l/2+1.5).sort((a,b)=>dist(a)-dist(b))[0]
 }
 function ground(x,z){
   // A hull rides the still waterline wherever the sea is deep enough.
   if(current.float)return level.sea?.(x,z)>=draft?level.waterline-keel:NaN
   const y=current.y+1.4,dist=sim.ray({x,y,z},{x:0,y:-1,z:0},3.2)
   return y-dist
 }
 function blocked(v){
   if(!v.float){
     const q=level.limit?level.limit({...v}):v,edge=(level.bounds?.x??222)-3
     if(q.x!==v.x||q.z!==v.z||!level.limit&&(Math.abs(v.x)>edge||Math.abs(v.z)>edge))return true
     // Wheels stay on the land mask, even where people may wade.
     if(level.ashore&&!level.inside(v.x,v.z))return true
   }
   if((level.solidWindow?.vehicleAt?.(v)||level.solidWindow?.at(v)||level.solids).some(b=>overlaps(v,b))||level.doors?.some(d=>!d.open&&overlaps(v,d.shape)))return true
   return cars.some(w=>w!==current&&vehiclesOverlap(v,w))
 }
 function enter(){
   const v=nearby()
   if(!v||sim.vaulting()||!sim.grounded())return notify('Stand beside a parked vehicle')
   if(!v.hp)return notify('Recover vehicle · X')
   const riders=v.crew.filter(Boolean)
   if(riders.some(id=>id!==me&&!ally(id)))return notify('Vehicle occupied')
   const n=v.crew.indexOf(null)
   if(n<0)return notify('Vehicle full')
   if(!sim.crouch(false)||!seat(v,n))return
   current=v;mine=n;v.crew[n]=me;sync(v)
   sim.teleport({x:v.x,y:v.y+1,z:v.z})
   notify(v.kind+(n?' · Passenger':' · Driver'))
 }
 function release(){
   const v=current
   if(v.crew[mine]===me){v.crew[mine]=null;if(!mine)v.speed=0}
   v.seat=-1;current=null;mine=-1;sync(v)
 }
 function exit(){
   const land=current.float?level.ashore:level.canExit
   const p=exitPoint(current,(x,z)=>{
     if(land&&!land(x,z))return null
     return sim.dismount(x,current.y,z)
   })
   if(!p)return notify(current.float?'Bring the boat into the shallows':'Stop beside a clear exit')
   release();sim.teleport(p)
 }
 function recover(){
   const v=current||nearby()
   if(!v||Math.abs(v.speed)>.6||v.crew.some(id=>id&&id!==me))return notify('Stop beside a vehicle')
   const p=sim.position()
   if(cars.some(w=>w!==v&&vehiclesOverlap({...v,...v.spawn},w))||
      !current&&Math.hypot(p.x-v.spawn.x,p.z-v.spawn.z)<v.l/2+.36)return notify('Clear the parking spot')
   resetVehicle(v)
   if(current){v.seat=mine;sim.teleport({x:v.x,y:v.y+1,z:v.z})}
   sync(v);notify('Vehicle recovered')
 }
 function tick(throttle,steer,brake,state){
   const v=current
   v.seat=mine
   // A rider knocked down afloat stays aboard and cannot steer.
   if(state?.down){throttle=steer=0;brake=true}
   // Someone else is at the wheel. Ride along with the vehicle.
   if(!v.crew[0]||v.crew[0]===me){
     const impact=drive(v,throttle,steer,brake,ground,blocked)
     if(impact){state.hurt(Math.ceil(impact*.4));notify('Impact · '+impact)}
   }
   sync(v);sim.teleport({x:v.x,y:v.y+1,z:v.z})
 }
 const pos=new T.Vector3(),delta=new T.Vector3(),flat=new T.Vector3(),arm=cameraDistance()
 function camera(view,v=current,dt){
   pos.set(v.x,v.y+v.h+.52,v.z)
   delta.set(0,1.18,v.l+3.6).applyQuaternion(view.quaternion)
   const x=-Math.sin(v.yaw)*3,z=-Math.cos(v.yaw)*3
   delta.y+=v.model.rise(delta.x,delta.z)
   const length=delta.length()
   let space=Math.min(length,sim.cameraSweep(pos,delta.normalize(),length+.08)-.08)
   // Under a low span the high pivot itself can be in the deck. Try a
   // level sweep just above the roof. A rear wall still limits both paths.
   if(space<=0||space<length&&delta.y>0){
     pos.y=v.y+v.h+.18
     flat.set(delta.x,0,delta.z).normalize()
     const low=Math.min(length,sim.cameraSweep(pos,flat,length+.08)-.08)
     if(low>space+.1){delta.copy(flat);space=low}
     else pos.y=v.y+v.h+.52
   }
   view.position.copy(pos).addScaledVector(delta,arm(v,space,dt))
   view.lookAt(v.x+x,v.y+v.h*.67+v.model.rise(x,z),v.z+z)
 }
 return {get current(){return current},get mine(){return mine},get cars(){return cars},view,reset,scatter,nearby,enter,exit,recover,tick,camera,release,
   identify(id='You',friend=()=>false){me=id;ally=friend},
   shift(dx,dz){for(const v of [...parked,...spare]){v.x-=dx;v.z-=dz;v.spawn.x-=dx;v.spawn.z-=dz;if(v.model?.root.parent||v===current&&v.model)v.model.draw()}},
   // Move the solid shapes and models of vehicles that others are driving.
   refresh(){for(const v of cars)if(v!==current)sync(v)},
   // The room server has the last word on who sits where.
   force(index,n){
     if(current)release()
     if(index<0)return
     current=cars[index];mine=n;current.seat=n;current.crew[n]=me;sync(current)
   },
   change(){
     const v=current
     if(!v)return
     for(let k=1;k<v.seats;k++){
       const n=(mine+k)%v.seats
       if(v.crew[n])continue
       if(!seat(v,n))return notify('Stop to change seat')
       v.crew[mine]=null;v.crew[n]=me;mine=n;return
     }
   }}
}
