// Keep the authority's physics hot path byte-for-byte separate from browser
// memoization. The public read-only operations below never advance the world.
// Invalidate around every other operation (including future API methods).
import * as R from '@dimforge/rapier3d-compat'
import {simulation} from './physics.js'
const reads=new Set(['position','grounded','crouched','vaulting','counts','nearby','clearance','support','ray','free','landing'])
export function clientSimulation(...args){
 const sim=simulation(...args),read=sim.position
 let pose=null
 sim.position=()=>{
   const p=pose??=read()
   return new R.Vector3(p.x,p.y,p.z)
 }
 for(const [key,fn] of Object.entries(sim)){
   if(typeof fn!=='function'||reads.has(key))continue
   sim[key]=function(...args){
     pose=null
     try{return fn.apply(this,args)}
     finally{pose=null}
   }
 }
 return sim
}
