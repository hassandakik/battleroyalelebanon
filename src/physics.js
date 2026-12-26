import R from '@dimforge/rapier3d-compat'
export const step=1/60
export const ready=R.init()
export function simulation(boxes){
  const world=new R.World({x:0,y:-20,z:0})
  world.timestep=step
  for(const [x,y,z,w,h,d] of boxes)
    world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z))
  const spawn={x:0,y:1,z:8}
  const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,8))
  const capsule=world.createCollider(R.ColliderDesc.capsule(.55,.32),body)
  const controller=world.createCharacterController(.015)
  controller.enableSnapToGround(.14)
  controller.enableAutostep(.25,.18,false)
  let vertical=0,ground=false
  world.step()
  return {
    position:()=>body.translation(),
    grounded:()=>ground,
    reset(){body.setTranslation(spawn,true);vertical=0;ground=false;world.step()},
    tick(x,z,jump){
      vertical=(jump&&ground?7:vertical)-20*step
      controller.computeColliderMovement(capsule,{x:x*step,y:vertical*step,z:z*step})
      const delta=controller.computedMovement(),p=body.translation()
      ground=controller.computedGrounded()
      if(ground||vertical>0&&delta.y<vertical*step-.001)vertical=0
      body.setNextKinematicTranslation({x:p.x+delta.x,y:p.y+delta.y,z:p.z+delta.z})
      world.step()
      if(body.translation().y < -6)this.reset()
    },
    dispose:()=>world.free()
  }
}
