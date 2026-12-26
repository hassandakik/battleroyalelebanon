import {legTarget} from './gait.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// Original rigid-weight skeleton. Overlapping rounded joints keep the
// silhouette continuous at shoulders, knees and elbows during flexion.
export function actor(){
  const groups=new Map()
  const rig=new T.Group(),bones=[],parts=[]
  function joint(name,parent,x,y,z){
    const bone=new T.Bone()
    bone.name=name;bone.position.set(x,y,z)
    parent.add(bone);bones.push(bone)
    return bone
  }
  function piece(b,x,y,z,w,h,d,color,box=false){
    const g=box?new T.BoxGeometry(w,h,d):new T.SphereGeometry(.5,12,10).scale(w,h,d)
    b.updateWorldMatrix(true,false)
    g.translate(x,y,z).applyMatrix4(b.matrixWorld)
    const n=g.attributes.position.count
    const ids=new Uint16Array(n*4),weights=new Float32Array(n*4),colors=new Float32Array(n*3)
    const c=new T.Color(color)
    for(let i=0;i<n;i++){
      ids[i*4]=bones.indexOf(b);weights[i*4]=1;c.toArray(colors,i*3)
    }
    if(!groups.has(color))groups.set(color,[])
    groups.get(color).push([vertices,vertices+n])
    vertices+=n
    g.setAttribute('skinIndex',new T.Uint16BufferAttribute(ids,4))
    g.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3));parts.push(g)
  }
  let vertices=0
  const fabric=0x435254,boots=0x20272c,vest=0x283944,trim=0xff682c,khaki=0x9e845e
  const hips=joint('pelvis',rig,0,.9,0),spine=joint('spine',hips,0,.08,0)
  const neck=joint('neck',spine,0,.5,0),head=joint('head',neck,0,.145,0)
  piece(hips,0,0,0,.37,.27,.28,fabric)
  piece(hips,0,.06,0,.38,.065,.27,boots,true)
  piece(spine,0,.24,0,.46,.58,.31,fabric)
  piece(spine,0,.25,0,.4,.39,.296,vest,true)
  piece(spine,0,.235,.195,.315,.35,.16,khaki,true)
  piece(spine,0,.18,.28,.27,.14,.07,vest,true)
  piece(spine,0,.327,.282,.23,.033,.017,trim,true)
  // Shoulder straps, webbing, side pouches and articulated ear protection.
  for(const s of [-1,1]){
    piece(spine,s*.132,.27,.275,.026,.315,.033,boots,true)
    piece(spine,s*.13,.426,.065,.047,.048,.298,khaki,true)
    piece(spine,s*.176,.205,.17,.062,.165,.109,fabric,true)
    piece(hips,s*.18,.008,.033,.09,.154,.14,vest,true)
    piece(head,s*.117,0,.008,.077,.125,.114,vest)
    piece(head,s*.145,0,.008,.032,.086,.071,khaki)
  }
  for(let i=0;i<3;i++)piece(spine,0,.14+.04*i,.322,.245,.012,.013,fabric,true)
  piece(neck,0,0,0,.165,.18,.16,boots)
  piece(head,0,0,0,.225,.29,.24,boots)
  piece(head,0,.06,0,.281,.22,.302,fabric)
  piece(head,0,.032,0,.285,.046,.31,khaki)
  piece(head,0,-.018,-.09,.234,.078,.1,0x407285)
  const limbs=[-1,1].map(s=>{
    const leg=joint('thigh'+s,hips,s*.105,0,0)
    const knee=joint('knee'+s,leg,0,-.41,0)
    const foot=joint('boot'+s,knee,0,-.395,0)
    piece(leg,0,-.19,0,.19,.53,.225,fabric)
    piece(leg,s*.078,-.205,0,.066,.17,.165,khaki,true)
    piece(knee,0,-.17,.015,.155,.49,.178,fabric)
    piece(knee,0,-.018,-.068,.15,.17,.09,vest)
    piece(foot,0,-.015,-.036,.168,.16,.29,boots)
    piece(foot,0,-.069,-.043,.159,.046,.273,boots,true)
    const arm=joint('shoulder'+s,spine,s*.245,.414,0)
    const elbow=joint('elbow'+s,arm,0,-.302,0)
    const hand=joint('glove'+s,elbow,0,-.27,0)
    piece(arm,0,-.103,0,.161,.38,.174,fabric)
    piece(arm,0,-.13,0,.169,.064,.181,s===1?trim:khaki)
    piece(elbow,0,-.119,0,.126,.35,.135,khaki)
    piece(hand,0,-.02,0,.119,.17,.126,boots)
    return {s,leg,knee,foot,arm,elbow}
  })
  const model=new T.SkinnedMesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.84}))
  parts.forEach(g=>g.dispose())
  model.add(hips);rig.add(model);model.bind(new T.Skeleton(bones))
  model.castShadow=model.receiveShadow=true;model.frustumCulled=false
  const palettes={
    Cedar:[fabric,vest,trim,khaki],
    Coast:[0x42638b,0x17263b,0x91ddff,0x314766],
    Dune:[0xb5966d,0x715439,0xffd77b,0x5f6351]
  }
  let selected='Cedar'
  function outfit(name){
    if(selected===name)return
    const colors=model.geometry.attributes.color
    palettes[name].forEach((value,k)=>{
      const c=new T.Color(value)
      for(const [start,end] of groups.get(palettes.Cedar[k]))
        for(let i=start;i<end;i++)colors.setXYZ(i,c.r,c.g,c.b)
    })
    selected=name
    colors.needsUpdate=true
  }
  let stride=0,pace=0,air=0,clock=0,lean=0,landing=0,wasAir=false
  function pose(dt,speed,jumping,forward=1,side=0){
    clock+=dt
    const blend=1-Math.exp(-dt*14)
    pace+=(Math.min(speed/6,1)-pace)*blend
    if(wasAir&&!jumping)landing=Math.min(.09,.1*air)
    wasAir=jumping
    landing*=Math.exp(-dt*11)
    lean+=(side*pace-lean)*blend
    spine.rotation.z=-lean*.14
    air+=(Number(jumping)-air)*blend
    stride+=Math.min(14,speed*2.2)*dt*(forward<-.1?-1:1)
    const walk=pace*(1-air)
    hips.position.y=.897-.07*Math.sin(stride)**2*walk-.06*air-landing
    spine.rotation.x=-.045-.19*pace+.016*Math.sin(clock*3)
    spine.rotation.y=.11*Math.sin(stride)*walk
    head.rotation.y=-spine.rotation.y
    for(const {s,leg,knee,arm,elbow,foot} of limbs){
      const phase=s*Math.sin(stride)
      leg.rotation.z=side*phase*walk*.43
      const target=legTarget(stride+(s<0?Math.PI:0),hips.position.y,pace,Math.abs(forward))
      leg.rotation.x=T.MathUtils.lerp(target.hip,s===1?.95:.25,air)
      knee.rotation.x=T.MathUtils.lerp(target.knee,-.96,air)
      foot.rotation.x=T.MathUtils.lerp(target.ankle,-.08,air)
      arm.rotation.x=-.62*phase*walk-.16*pace+.18*air
      arm.rotation.z=s*(.11+.38*air)
      elbow.rotation.x=.29+.78*pace+.4*air
    }
  }
  function reset(){
    stride=pace=air=clock=lean=landing=0
    wasAir=false
    pose(0,0,false)
  }
  return {rig,pose,model,outfit,reset}
}

export function chase(solids){
  const boxes=solids.map(([x,y,z,w,h,d])=>new T.Box3().setFromCenterAndSize(
    new T.Vector3(x,y,z),new T.Vector3(w,h,d)).expandByScalar(.16))
  const ray=new T.Ray(),hit=new T.Vector3()
  return camera=>{
    ray.origin.copy(camera.position)
    ray.direction.set(.54,.31,3.1).applyQuaternion(camera.quaternion).normalize()
    let distance=3.16
    for(const bounds of boxes)if(ray.intersectBox(bounds,hit))
      distance=Math.min(distance,ray.origin.distanceTo(hit))
    if(distance<1)return false
    camera.position.addScaledVector(ray.direction,distance)
    return true
  }
}
