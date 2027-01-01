// Stands for helicopters, shared by the browser and the room server: open,
// level, walkable ground with room for the rotor, away from every other
// vehicle and from each other.
import {types,skids,overlaps} from './motor.js'
const kind='Helicopter',clear=9
// The ground as an aircraft meets it: the land as it is drawn, or still water.
export function surface(level){
 const ground=level.bed||level.site.ground,sea=level.waterline
 return sea===undefined?ground:(x,z)=>Math.max(ground(x,z),sea)
}
export function helipads(level,grid,seed,taken=[],count=level.helis??1){
 const {lanes}=grid,list=[]
 if(!count||!lanes.length)return list
 const ground=surface(level),edge=grid.half-40
 // Its own seeded sequence, so parking, moorings, loot and landings keep theirs.
 let s=(seed^0x6a09e667)>>>0
 const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<600&&list.length<count;i++){
   const {x,z}=grid.center(lanes[Math.floor(random()*lanes.length)]),yaw=random()*Math.PI*2
   if(Math.max(Math.abs(x),Math.abs(z))>edge||Math.hypot(x,z)<30)continue
   if(taken.some(p=>Math.hypot(p.x-x,p.z-z)<24)||list.some(p=>Math.hypot(p.x-x,p.z-z)<(i<450?160:60)))continue
   // Open cells all round the rotor disc, and ground that is nearly flat under it.
   let open=true,low=Infinity,high=-Infinity
   for(let u=-clear;u<=clear&&open;u+=3)for(let w=-clear;w<=clear&&open;w+=3){
     if(Math.hypot(u,w)>clear+1)continue
     open=grid.walkable(x+u,z+w)
     const y=ground(x+u,z+w);low=Math.min(low,y);high=Math.max(high,y)
   }
   if(!open||high-low>1.2)continue
   const pose={...types[kind],x,z,yaw}
   pose.y=Math.max(...skids(pose).map(([u,w])=>ground(u,w)))
   // A trunk or a post can stand where four open cells meet. Not under the hull.
   if(grid.solids?.some(b=>overlaps(pose,b)))continue
   list.push({x,z,y:pose.y,yaw,kind})
 }
 return list
}
