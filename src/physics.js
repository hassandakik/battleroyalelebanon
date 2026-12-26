import R from '@dimforge/rapier3d-compat'
export const step=1/60
export const ready=R.init()
export function advance(accumulator,seconds,update){
  // Bound catch-up after a long stall. The epsilon avoids losing one
  // tick to round-off when a display interval is exactly two steps.
  const total=accumulator+Math.max(0,Math.min(.15,seconds))
  const ticks=Math.floor((total+1e-10)/step)
  for(let tick=0;tick<ticks;tick++)update()
  return {ticks,remaining:Math.max(0,total-ticks*step)}
}

export function simulation(boxes,bounds=null,level={}){
  const world=new R.World({x:0,y:-20,z:0})
  world.timestep=step
  for(const [x,y,z,w,h,d,pitch=0] of boxes){
    const box=R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z)
    if(pitch)box.setRotation({x:Math.sin(pitch/2),y:0,z:0,w:Math.cos(pitch/2)})
    world.createCollider(box)
  }
  for(const {vertices,indices} of level.tiles||[]){
    world.createCollider(R.ColliderDesc.trimesh(vertices,indices,R.TriMeshFlags.FIX_INTERNAL_EDGES))
  }
  const doors=(level.doors||[]).map(d=>{
    const [x,y,z,w,h,depth]=d.shape
    const collider=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,depth/2).setTranslation(x,y,z))
    return {d,collider}
  })
  const spawn={x:0,y:1,z:8}
  const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,8))
  const capsule=world.createCollider(R.ColliderDesc.capsule(.55,.32),body)
  const probe=new R.Ray(spawn,{x:0,y:-1,z:0})
  const controller=world.createCharacterController(.015)
  controller.setMaxSlopeClimbAngle(Math.PI/4)
  controller.setMinSlopeSlideAngle(Math.PI/4)
  controller.enableSnapToGround(.14)
  controller.enableAutostep(.25,.18,false)
  let vertical=0,ground=false
  let buffer=0,grace=0
  function nearby(){
    const p=body.translation()
    return doors.find(({d})=>{
      const [x,y,z]=d.shape
      return Math.abs(p.y-y)<1.35&&Math.hypot(p.x-x,p.z-z)<2.4
    })
  }
  function setDoor({d,collider},open){
    d.open=open
    collider.setEnabled(!open)
    if(d.mesh)d.mesh.visible=!open
    world.step()
  }
  world.step()
  return {
    nearby:()=>nearby()?.d,
    interact(){
      const entry=nearby()
      if(!entry)return false
      const {d}=entry,p=body.translation()
      const [x,,z,w,,depth]=d.shape
      if(d.open&&Math.abs(p.x-x)<w/2+.36&&Math.abs(p.z-z)<depth/2+.36)return false
      setDoor(entry,!d.open)
      return true
    },
    position:()=>body.translation(),
    grounded:()=>ground,
    clearance(){
      if(ground)return 0
      probe.origin=body.translation()
      const hit=world.castRay(probe,1.5,false,undefined,undefined,capsule)
      return hit?Math.max(0,hit.timeOfImpact-.885):1
    },
    support(){
      if(!ground)return null
      const p=body.translation()
      probe.origin=p
      const hit=world.castRayAndGetNormal(probe,1.2,false,undefined,undefined,capsule)
      if(!hit||hit.normal.y<.7)return null
      return {height:p.y-hit.timeOfImpact,normal:hit.normal}
    },
    reset(){for(const door of doors)if(door.d.open)setDoor(door,false);body.setTranslation(spawn,true);vertical=buffer=grace=0;ground=false;world.step()},
    tick(x,z,jump){
      // Retain a tap through landing and tolerate a single short ledge step.
      buffer=jump?.14:Math.max(0,buffer-step)
      grace=ground?.08:Math.max(0,grace-step)
      if(buffer>0&&grace>0){
        vertical=7
        buffer=grace=0
      }
      vertical-=20*step
      controller.computeColliderMovement(capsule,{x:x*step,y:vertical*step,z:z*step})
      const delta=controller.computedMovement(),p=body.translation()
      ground=controller.computedGrounded()
      if(ground||vertical>0&&delta.y<vertical*step-.001)vertical=0
      // A jumping capsule may clear a railing from a nearby obstacle.
      // Keep the training course contained even on a glancing corner hit.
      const next={x:p.x+delta.x,y:p.y+delta.y,z:p.z+delta.z}
      if(bounds){
        next.x=Math.max(-bounds.x,Math.min(bounds.x,next.x))
        next.z=Math.max(-bounds.z,Math.min(bounds.z,next.z))
      }
      body.setNextKinematicTranslation(next)
      world.step()
      if(body.translation().y < (level.fall??-6))this.reset()
    },
    dispose:()=>world.free()
  }
}
