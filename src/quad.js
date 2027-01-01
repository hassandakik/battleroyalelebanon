// Stands for quad bikes, shared by the browser and the room server: open
// ground off the roads, clear of every other vehicle and of each other, with
// a way to drive from there to the first vehicle parked on a road.
import {roadGap} from './parking.js'
const kind='Quad'
export function quadStands(level,grid,seed,taken=[],count=level.quads??2){
 const {lanes}=grid,{site}=level,list=[]
 if(!count||!lanes.length)return list
 const roads=site.segments,edge=grid.half-30,apart=90*Math.sqrt(level.scale||1)
 // Its own seeded sequence, so parking, moorings, helicopters, loot and landings keep theirs.
 let s=(seed^0x2b7e1516)>>>0
 const random=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
 for(let i=0;i<900&&list.length<count;i++){
   const {x,z}=grid.center(lanes[Math.floor(random()*lanes.length)]),yaw=random()*Math.PI*2
   if(Math.max(Math.abs(x),Math.abs(z))>edge||Math.hypot(x,z)<25)continue
   if(taken.some(p=>Math.hypot(p.x-x,p.z-z)<14)||list.some(p=>Math.hypot(p.x-x,p.z-z)<(i<600?apart:30)))continue
   // Where the map allows it, well off every road.
   if(i<600&&roads.some(r=>roadGap(x+site.origin.x,z+site.origin.z,r)<r.width/2+6))continue
   // Gentle ground under all four wheels.
   const y=site.ground(x,z)
   if([[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]].some(([u,w])=>Math.abs(site.ground(x+u,z+w)-y)>.6))continue
   // Not on an island of open ground with no way out for a vehicle.
   if(i<600&&taken.length&&!grid.path({x,z},taken[0],true).length)continue
   list.push({x,z,y,yaw,kind})
 }
 return list
}
