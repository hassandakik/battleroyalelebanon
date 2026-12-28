import * as R from '@dimforge/rapier3d-compat'
import {roofShapes} from './roof-shape.js'
export const step=1/60
export const ready=R.init()
export function advance(accumulator,seconds,update){
  // Bound catch-up after a long stall. The epsilon avoids losing one
  // tick to round-off when a display interval is exactly two steps.
  const total=accumulator+Math.max(0,Math.min(.15,seconds))
  const ticks=Math.floor((total+1e-10)/step)
  for(let tick=0;tick<ticks;tick++)update(tick===ticks-1)
  return {ticks,remaining:Math.max(0,total-ticks*step)}
}

export function simulation(boxes,bounds=null,level={}){
  const world=new R.World({x:0,y:-20,z:0})
  world.timestep=step
  let vehiclesMoved=false,origin=0
  function stepWorld(){
    world.step()
    vehiclesMoved=false
  }
  const active=new Map(),terrain=new Map()
  function solid([x,y,z,w,h,d,pitch=0,roof=0]){
    if(roof){
      let mesh=level.roofMeshes?.get(roof)
      if(!mesh){
        let pointCount=0,faceCount=0
        for(const b of roof){
          const [vertices,indices]=roofShapes[b[6]||0]
          pointCount+=vertices.length;faceCount+=indices.length
        }
        const points=new Float32Array(pointCount),faces=new Uint32Array(faceCount)
        let a=0,k=0
        for(const [u,v,t,w,h,d,kind=0] of roof){
          const [vertices,indices]=roofShapes[kind],offset=a/3
          for(let i=0;i<vertices.length;i+=3){
            points[a++]=u+w*vertices[i];points[a++]=v+h*vertices[i+1];points[a++]=t+d*vertices[i+2]
          }
          for(const i of indices)faces[k++]=offset+i
        }
        mesh=[points,faces];level.roofMeshes?.set(roof,mesh)
      }
      return world.createCollider(R.ColliderDesc.trimesh(...mesh,R.TriMeshFlags.FIX_INTERNAL_EDGES).setTranslation(x,y,z))
    }
    const box=R.ColliderDesc.cuboid(w/2,h/2,d/2).setTranslation(x,y,z)
    if(pitch)box.setRotation({x:Math.sin(pitch/2),y:0,z:0,w:Math.cos(pitch/2)})
    return world.createCollider(box)
  }
  if(!level.streaming)for(const b of boxes)solid(b)
  if(!level.streaming)for(const {vertices,indices} of level.tiles||[]){
    world.createCollider(R.ColliderDesc.trimesh(vertices,indices,R.TriMeshFlags.FIX_INTERNAL_EDGES))
  }
  const entrance=d=>{
    const [x,y,z,w,h,depth]=d.shape
    const collider=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,depth/2).setTranslation(x,y,z))
    if(d.open){collider.setEnabled(false);if(d.mesh)d.mesh.visible=false}
    return {d,collider}
  }
  const doors=(level.doors||[]).map(entrance)
  const spawn={x:0,y:1,z:8}
  const body=world.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0,1,8))
  const capsule=world.createCollider(R.ColliderDesc.capsule(.55,.32),body)
  const probe=new R.Ray(spawn,{x:0,y:-1,z:0})
  const controller=world.createCharacterController(.015)
  controller.setMaxSlopeClimbAngle(Math.PI/4)
  controller.setMinSlopeSlideAngle(Math.PI/4)
  controller.enableSnapToGround(.14)
  controller.enableAutostep(.25,.18,false)
  let vertical=0,ground=false,duck=false,path=[]
  // Crouching at a sprint starts a slide. Its velocity decays until it ends
  // in a crouch; the recovery stops repeated slides outrunning a sprint.
  let slide=false,rest=0,slideX=0,slideZ=0,lastX=0,lastZ=0
  const identity={x:0,y:0,z:0,w:1},standing=new R.Capsule(.55,.32)
  const free=p=>!world.intersectionWithShape(p,identity,standing,undefined,undefined,capsule)
  // Sweep a small near-plane guard through the live world. A centre
  // ray alone misses grazing contacts by the side of the lens.
  const lens=new R.Ball(.16)
  function cameraSweep(p,dir,range){
    // Spectating skips the character tick that normally refreshes the
    // spatial index. Batch vehicle changes into at most one extra step.
    if(vehiclesMoved)stepWorld()
    const hit=world.castShape(p,identity,dir,lens,0,range,true,undefined,undefined,capsule)
    return hit?.time_of_impact??Infinity
  }
  function ray(p,dir,range){
    const hit=world.castRay(new R.Ray(p,dir),range,true,undefined,undefined,capsule)
    return hit?.timeOfImpact??Infinity
  }
  function teleport(p){
    body.setTranslation(p,true);body.setNextKinematicTranslation(p)
    vertical=buffer=grace=lastX=lastZ=0;ground=slide=false;stepWorld()
  }
  function stance(next){
    if(next===duck)return true
    const p=body.translation()
    p.y+=next?-.25:.25
    if(!next&&!free(p))return false
    capsule.setHalfHeight(next?.30:.55)
    body.setTranslation(p,true);body.setNextKinematicTranslation(p);stepWorld()
    duck=next;return true
  }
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
    stepWorld()
  }
  stepWorld()
  return {
    stream(wanted,p){
      let changed=false
      for(const t of wanted)if(!terrain.has(t)){
        terrain.set(t,world.createCollider(R.ColliderDesc.trimesh(t.vertices,t.indices,R.TriMeshFlags.FIX_INTERNAL_EDGES).setTranslation(t.ox||0,t.oy||0,t.oz||0)));changed=true
      }
      for(const [t,c] of terrain)if(!wanted.has(t)){world.removeCollider(c,true);terrain.delete(t);changed=true}
      const nearby=b=>Math.abs(p.x-b[0])<120+b[3]/2&&Math.abs(p.z-b[2])<120+b[5]/2
      const window=level.solidWindow
      let changes=boxes
      if(window){
        changes=window.at(p).filter(b=>nearby(b)&&!active.has(b))
        for(const b of active.keys())if(!nearby(b))changes.push(b)
        // Preserve insertion/removal order and hence Rapier handles.
        changes.sort((a,b)=>window.order.get(a)-window.order.get(b))
      }
      for(const b of changes){
        const near=nearby(b)
        if(near&&!active.has(b)){active.set(b,solid(b));changed=true}
        if(!near&&active.has(b)){world.removeCollider(active.get(b),true);active.delete(b);changed=true}
      }
      for(const [b,c] of active)if(b.gone){world.removeCollider(c,true);active.delete(b);changed=true}
      if(changed)stepWorld()
    },
    // Move the whole world so the player stays near the numeric origin.
    shift(dx,dz){
      origin++
      const moved=v=>({x:v.x-dx,y:v.y,z:v.z-dz})
      world.forEachCollider(c=>{if(c!==capsule&&c.handle!==capsule.handle)c.setTranslation(moved(c.translation()))})
      const p=moved(body.translation());body.setTranslation(p,true);body.setNextKinematicTranslation(p);stepWorld()
    },
    addDoors(list){for(const d of list)doors.push(entrance(d))},
    removeDoors(list){
      const retired=new Set(list)
      for(let i=doors.length-1;i>=0;i--)if(retired.has(doors[i].d)){
        world.removeCollider(doors[i].collider,true);doors.splice(i,1)
      }
      stepWorld()
    },
    counts:()=>({tiles:terrain.size,props:active.size,colliders:world.colliders.len()}),
    vehicle(w,h,d){
      const c=world.createCollider(R.ColliderDesc.cuboid(w/2,h/2,d/2))
      let x,y,z,angle,active,revision
      return (p,yaw,on)=>{
        if(revision===origin&&active===on&&(!on||x===p.x&&y===p.y&&z===p.z&&angle===yaw))return
        revision=origin;active=on;vehiclesMoved=true
        c.setEnabled(on)
        if(on){
          x=p.x;y=p.y;z=p.z;angle=yaw
          c.setTranslation(p);c.setRotation({x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)})
        }
      }
    },
    ray,cameraSweep,free,teleport,
    // Drop contact uses the whole upright capsule, including its rounded
    // base on a slope or ledge. Keep the same 3 cm flat-ground gap.
    landing(p,range){
      const hit=world.castShape(p,identity,{x:0,y:-1,z:0},standing,.03,range,true,undefined,undefined,capsule)
      return hit?.time_of_impact??Infinity
    },
    dismount(x,y,z){
      if(vehiclesMoved)stepWorld()
      probe.origin={x,y:y+1.4,z}
      const hit=world.castRayAndGetNormal(probe,3.2,true,undefined,undefined,capsule)
      if(!hit||hit.normal.y<Math.SQRT1_2||Math.abs(1.4-hit.timeOfImpact)>.6)return null
      // Maintain the controller gap along the normal at the lower hemisphere.
      const p={x,y:y+1.4-hit.timeOfImpact+.55+.335/hit.normal.y,z}
      return free(p)?p:null
    },
    // Small network corrections keep the current fall or jump.
    nudge(d){
      const p=body.translation(),q={x:p.x+d.x,y:p.y+d.y,z:p.z+d.z}
      if(!duck&&!free(q))return false
      body.setTranslation(q,true);body.setNextKinematicTranslation(q);stepWorld();return true
    },
    crouched:()=>duck,vaulting:()=>path.length>0,sliding:()=>slide,
    crouch(next){
      const pace=Math.hypot(lastX,lastZ),start=next&&!duck&&ground&&rest<=0&&pace>7
      if(path.length||!stance(next))return false
      slide=start
      if(start){rest=2;slideX=lastX*9.5/pace;slideZ=lastZ*9.5/pace}
      return true
    },
    vault(yaw){
      if(!ground||duck||path.length)return false
      const p=body.translation(),dir={x:-Math.sin(yaw),y:0,z:-Math.cos(yaw)}
      const ahead=(dist,y)=>({x:p.x+dir.x*dist,y,z:p.z+dir.z*dist})
      const floor=p.y-.885,near=ray(ahead(0,floor+.38),dir,1.1)
      if(!Number.isFinite(near))return false
      const down={x:0,y:-1,z:0}
      const top=floor+1.55-ray(ahead(near+.08,floor+1.55),down,1.55)
      if(top<floor+.35||top>floor+1.25)return false
      let far=near
      while(far<near+2.25&&ray(ahead(far+.08,floor+1.55),down,1.28)<1.28)far+=.1
      if(far>=near+2.25)return false
      const dest=far+.52,end=floor+1.6-ray(ahead(dest,floor+1.6),down,2.25)
      if(!Number.isFinite(end)||Math.abs(end-floor)>.5)return false
      const points=[]
      for(let i=1;i<=36;i++){
        const t=i/36,u=Math.min(1,t*4,(1-t)*4)
        const q=ahead(dest*Math.max(0,Math.min(1,(t-.25)*2)),.885+(t<.5?floor:end)*(1-u)+(top+.14)*u)
        if(!free(q))return false
        if(level.limit||bounds){
          const clamped=level.limit?level.limit({...q}):q
          if(clamped.x!==q.x||clamped.z!==q.z||!level.limit&&(Math.abs(q.x)>bounds.x||Math.abs(q.z)>bounds.z))return false
        }
        points.push(q)
      }
      path=points;return true
    },
    nearby:()=>nearby()?.d,
    // Doors can also be moved by bots and other players.
    doors(){for(const e of doors)if(e.collider.isEnabled()!==!e.d.open)setDoor(e,!!e.d.open)},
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
    reset(){level.recenter?.();level.resetDoors?.();path=[];rest=lastX=lastZ=0;slide=false;if(duck){duck=false;capsule.setHalfHeight(.55)}for(const door of doors)if(door.d.open||!door.collider.isEnabled())setDoor(door,false);body.setTranslation(spawn,true);vertical=buffer=grace=0;ground=false;stepWorld()},
    tick(x,z,jump){
      if(path.length){
        const q=path.shift()
        if(free(q)){teleport(q);return}
        path=[]
      }
      if(rest>0)rest-=step
      const pace=Math.hypot(slideX,slideZ)
      if(pace<3)slide=false
      if(slide){
        // Steer without gaining speed, losing 7.5 m/s every second.
        slideX+=x*.04;slideZ+=z*.04
        const scale=(pace-.125)/Math.hypot(slideX,slideZ)
        x=slideX*=scale;z=slideZ*=scale
        // A jump needs a moment in the slide and room to stand.
        if(jump&&rest<1.8&&stance(false))slide=false
        else jump=false
      }else if(duck){jump=false;const scale=Math.max(1,Math.hypot(x,z)/2.3);x/=scale;z/=scale}
      lastX=x;lastZ=z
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
      // Walls and slopes take speed out of a slide.
      if(slide){slideX=delta.x/step;slideZ=delta.z/step}
      if(level.limit)level.limit(next)
      else if(bounds){
        next.x=Math.max(-bounds.x,Math.min(bounds.x,next.x))
        next.z=Math.max(-bounds.z,Math.min(bounds.z,next.z))
      }
      body.setNextKinematicTranslation(next)
      stepWorld()
      if(body.translation().y < (level.fall??-6))this.reset()
    },
    dispose:()=>world.free()
  }
}
