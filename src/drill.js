// One 60 Hz tick of a person's movement. The browser and the room server run
// the same functions on the same commands, so both reach the same position.
import {windowAt} from './stream.js'
export const drop={height:165,open:45}
// Ease back to the normal field view before roofs can interrupt descent.
export function dropView(clearance){
 const t=Math.min(1,Math.max(0,(clearance-30)/100))
 return t*t*(3-2*t)
}
// Keep local storm visibility after the camera has levelled; use the
// landing surface rather than the terrain below a rooftop.
export const dropMist=height=>dropView(30+height*2)
export function landingHeight(sim,p,ground){
 const reach=sim.ray(p,{x:0,y:-1,z:0},400)
 return Math.max(0,(Number.isFinite(reach)?reach:p.y-ground(p.x,p.z))-.9)
}
// Start over land inside the match area, facing the first circle's center.
export function approach(level,angle){
 const r=130*Math.min(3,level.scale||1)
 for(let i=0;i<24;i++,angle+=Math.PI/12)if(!level.inside||level.inside(r*Math.sin(angle),r*Math.cos(angle)))break
 return {angle,x:r*Math.sin(angle),z:r*Math.cos(angle)}
}
// Speed changes per tick. Full sprint takes 0.13 s on the ground, so a press
// still answers on its first tick. Steering in the air is weaker.
const grip=1,drift=.35
export const slide={ticks:48,rest:90,from:10,to:3,need:6.5}
// Move with the stored velocity and keep the speed actually covered, which is
// zero against a wall whatever the input asks for.
function travel(sim,m,jump,sliding){
 const {x,z}=sim.position()
 sim.tick(m.x,m.z,jump,sliding)
 const p=sim.position()
 m.pace=Math.hypot(p.x-x,p.z-z)*60
}
export function walk(sim,{a,b,run,yaw,jump}){
 const m=sim.motion,c=Math.cos(yaw),s=Math.sin(yaw)
 if(m.rest)m.rest--
 // Jumping out of a slide needs the headroom to stand.
 if(m.slide&&jump)sim.crouch(false)
 if(m.slide){
   const v=(slide.to+(slide.from-slide.to)*m.slide/slide.ticks)/Math.hypot(m.x,m.z)
   m.x*=v;m.z*=v
   travel(sim,m,false,true)
   // A wall ends the slide. At its end a held sprint returns to the feet.
   m.slide=m.pace<Math.hypot(m.x,m.z)/2?0:m.slide-1
   if(!m.slide&&run&&(a||b))sim.crouch(false)
   return
 }
 const speed=(sim.crouched()?2.3:run?8:4.5)/Math.max(1,Math.hypot(a,b))
 const dx=(a*c+b*s)*speed-m.x,dz=(b*c-a*s)*speed-m.z
 const part=Math.min(1,(sim.grounded()?grip:drift)/(Math.hypot(dx,dz)||1))
 m.x+=dx*part;m.z+=dz*part
 travel(sim,m,jump)
}
// The crouch control slides at sprinting speed. The rest period and the
// falling speed keep repeated slides slower than running.
export function duck(sim){
 const m=sim.motion,down=!sim.crouched()
 const quick=down&&!m.rest&&sim.grounded()&&m.pace>slide.need
 if(!sim.crouch(down))return false
 if(quick){m.slide=slide.ticks;m.rest=slide.rest}
 return true
}
// flags.chute stays open once pulled. Returns true on touchdown.
export function glide(sim,ground,limit,inside,{a,b,yaw,jump},flags){
 const p=sim.position(),chute=flags.chute
 const speed=(chute?9:15)/60/Math.max(1,Math.hypot(a,b)),c=Math.cos(yaw),s=Math.sin(yaw)
 const bound=v=>Math.max(-limit,Math.min(limit,v))
 const next={x:bound(p.x+(a*c+b*s)*speed),y:p.y-(chute?7:25)/60,z:bound(p.z+(b*c-a*s)*speed)}
 if(inside&&!inside(next.x,next.z)||!sim.free({...next,y:p.y})){next.x=p.x;next.z=p.z}
 const reach=sim.ray({x:next.x,y:p.y,z:next.z},{x:0,y:-1,z:0},400)
 const floor=Number.isFinite(reach)?p.y-reach:ground(next.x,next.z)
 if(jump||p.y-floor<drop.open)flags.chute=true
 // A centre ray alone misses rounded capsule contact on roof slopes and
 // ledges. Use the same sweep on the browser and authoritative server.
 const contact=sim.landing({x:next.x,y:p.y,z:next.z},p.y-next.y)
 if(Number.isFinite(contact)){
   sim.teleport({...next,y:p.y-contact});return true
 }
 if(next.y-.9<=floor&&!Number.isFinite(reach)){sim.teleport({...next,y:floor+.9});return true}
 if(!sim.free(next))return true
 sim.teleport(next)
 return false
}
// Keep nearby terrain and walls solid without any drawing.
export function residency(level,sim){
 let x=Infinity,z=Infinity
 return p=>{
   if(Math.hypot(x-p.x,z-p.z)<9)return
   x=p.x;z=p.z
   sim.stream(new Set(windowAt(level.tiles,p)),p)
 }
}
// Nearest case within reach and not behind a wall.
export function reachable(sim,crates){
 const p=sim.position()
 return crates.find(c=>{
   const x=c.x-p.x,y=c.y+.33-p.y,z=c.z-p.z,d=Math.hypot(x,y,z)
   return d<2.55&&d<=sim.ray(p,{x:x/d,y:y/d,z:z/d},2.55)+.01
 })
}
