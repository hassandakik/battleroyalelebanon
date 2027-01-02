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
// 0 standing, 1 crouched, 2 prone, and how far the body's centre, eyes, muzzle
// and chest sit above its feet or centre in each posture.
export const posture=sim=>sim.prone?.()?2:+!!sim.crouched()
export const feet=[.885,.635,.365],eyes=[.68,.38,.1],muzzles=[.52,.27,.06],chests=[.45,.2,0]
// A downed player drags along the ground.
export const crawl=c=>({...c,a:c.a*.3,b:c.b*.3,run:false,jump:false})
export function walk(sim,{a,b,run,yaw,jump}){
 const speed=(run?8:4.5)/Math.max(1,Math.hypot(a,b)),c=Math.cos(yaw),s=Math.sin(yaw)
 sim.tick((a*c+b*s)*speed,(b*c-a*s)*speed,jump)
}
// flags.chute stays open once pulled. Returns true on touchdown.
// Holding Run dives: faster down, slower across. Jump opens the canopy, and
// high enough above the ground a second press cuts it away again.
export function glide(sim,ground,limit,inside,{a,b,yaw,jump,run},flags){
 const p=sim.position(),chute=flags.chute
 const speed=(chute?run?6:9:run?8:15)/60/Math.max(1,Math.hypot(a,b)),c=Math.cos(yaw),s=Math.sin(yaw)
 const bound=v=>Math.max(-limit,Math.min(limit,v))
 const next={x:bound(p.x+(a*c+b*s)*speed),y:p.y-(chute?run?12:7:run?40:25)/60,z:bound(p.z+(b*c-a*s)*speed)}
 if(inside&&!inside(next.x,next.z)||!sim.free({...next,y:p.y})){next.x=p.x;next.z=p.z}
 const reach=sim.ray({x:next.x,y:p.y,z:next.z},{x:0,y:-1,z:0},400)
 const floor=Number.isFinite(reach)?p.y-reach:ground(next.x,next.z)
 if(flags.wait>0)flags.wait--
 if(p.y-floor<drop.open)flags.chute=true
 else if(jump&&!flags.wait){flags.chute=!flags.chute;flags.wait=45}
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
// Whether a press of Jump would let go of the canopy now: only under it, high
// enough that it does not open by itself, and not in the moment after a press.
export function canCut(sim,ground,flags){
 if(!flags.chute||flags.wait>0)return false
 const p=sim.position(),reach=sim.ray(p,{x:0,y:-1,z:0},400)
 return (Number.isFinite(reach)?reach:p.y-ground(p.x,p.z))>=drop.open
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
