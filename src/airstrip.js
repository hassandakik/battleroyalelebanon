// Stands for light planes, shared by the browser and the room server: open
// ground with a long, straight, gentle run ahead of the nose to take off
// along, clear of every other vehicle and of each other.
import {types,skids,overlaps} from './motor.js'
import {surface} from './helipad.js'
const kind='Plane'
// Metres of run ahead of the stand, and how far to each side must be open.
export const run=120,verge=5
export function airstrips(level,grid,seed,taken=[],count=level.planes??0){
 const {lanes}=grid,list=[]
 if(!count||!lanes.length)return list
 const ground=surface(level),edge=grid.half-30
 // Its own seeded sequence, so everything set out before keeps its own.
 let s=(seed^0x510e527f)>>>0
 const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<6000&&list.length<count;i++){
   const {x,z}=grid.center(lanes[Math.floor(random()*lanes.length)]),yaw=random()*Math.PI*2
   const fx=-Math.sin(yaw),fz=-Math.cos(yaw),at=d=>[x+fx*d,z+fz*d]
   if(Math.hypot(x,z)<40||list.some(p=>Math.hypot(p.x-x,p.z-z)<(i<4000?420:120)))continue
   // Nothing parked on the stand or anywhere along the run.
   if(taken.some(p=>{
     const d=Math.max(-12,Math.min(run,(p.x-x)*fx+(p.z-z)*fz)),[u,w]=at(d)
     return Math.hypot(p.x-u,p.z-w)<16
   }))continue
   // Open ground the whole way, rising or falling only gently.
   let open=true,last=ground(x,z)
   const first=last
   for(let d=-9;d<=run&&open;d+=3){
     const [u,w]=at(d),y=ground(u,w)
     open=Math.max(Math.abs(u),Math.abs(w))<=edge&&Math.abs(y-last)<=.4&&Math.abs(y-first)<=5&&
       [-verge,0,verge].every(o=>grid.walkable(u-fz*o,w+fx*o))
     last=y
   }
   // Beyond it the land does not stand in the way of the climb.
   for(let d=run+10;d<=run+200&&open;d+=10){
     const [u,w]=at(d)
     if(Math.max(Math.abs(u),Math.abs(w))<=grid.half)open=ground(u,w)<=last+(d-run)*.15+3
   }
   if(!open)continue
   // A post or a trunk is thinner than a cell of the grid: nothing solid
   // stands where the wings pass on the run, or in the climb beyond it.
   const near=(grid.solids||[]).filter(b=>{
     const dx=b[0]-x,dz=b[2]-z,along=dx*fx+dz*fz,reach=Math.hypot(b[3],b[5])/2
     return along>-12-reach&&along<run+200+reach&&Math.abs(dz*fx-dx*fz)<verge+reach
   })
   if(near.length){
     const wide={...types[kind],w:verge*2,yaw}
     for(let d=-9;d<=run+200&&open;d+=d<run?2:4){
       const [u,w]=at(d),y=d<=run?ground(u,w):last+(d-run)*.15
       wide.x=u;wide.z=w;wide.y=y;wide.h=d<=run?types[kind].h:10
       open=!near.some(b=>overlaps(wide,b))
     }
     if(!open)continue
   }
   const pose={...types[kind],x,z,yaw}
   list.push({x,z,y:Math.max(...skids(pose).map(([u,w])=>ground(u,w))),yaw,kind})
 }
 return list
}
