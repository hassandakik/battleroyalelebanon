import {garment,tailoring} from './tailoring.js'
import {alignSupport,legTarget} from './gait.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export function actor(){
  const groups=new Map()
  const rig=new T.Group(),bones=[],parts=[]
  function joint(name,parent,x,y,z){
    const bone=new T.Bone()
    bone.name=name;bone.position.set(x,y,z)
    parent.add(bone);bones.push(bone)
    return bone
  }
  function piece(b,x,y,z,w,h,d,color,box=false,lower=null){
    const g=Array.isArray(box)?garment(box):box?new T.BoxGeometry(w,h,d):new T.SphereGeometry(.5,12,10).scale(w,h,d)
    b.updateWorldMatrix(true,false)
    const localY=lower?g.attributes.position.clone():null
    g.translate(x,y,z).applyMatrix4(b.matrixWorld)
    const n=g.attributes.position.count
    const ids=new Uint16Array(n*4),weights=new Float32Array(n*4),colors=new Float32Array(n*3)
    const c=new T.Color(color)
    for(let i=0;i<n;i++){
      const weight=lower?T.MathUtils.smoothstep(lower.position.y-localY.getY(i),-.064,.064):0
      ids[i*4]=bones.indexOf(b);weights[i*4]=1-weight
      if(lower){ids[i*4+1]=bones.indexOf(lower);weights[i*4+1]=weight}
      c.toArray(colors,i*3)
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
  piece(hips,0,0,0,0,0,0,fabric,[[.116,.158,.13,0],[.05,.19,.14,0],[-.072,.186,.136,.008],[-.12,.14,.096,0]])
  piece(hips,0,.06,0,.38,.065,.27,boots,true)
  piece(spine,0,0,0,0,0,0,vest,[[.47,.117,.09,0],[.425,.209,.135,0],[.36,.212,.162,-.012],[.23,.203,.159,-.009],[.11,.187,.15,0],[.038,.174,.134,0]])
  for(let i=0;i<3;i++){
    piece(spine,.102*(i-1),.186,-.153,.094,.171,.056,khaki,true)
    piece(spine,.102*(i-1),.232,-.185,.089,.062,.014,vest,true)
  }
  piece(spine,0,.235,.195,.315,.35,.16,khaki,true)
  piece(spine,0,.18,.28,.27,.14,.07,vest,true)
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
  piece(head,0,.032,0,.285,.046,.31,khaki)
  piece(head,0,-.018,-.09,.234,.078,.1,0x407285)
  const limbs=tailoring({joint,piece,hips,spine,head,fabric,vest,boots,trim,khaki})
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
  function pose(dt,speed,jumping,forward=1,side=0,normal=null){
    clock+=dt
    const blend=1-Math.exp(-dt*14)
    pace+=(Math.min(speed/6,1)-pace)*blend
    if(wasAir&&!jumping)landing=Math.min(.09,.1*air)
    wasAir=jumping
    landing*=Math.exp(-dt*11)
    lean+=(side*pace-lean)*blend
    spine.rotation.set(0,0,-lean*.14)
    air+=(Number(jumping)-air)*blend
    const metresPerRad=Math.max(.25,speed/19)
    stride+=speed*dt/metresPerRad
    const walk=pace*(1-air)
    hips.position.y=.897-(.06+.013*Math.sin(stride)**2)*walk-.06*air-landing
    spine.rotation.x=-.045-.19*pace+.016*Math.sin(clock*3)
    spine.rotation.y=.11*Math.sin(stride)*walk
    head.rotation.y=-spine.rotation.y
    const hipHeight=hips.position.y
    alignSupport(rig,hips,spine,jumping?null:normal)
    for(const {s,leg,knee,arm,elbow,foot} of limbs){
      const phase=s*Math.sin(stride)
      leg.position.x=s*(.105+.056*Math.abs(side)*walk)
      leg.rotation.order="ZXY"
      const target=legTarget(stride+(s<0?Math.PI:0),hipHeight,pace,forward,side,metresPerRad)
      leg.rotation.z=target.roll*(1-air)
      leg.rotation.x=T.MathUtils.lerp(target.hip,s===1?.95:.25,air)
      knee.rotation.x=T.MathUtils.lerp(target.knee,-.96,air)
      foot.rotation.x=T.MathUtils.lerp(target.ankle,-.08,air)
      arm.rotation.x=-.62*phase*walk-.16*pace+.18*air
      arm.rotation.z=s*(.11+.38*air)
      foot.rotation.order="XYZ"
      foot.rotation.z=-leg.rotation.z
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
