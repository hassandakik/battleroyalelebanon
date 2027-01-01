// Berths for boats, shared by the browser and the room server: afloat in
// wading depth, bow to the open sea, a gentle walk from open ground.
import {types,draft,keel} from './motor.js'
const berths=new WeakMap()
function survey(level,grid){
 const {l}=types.Boat,limit=grid.half-26,found=[]
 for(let x=-limit;x<=limit;x+=6)for(let z=-limit;z<=limit;z+=6){
   if(level.inside(x,z))continue
   const d=level.sea(x,z)
   if(d<draft+.05||d>.55)continue
   const gx=level.sea(x+2,z)-level.sea(x-2,z),gz=level.sea(x,z+2)-level.sea(x,z-2),g=Math.hypot(gx,gz)
   if(g<.02)continue
   // Room to leave forwards, and every metre from open ground is legal.
   const ux=gx/g,uz=gz/g
   if(level.sea(x+ux*l,z+uz*l)<draft||level.sea(x+ux*l*2.5,z+uz*l*2.5)<draft)continue
   const c=grid.center(grid.closest(x,z)),far=Math.hypot(c.x-x,c.z-z)
   if(far>45)continue
   let clear=true
   for(let t=1;t<far&&clear;t++)clear=level.ashore(c.x+(x-c.x)*t/far,c.z+(z-c.z)*t/far)
   if(clear)found.push({x,z,y:level.waterline-keel,yaw:Math.atan2(-ux,-uz),kind:'Boat'})
 }
 return found
}
// Uses its own seeded sequence, so road parking keeps the match's.
export function moorings(level,grid,seed,count=level.boats||0){
 if(!level.sea||!count)return []
 let found=berths.get(grid)
 if(!found)berths.set(grid,found=survey(level,grid))
 let s=(seed^0x51ed270b)>>>0
 const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296),list=[]
 for(let i=0;i<400&&list.length<count&&found.length;i++){
   const p=found[Math.floor(random()*found.length)]
   if(!list.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<(i<300?140:30)))list.push({...p})
 }
 return list
}
