// Fuel for a match, shared by the browser and the room server: what every
// tank holds at the start, where the petrol stations stand, and how a vehicle
// that stops at one is filled.
const sequence=s=>()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
// How near a pump a vehicle must stand, what a tick of the match pours, and
// the level below which the driver is warned.
export const pumpReach=7.5,pour=.7,low=15
// Every tank starts between about a third and full. The levels come from a
// sequence of their own, so parking, loot and landings keep theirs.
export function fuelling(vehicles,seed){
 const random=sequence((seed^0x3c6ef372)>>>0)
 for(const v of vehicles)v.fuel=35+Math.floor(random()*66)
}
function gap(x,z,{a,b}){
 const ux=b.x-a.x,uz=b.z-a.z,n=ux*ux+uz*uz,t=n?Math.max(0,Math.min(1,((x-a.x)*ux+(z-a.z)*uz)/n)):0
 return Math.hypot(x-a.x-ux*t,z-a.z-uz*t)
}
// Forecourts beside roads wide enough to drive on: level, open ground clear
// of every vehicle that stands ready and well apart from each other. `yaw`
// is the heading of the road, which the canopy runs along.
export function stations(level,grid,seed,taken=[],count=level.pumps??Math.max(3,Math.round(2.5*(level.scale||1)))){
 const {site}=level,list=[],all=site.segments,roads=all.filter(s=>!s.grade&&s.width>=5&&Math.hypot(s.a.x-s.b.x,s.a.z-s.b.z)>12)
 if(!count||!roads.length)return list
 const random=sequence((seed^0x1f83d9ab)>>>0),apart=110*Math.sqrt(level.scale||1)
 for(let i=0;i<1200&&list.length<count;i++){
   const {a,b,width}=roads[Math.floor(random()*roads.length)],t=.25+random()*.5,side=random()<.5?-1:1
   const yaw=Math.atan2(a.x-b.x,a.z-b.z),c=Math.cos(yaw),s=Math.sin(yaw),off=side*(width/2+5)
   const x=a.x+(b.x-a.x)*t-site.origin.x+c*off,z=a.z+(b.z-a.z)*t-site.origin.z-s*off
   if(Math.max(Math.abs(x),Math.abs(z))>grid.half-30||list.some(p=>Math.hypot(p.x-x,p.z-z)<(i<800?apart:40))||taken.some(p=>Math.hypot(p.x-x,p.z-z)<16))continue
   // No other road runs through the forecourt.
   if(all.some(r=>gap(x+site.origin.x,z+site.origin.z,r)<r.width/2+4))continue
   // The whole forecourt is walkable and nearly level.
   let open=true,bottom=Infinity,top=-Infinity
   for(let u=-3;u<=3&&open;u+=3)for(let w=-6;w<=6&&open;w+=3){
     const px=x+c*u+s*w,pz=z-s*u+c*w,y=site.ground(px,pz)
     open=grid.walkable(px,pz);bottom=Math.min(bottom,y);top=Math.max(top,y)
   }
   if(open&&top-bottom<=1.1)list.push({x,y:site.ground(x,z),z,yaw})
 }
 return list
}
export const atPump=(pumps,v)=>!!pumps?.some(p=>Math.hypot(p.x-v.x,p.z-v.z)<pumpReach&&Math.abs(p.y-v.y)<3)
// One tick of the match: whatever stands still beside a pump, on its wheels
// or skids, takes fuel. A full tank takes about seven seconds.
export function refuel(vehicles,pumps){
 if(!pumps?.length)return
 for(const v of vehicles)if(v.fuel<100&&v.hp>0&&!v.aloft&&Math.abs(v.speed)<1&&atPump(pumps,v))v.fuel=Math.min(100,v.fuel+pour)
}
