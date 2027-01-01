export const types={
  Car:{w:1.85,l:4,h:1.46,seats:4,top:29,power:8,turn:.56},
  Bike:{w:.74,l:2.08,h:1.15,seats:2,top:34,power:11,turn:.52,thirst:.6,saddle:true},
  Truck:{w:2.35,l:5.8,h:2.74,seats:2,top:21,power:5,turn:.44,thirst:1.4},
  Pickup:{w:1.95,l:4.9,h:1.78,seats:4,top:26,power:7,turn:.5},
  Boat:{w:2.1,l:5.6,h:1.25,seats:4,top:15,power:4.5,turn:.5,float:true,thirst:.6},
  Helicopter:{w:2.2,l:6.4,h:2.6,seats:4,top:28,power:7,turn:1.5,fly:true,thirst:1.3},
  // A quad bike: two astride, quick off the mark, and with the clearance to
  // ride over kerbs, ledges and broken ground that stop a car.
  Quad:{w:1.25,l:2.05,h:1.2,seats:2,top:27,power:13,turn:.6,clear:.4,thirst:.7,saddle:true}
}
// Parking order of the wheeled kinds, shared by the browser and the room
// server. Append only. Boats, helicopters and quad bikes are placed by name,
// never taken from this order.
export const kinds=['Car','Bike','Truck','Pickup']
// Bodies a Car can wear, by number: the saloon everybody knows, a hatchback,
// a sport utility and a van. They drive alike and seat four. Only the height
// of the body differs, and both sides build it from the same number.
export const bodies=[{name:'Car'},{name:'Hatchback'},{name:'SUV',h:1.7},{name:'Van',h:1.9}]
// What the driver reads on the dashboard.
export const label=v=>v.body?bodies[v.body].name:v.kind
export const wheeled=v=>!v.float&&!v.fly
// Riders of these are seen on them: in a saddle or in an open boat.
export const astride=v=>!!v&&(!!v.saddle||!!v.float)
// A hull needs this much water and rides with its keel this far under.
export const draft=.3,keel=.25
export function vehicle(kind,x,y,z,yaw=Math.PI,body=0){
  const spawn={x,y,z,yaw},style=kind==='Car'&&bodies[body]?body:0
  return {kind,...types[kind],...(style?{body:style,h:bodies[style].h||types.Car.h}:{}),spawn,...spawn,hp:100,speed:0,steer:0,seat:-1,wheel:0,bank:0,slope:0,...(types[kind].fly?{lift:0,aloft:false}:{})}
}
export function resetVehicle(v){
  Object.assign(v,v.spawn,{speed:0,steer:0,hp:100,seat:-1,wheel:0,bank:0,slope:0},v.fly?{lift:0,aloft:false}:null)
}
export function seat(v,n){
  if(!v.hp||!Number.isInteger(n)||n<0||n>=v.seats||Math.abs(v.speed)>.3)return false
  v.seat=n;return true
}
// Fuel is a percentage of a full tank. A vehicle without a level, as in free
// roam, never runs dry. One step at this much effort, from 0 to 1, burns for
// the work of the engine and for the distance covered; `thirst` scales it.
export function spend(v,effort){
  if(v.fuel>0)v.fuel=Math.max(0,v.fuel-(.2*Math.min(1,effort)+.011*Math.abs(v.speed))*(v.thirst||1)/60)
}
// A solid whose top is less than this above the chassis carries it
// instead of stopping it.
const step=.19
// Separation along the two world axes and the two body axes.
export function overlaps(v,b){
 const [x,y,z,w,h,d,,roof]=b
 if(y+h/2<v.y+step||y-h/2>v.y+v.h)return false
 const c=Math.cos(v.yaw),s=Math.sin(v.yaw),a=Math.abs(c),f=Math.abs(s)
 const dx=x-v.x,dz=z-v.z
 if(roof){
   if(2*Math.abs(dx)>=w+a*v.w+f*v.l||2*Math.abs(dz)>=d+f*v.w+a*v.l)return false
   return roof.some(([u,vv,t,a,b,c])=>overlaps(v,[x+u,y+vv,z+t,a,b,c]))
 }
 return 2*Math.abs(dx)<w+a*v.w+f*v.l&&2*Math.abs(dz)<d+f*v.w+a*v.l&&
   2*Math.abs(dx*c-dz*s)<v.w+a*w+f*d&&2*Math.abs(dx*s+dz*c)<v.l+f*w+a*d
}
// The highest of `floor` and every solid under the chassis that it could
// stand on from its present height: exactly the ones overlaps() lets pass
// beneath it. A roof group counts by its parts, as it does for overlaps().
export function support(v,boxes,floor){
 const under={...v,y:-1e9,h:2e9}
 let top=floor
 for(const b of boxes){
   const [x,y,z,,h,,,roof]=b
   if(roof){
     if(!overlaps(under,[x,y,z,b[3],h,b[5]]))continue
     for(const [u,vv,t,a,e,c] of roof){
       const high=y+vv+e/2
       if(high>top&&high<v.y+step&&overlaps(under,[x+u,y+vv,z+t,a,e,c]))top=high
     }
   }else{
     const high=y+h/2
     if(high>top&&high<v.y+step&&overlaps(under,b))top=high
   }
 }
 return top
}
export function vehiclesOverlap(v,w){
  const dx=v.x-w.x,dz=v.z-w.z,c=Math.cos(w.yaw),s=Math.sin(w.yaw)
  return overlaps({...v,x:dx*c-dz*s,z:dx*s+dz*c,yaw:v.yaw-w.yaw},
    [0,w.y+w.h/2,0,w.w,w.h,w.l])
}
export function drive(v,throttle,turn,brake,ground,blocked){
  const driver=v.seat===0&&v.hp>0
  if(!driver){throttle=0;turn=0;brake=true}
  // An empty tank stops the engine. It still steers, rolls and brakes.
  else if(v.fuel<=0)throttle=0
  else spend(v,Math.abs(throttle))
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
  // What it can mount in one step: a quad has more clearance than a car.
  if(aground||Math.abs(y-v.y)>(v.clear||.18)+Math.abs(length)*.64||blocked(next)){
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
// Where the skids of an aircraft touch: its middle and four corners.
export function skids(v){
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw),u=v.w*.42,a=v.l*.3
  return [[v.x,v.z],...[[-u,-a],[u,-a],[-u,a],[u,a]].map(([u,a])=>[v.x+c*u+s*a,v.z-s*u+c*a])]
}
export const climb=6,sink=4,ceiling=120
// One fixed step of an aircraft. `hand` is the pilot's {throttle,turn,rise},
// each from -1 to 1, or null when nobody holds the controls: then it stops
// and sinks at a rate its riders survive. deck(pose) is the height of the
// ground, water or roof under a pose and blocked(pose) tells whether a wall
// or another vehicle is in its way, or answers 'edge' at the unseen edge of
// the match, which stops it without harm. Returns the damage of a hard hit,
// like drive().
export function fly(v,hand,deck,blocked){
  // Out of fuel it comes down as it does with nobody at the controls.
  if(v.hp<=0||v.fuel<=0)hand=null
  const delta=1/60,{throttle=0,turn=0,rise=0}=hand||{}
  // Holding it in the air costs fuel even when it hangs still.
  if(hand)spend(v,Math.max(Math.abs(throttle),Math.abs(rise),v.aloft?.5:0))
  const here=deck(v),under=Number.isFinite(here)?here:v.y
  // Standing on its skids it neither rolls nor turns. Ground that comes up
  // under it at speed carries it along until it slows.
  const landed=v.y-under<.3&&Math.abs(v.speed)<3,drag=landed?18:!hand?9:throttle?0:5
  v.steer+=((landed?0:turn)-v.steer)*.12
  v.speed=Math.sign(v.speed)*Math.max(0,Math.abs(v.speed)-drag*delta)||0
  if(!landed&&throttle)v.speed=Math.min(v.top,Math.max(-8,v.speed+throttle*delta*(v.speed*throttle<0?12:v.power)))
  const length=v.speed*delta
  let yaw=v.yaw-v.steer*v.turn*delta/(1+Math.abs(v.speed)*.03)
  let x=v.x-length*Math.sin(yaw),z=v.z-length*Math.cos(yaw)
  let floor=x===v.x&&z===v.z&&yaw===v.yaw?under:deck({...v,x,z,yaw}),impact=0
  function strike(soft){
    const hit=soft?0:Math.max(0,Math.round((Math.abs(v.speed)-4)*3))
    impact+=hit;v.speed=0;v.hp=Math.max(0,v.hp-hit);x=v.x;z=v.z;yaw=v.yaw;floor=under
  }
  // Ground that rises gently lifts the skids over it. A hillside stops the
  // aircraft where it is, as a wall does.
  if(!Number.isFinite(floor)||floor-v.y>.18+Math.abs(length)*.64)strike()
  // Up, down or holding its height. Near the ground every descent is eased
  // into a soft touchdown, and the ceiling follows the ground below.
  const height=v.y-floor,soft=1.2+Math.max(0,height)*.9
  const want=!hand?-Math.min(sink,soft):height>ceiling+.5?-3:rise>0?(height<ceiling?climb*rise:0):rise<0?rise*Math.min(climb,soft):0
  v.lift+=Math.max(-9*delta,Math.min(9*delta,want-v.lift))
  const level=()=>{
    const y=Math.max(floor,v.y+v.lift*delta)
    // The last two centimetres are a touchdown.
    return v.lift>0&&y>floor+ceiling?Math.max(v.y,floor+ceiling):v.lift<=0&&y<=floor+.02?floor:y
  }
  let y=level()
  const wall=blocked({...v,x,y,z,yaw})
  if(wall){
    // It may still rise or settle where it stands.
    strike(wall==='edge');y=level()
    if(blocked({...v,y})){y=v.y;v.lift=0}
  }
  if(v.lift<0&&y<=floor||v.lift>0&&y>=floor+ceiling)v.lift=0
  Object.assign(v,{x,y,z,yaw})
  v.aloft=y>floor
  // The nose dips with speed and the body leans into its turn.
  v.slope+=(-.26*v.speed/v.top-v.slope)*.08
  v.bank+=(-v.steer*.34*Math.min(1,Math.abs(v.speed)/9)-v.bank)*.1
  return impact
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
