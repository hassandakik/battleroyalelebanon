// Original fixed-clock district transport. Geometry-free shared route rules.
import {drop} from './drill.js'
export function flight(level,field,seed){
 const c=field.center(field.closest(0,0)),limit=field.half-16
 const inside=(x,z)=>Math.abs(x)<=limit&&Math.abs(z)<=limit&&(!level.inside||level.inside(x,z))&&field.ground(x,z)+(level.site?.base??0)>=.4
 let best=null
 for(let i=0;i<16;i++){
   const a=((Math.imul(seed,0x9e3779b1)>>>0)%360)*Math.PI/180+i*Math.PI/16,x=Math.sin(a),z=Math.cos(a)
   let l=0,r=0
   for(const d of [-1,1]){
     let n=0
     while(n+8<=limit&&inside(c.x+x*(n+8)*d,c.z+z*(n+8)*d))n+=8
     if(d<0)l=n;else r=n
   }
   if(!best||l+r>best.l+best.r)best={x,z,l,r}
 }
 const {x,z,l,r}=best
 if(l+r<32)return null // Unusually narrow land: retain the existing air start.
 const start={x:c.x-x*l,z:c.z-z*l},end={x:c.x+x*r,z:c.z+z*r}
 let y=0
 for(let i=0;i<=Math.ceil((l+r)/4);i++){
   const f=i/Math.ceil((l+r)/4)
   y=Math.max(y,field.ground(start.x+(end.x-start.x)*f,start.z+(end.z-start.z)*f))
 }
 return {start,end,y:Math.ceil(y+drop.height+12),until:240}
}
export function flightAt(route,t){
 const f=Math.max(0,Math.min(1,t/route.until))
 return {x:route.start.x+(route.end.x-route.start.x)*f,y:route.y,z:route.start.z+(route.end.z-route.start.z)*f}
}
export function exitAt(route,t,field){
 const p=flightAt(route,t),q=field.center(field.closest(p.x,p.z))
 return {...q,y:p.y}
}
