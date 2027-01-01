export const types={
  Car:{w:1.85,l:4,h:1.46,seats:4,top:29,power:8,turn:.56},
  Bike:{w:.74,l:2.08,h:1.15,seats:2,top:34,power:11,turn:.52},
  Truck:{w:2.35,l:5.8,h:2.74,seats:2,top:21,power:5,turn:.44},
  Pickup:{w:1.95,l:4.9,h:1.78,seats:4,top:26,power:7,turn:.5},
  Boat:{w:2.1,l:5.6,h:1.25,seats:4,top:15,power:4.5,turn:.5,float:true}
}
// Parking order of the wheeled kinds, shared by the browser and the room
// server. Append only. Boats are moored by name, never taken from this order.
export const kinds=['Car','Bike','Truck','Pickup']
// A hull needs this much water and rides with its keel this far under.
export const draft=.3,keel=.25
export function vehicle(kind,x,y,z,yaw=Math.PI){
  const spawn={x,y,z,yaw}
  return {kind,...types[kind],spawn,...spawn,hp:100,speed:0,steer:0,seat:-1,wheel:0,bank:0,slope:0}
}
export function resetVehicle(v){
  Object.assign(v,v.spawn,{speed:0,steer:0,hp:100,seat:-1,wheel:0,bank:0,slope:0})
}
export function seat(v,n){
  if(!v.hp||!Number.isInteger(n)||n<0||n>=v.seats||Math.abs(v.speed)>.3)return false
  v.seat=n;return true
}
// Separation along the two world axes and the two body axes.
export function overlaps(v,b){
 const [x,y,z,w,h,d,,roof]=b
 if(y+h/2<v.y+.19||y-h/2>v.y+v.h)return false
 const c=Math.cos(v.yaw),s=Math.sin(v.yaw),a=Math.abs(c),f=Math.abs(s)
 const dx=x-v.x,dz=z-v.z
 if(roof){
   if(2*Math.abs(dx)>=w+a*v.w+f*v.l||2*Math.abs(dz)>=d+f*v.w+a*v.l)return false
   return roof.some(([u,vv,t,a,b,c])=>overlaps(v,[x+u,y+vv,z+t,a,b,c]))
 }
 return 2*Math.abs(dx)<w+a*v.w+f*v.l&&2*Math.abs(dz)<d+f*v.w+a*v.l&&
   2*Math.abs(dx*c-dz*s)<v.w+a*w+f*d&&2*Math.abs(dx*s+dz*c)<v.l+f*w+a*d
}
export function vehiclesOverlap(v,w){
  const dx=v.x-w.x,dz=v.z-w.z,c=Math.cos(w.yaw),s=Math.sin(w.yaw)
  return overlaps({...v,x:dx*c-dz*s,z:dx*s+dz*c,yaw:v.yaw-w.yaw},
    [0,w.y+w.h/2,0,w.w,w.h,w.l])
}
export function drive(v,throttle,turn,brake,ground,blocked){
  const driver=v.seat===0&&v.hp>0
  if(!driver){throttle=0;turn=0;brake=true}
  const delta=1/60
  // A rudder answers slowly, and water neither grips nor brakes like a road.
  const hull=!!v.float
  v.steer+=(turn*v.turn-v.steer)*(hull?.06:.16)
  const drag=brake?(hull?8:18):throttle?0:(hull?1.4:3.5)
  v.speed=Math.sign(v.speed)*Math.max(0,Math.abs(v.speed)-drag*delta)||0
  if(!brake)v.speed=Math.min(v.top,Math.max(hull?-4:-8,v.speed+throttle*delta*(v.speed*throttle<0?(hull?7:14):v.power)))
  const length=v.speed*delta
  const yaw=v.yaw-length*Math.tan(v.steer)/(v.l*.72)/(1+Math.abs(v.speed)*.052)
  const x=v.x-length*Math.sin(yaw),z=v.z-length*Math.cos(yaw)
  const y=ground(x,z)
  const next={...v,x,z,y,yaw}
  const aground=!Number.isFinite(y)
  if(aground||Math.abs(y-v.y)>.18+Math.abs(length)*.64||blocked(next)){
    // A hull runs softly onto the beach. Only a solid obstacle hurts it.
    const impact=hull&&aground?0:Math.max(0,Math.round((Math.abs(v.speed)-4)*3))
    v.speed=0;v.hp=Math.max(0,v.hp-impact);v.bank=0
    return impact
  }
  // The bow lifts with speed and the hull leans into its turn.
  if(hull)v.slope+=(.1*Math.min(1,Math.max(0,v.speed)/v.top)-v.slope)*.05
  else if(Math.abs(length)>.02)v.slope+=(Math.atan((y-v.y)/length)-v.slope)*.22
  Object.assign(v,{x,y,z,yaw})
  v.bank=v.kind==='Bike'?-v.steer*Math.min(1,Math.abs(v.speed)/9):hull?-v.steer*.45*Math.min(1,Math.abs(v.speed)/8):0
  v.wheel+=length/.35
  return 0
}
export function exitPoint(v,valid){
  if(Math.abs(v.speed)>.6)return null
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw)
  for(const side of [-1,1])for(const t of [0,.3,-.3]){
    const u=side*(v.w/2+.7),a=t*v.l
    const p=valid(v.x+c*u+s*a,v.z-s*u+c*a)
    if(p)return p
  }
  // A beached hull can also be left over its bow or stern.
  if(v.float)for(const a of [-v.l/2-.7,v.l/2+.7]){
    const p=valid(v.x+s*a,v.z+c*a)
    if(p)return p
  }
  return null
}
