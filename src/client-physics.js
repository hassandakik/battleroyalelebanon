// Keep the authority's physics hot path byte-for-byte separate from browser
// memoization. The public read-only operations below never advance the world.
// Invalidate around every other operation (including future API methods).
import * as R from '@dimforge/rapier3d-compat'
import {simulation} from './physics.js'
// Only these mutators are known not to change the door list or enabled flags.
// tick may call the wrapped reset on a fall, which invalidates separately.
const doorNeutral=new Set(['stream','shift','vehicle','cameraSweep','dismount','teleport','nudge','crouch','lie','stance','vault','tick'])
const doorMutators=new Set(['reset','interact','addDoors','removeDoors'])
const reads=new Set(['position','grounded','crouched','prone','sliding','vaulting','counts','nearby','aboard','clearance','support','ray','free','landing'])
// A door is watched by its open flag and a lift by its height.
const mark=d=>d.lift?d.lift.at:!!d.open
export function clientSimulation(...args){
 const sim=simulation(...args),read=sim.position
 let pose=null,watched=[...(args[2]?.doors||[])],lastDoors=null,knownDoors=true
 const disableDoors=()=>{knownDoors=false;watched=[];lastDoors=null}
 sim.position=()=>{
   const p=pose??=read()
   return new R.Vector3(p.x,p.y,p.z)
 }
 const pollDoors=sim.doors
 sim.doors=function(){
   pose=null
   if(knownDoors&&lastDoors){
     let i=0
     while(i<watched.length&&mark(watched[i])===lastDoors[i])i++
     if(i===watched.length)return
   }
   lastDoors=null
   try{
     pollDoors.call(this)
     if(knownDoors)lastDoors=watched.map(mark)
   }finally{pose=null}
 }
 for(const [key,fn] of Object.entries(sim)){
   if(typeof fn!=='function'||key==='doors'||reads.has(key))continue
   const changesDoors=doorMutators.has(key),neutral=doorNeutral.has(key)
   const adding=key==='addDoors',removing=key==='removeDoors'
   sim[key]=function(...args){
     pose=null
     if(changesDoors)lastDoors=null
     else if(!neutral)disableDoors()
     try{
       const result=fn.apply(this,args)
       if(knownDoors&&(adding||removing)){
         // The live API also accepts iterables. Do not consume them twice or
         // assume a list after a partial failure; fall back to normal polling.
         if(!Array.isArray(args[0]))disableDoors()
         else if(adding)for(const d of args[0])watched.push(d)
         else{const retired=new Set(args[0]);watched=watched.filter(d=>!retired.has(d))}
       }
       return result
     }catch(error){
       if(changesDoors)disableDoors()
       throw error
     }finally{
       if(changesDoors)lastDoors=null
       pose=null
     }
   }
 }
 return sim
}
