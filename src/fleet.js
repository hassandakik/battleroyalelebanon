import {cameraDistance} from './camera.js'
import * as T from 'three/webgpu'
import {vehicle,drive,fly,overlaps,support,skids,vehiclesOverlap,seat,exitPoint,resetVehicle,kinds,wheeled,draft,keel,label} from './motor.js'
import {surface} from './helipad.js'
import {motorModel} from './models.js'
export const crewed=(kind,x,y,z,yaw,body)=>{const v=vehicle(kind,x,y,z,yaw,body);v.crew=Array(v.seats).fill(null);return v}
const solids=(level,v)=>level.solidWindow?.vehicleAt?.(v)||level.solidWindow?.at(v)||level.solids
// A wall, a closed door, another vehicle or the edge of the map in the way of
// vehicle `v` at this pose. `self` is the vehicle the pose belongs to.
function barred(level,cars,v,self){
 if(v.fly){
   // An aircraft crosses water, but not the border or the edge of the match.
   // Nothing is to be seen there, so fly() stops it without a crash.
   if(level.ashore){if(Math.max(Math.abs(v.x),Math.abs(v.z))>level.half||!level.ashore(v.x,v.z)&&!(level.sea(v.x,v.z)>0))return 'edge'}
   else{
     const q=level.limit?level.limit({...v}):v,edge=(level.bounds?.x??222)-3
     if(q.x!==v.x||q.z!==v.z||!level.limit&&(Math.abs(v.x)>edge||Math.abs(v.z)>edge))return 'edge'
   }
   // A plane looking ahead for the edge asks about nothing else.
   if(v.probe)return false
 }else if(!v.float){
   const q=level.limit?level.limit({...v}):v,edge=(level.bounds?.x??222)-3
   if(q.x!==v.x||q.z!==v.z||!level.limit&&(Math.abs(v.x)>edge||Math.abs(v.z)>edge))return true
   // Wheels stay on the land mask, even where people may wade.
   if(level.ashore&&!level.inside(v.x,v.z))return true
 }
 if(solids(level,v).some(b=>overlaps(v,b))||level.doors?.some(d=>!d.open&&overlaps(v,d.shape)))return true
 return cars.some(w=>w!==self&&vehiclesOverlap(v,w))
}
// The ground, water or roof that carries an aircraft at this pose.
const grounds=new WeakMap()
function deck(level,v){
 let ground=grounds.get(level)
 if(!ground)grounds.set(level,ground=surface(level))
 let floor=-Infinity
 for(const [x,z] of skids(v))floor=Math.max(floor,ground(x,z))
 return support(v,solids(level,v),floor)
}
// A helicopter in the air with nobody at its controls comes down by itself.
// The match steps it: the browser offline, the room server online.
export function adrift(level,cars,v){
 if(v.fly&&v.aloft&&!v.crew[0])fly(v,null,q=>deck(level,q),q=>barred(level,cars,q,v))
}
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
   // Tanks are filled by the match that begins. Free roam has no gauge.
   for(const v of cars){resetVehicle(v);delete v.fuel;v.crew.fill(null);sync(v)}
   view(sim.position())
 }
 if(shared)cars.forEach(sync);else reset()
 // Matches spread vehicles over the roads. Pass null to park them again.
 function scatter(spots){
   current=null;mine=-1
   if(spots){
     // A spot may name its kind, as a mooring does. The others take the
     // wheeled kinds in parking order, exactly as the room server does, so
     // both sides agree on every vehicle's size and seats. A car spot may
     // also name its body.
     const free=[...parked,...spare]
     let turn=0
     cars=spots.map(s=>{
       const kind=s.kind||kinds[turn++%kinds.length],body=kind==='Car'&&s.body||0,i=free.findIndex(v=>v.kind===kind&&(v.body||0)===body)
       if(i>=0)return free.splice(i,1)[0]
       const v=adopt(crewed(kind,0,0,0,undefined,body))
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
 const blocked=v=>barred(level,cars,v,current)
 // Metres between the skids of an aircraft and whatever is under them.
 const height=v=>v.y-deck(level,v)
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
   notify(label(v)+(n?' · Passenger':v.fly?' · Pilot':' · Driver'))
 }
 function release(){
   const v=current
   if(v.crew[mine]===me){v.crew[mine]=null;if(!mine)v.speed=0}
   v.seat=-1;current=null;mine=-1;sync(v)
 }
 // Pass true where the caller can let the rider fall: out of a helicopter
 // in the air they step clear of the cabin, and 'jump' is returned.
 function exit(drop=false){
   const v=current
   if(v.fly&&height(v)>3){
     if(!drop)return notify('Land before getting out')
     if(level.inside&&!level.inside(v.x,v.z))return notify('Fly over land before jumping')
     const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
     for(const side of [-1,1])for(const t of [0,.25,-.25]){
       const u=side*(v.w/2+.8),a=t*v.l,p={x:v.x+c*u+s*a,y:v.y+1,z:v.z-s*u+c*a}
       if(!sim.free(p))continue
       release();sim.teleport(p)
       return 'jump'
     }
     return notify('No room to jump clear')
   }
   const land=v.float?level.ashore:level.canExit
   const p=exitPoint(v,(x,z)=>{
     if(land&&!land(x,z))return null
     return sim.dismount(x,v.y,z)
   })
   if(!p)return notify(v.float?'Bring the boat into the shallows':v.wing?'Land and stop to get out':v.fly?'Land on level ground to get out':'Stop beside a clear exit')
   release();sim.teleport(p)
 }
 function recover(){
   const v=current||nearby()
   if(!v||Math.abs(v.speed)>.6||v.crew.some(id=>id&&id!==me))return notify('Stop beside a vehicle')
   if(v.fly&&height(v)>.3)return notify('Land first')
   const p=sim.position()
   if(cars.some(w=>w!==v&&vehiclesOverlap({...v,...v.spawn},w))||
      !current&&Math.hypot(p.x-v.spawn.x,p.z-v.spawn.z)<v.l/2+.36)return notify('Clear the parking spot')
   resetVehicle(v)
   if(current){v.seat=mine;sim.teleport({x:v.x,y:v.y+1,z:v.z})}
   sync(v);notify('Vehicle recovered')
 }
 // In a helicopter or a plane Brake climbs and `lower` descends.
 function tick(throttle,steer,brake,state,lower=false){
   const v=current
   v.seat=mine
   // A rider knocked down afloat or aloft stays aboard and cannot steer.
   if(state?.down){throttle=steer=0;brake=true}
   if(v.fly){
     // Only its pilot flies it. Left without one, the match brings it down.
     if(v.crew[0]===me){
       const impact=fly(v,state?.down?null:{throttle,turn:steer,rise:+!!brake-+!!lower},q=>deck(level,q),blocked)
       if(impact){state.hurt(Math.ceil(impact*.4));notify('Impact · '+impact)}
     }
   // Someone else is at the wheel. Ride along with the vehicle.
   }else if(!v.crew[0]||v.crew[0]===me){
     const impact=drive(v,throttle,steer,brake,ground,blocked)
     if(impact){state.hurt(Math.ceil(impact*.4));notify('Impact · '+impact)}
   }
   sync(v);sim.teleport({x:v.x,y:v.y+1,z:v.z})
 }
 const pos=new T.Vector3(),delta=new T.Vector3(),flat=new T.Vector3(),arm=cameraDistance()
 function camera(view,v=current,dt){
   pos.set(v.x,v.y+v.h+.52,v.z)
   // A helicopter is followed from a little farther back and higher.
   delta.set(0,v.fly?2.3:1.18,v.l+(v.fly?6.4:3.6)).applyQuaternion(view.quaternion)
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
 return {get current(){return current},get mine(){return mine},get cars(){return cars},view,reset,scatter,nearby,enter,exit,recover,tick,camera,release,height,
   // Offline the match is run here, so unpiloted helicopters are too.
   drift(){for(const v of cars)adrift(level,cars,v)},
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
       if(v.fly&&height(v)>.3)return notify('Land to change seat')
       if(!seat(v,n))return notify('Stop to change seat')
       v.crew[mine]=null;v.crew[n]=me;mine=n;return
     }
   }}
}
