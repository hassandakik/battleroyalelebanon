// Opt-in, worker-local Rapier instrumentation. Scope the wrappers to the
// synchronous game step, restoring both methods even when the step fails.
import * as R from '@dimforge/rapier3d-compat'
import {threadTime,cpuSince} from './thread-time.js'
const methods=[
 [R.World.prototype,'step','worldStep'],
 [R.KinematicCharacterController.prototype,'computeColliderMovement','controller']
]
export function solverProfile(run){
 const data={},saved=[]
 try{
   for(const [proto,name,key] of methods){
     const fn=proto[name],bucket=data[key]={calls:0,ms:0,maxMs:0,cpuMs:threadTime()===null?null:0}
     saved.push([proto,name,fn])
     proto[name]=function(...args){
       const start=performance.now(),cpu=threadTime()
       try{return fn.apply(this,args)}
       finally{
         const ms=performance.now()-start,used=cpuSince(cpu)
         bucket.calls++;bucket.ms+=ms;bucket.maxMs=Math.max(bucket.maxMs,ms)
         if(bucket.cpuMs!==null)bucket.cpuMs=used===null?null:bucket.cpuMs+used
       }
     }
   }
   run()
   return data
 }finally{for(const [proto,name,fn] of saved)proto[name]=fn}
}
