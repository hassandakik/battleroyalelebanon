// Opt-in, worker-local Rapier instrumentation. Scope the wrappers to the
// synchronous game step, restoring every wrapped method even when the step fails.
import * as R from '@dimforge/rapier3d-compat'
import {threadTime,cpuSince} from './thread-time.js'
const methods=[
 [R.World.prototype,'step','worldStep'],
 [R.KinematicCharacterController.prototype,'computeColliderMovement','controller']
]
const detailMethods=[
 [R.World.prototype,'createCollider','createCollider'],
 [R.World.prototype,'removeCollider','removeCollider'],
 [R.RigidBody.prototype,'translation','translation'],
 [R.RigidBody.prototype,'setNextKinematicTranslation','nextTranslation'],
 [R.KinematicCharacterController.prototype,'computedMovement','computedMovement'],
 [R.KinematicCharacterController.prototype,'computedGrounded','computedGrounded']
]
export function solverProfile(run,detail=false,terrainVertices){
 const data={},saved=[],bucket=()=>({calls:0,ms:0,maxMs:0,cpuMs:threadTime()===null?null:0})
 if(terrainVertices)for(const shape of ['terrain','roof','solid'])for(const action of ['Create','Remove'])
   data[shape+action]=bucket()
 function record(group,ms,used){
   group.calls++;group.ms+=ms;group.maxMs=Math.max(group.maxMs,ms)
   if(group.cpuMs!==null)group.cpuMs=used===null?null:group.cpuMs+used
 }
 try{
   for(const [proto,name,key] of detail?[...methods,...detailMethods]:methods){
     const fn=proto[name],group=data[key]=bucket()
     const action=terrainVertices&&(key==='createCollider'?'Create':key==='removeCollider'?'Remove':null)
     saved.push([proto,name,fn])
     proto[name]=function(...args){
       let kind
       if(action){
         const shape=args[0].shape
         kind=shape instanceof R.TriMesh?terrainVertices.has(shape.vertices)?'terrain':'roof':'solid'
       }
       const start=performance.now(),cpu=threadTime()
       try{return fn.apply(this,args)}
       finally{
         const ms=performance.now()-start,used=cpuSince(cpu)
         record(group,ms,used)
         if(kind)record(data[kind+action],ms,used)
       }
     }
   }
   run()
   return data
 }finally{for(const [proto,name,fn] of saved)proto[name]=fn}
}
