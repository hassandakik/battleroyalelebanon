import {cameraDistance} from './camera.js'
import {padded,visor} from './kit.js'
import {garment,tailoring} from './tailoring.js'
import {alignSupport,legTarget,bootClearance} from './gait.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

// A match owns its immutable overhead skins; poses and skeletons remain
// per-body. Only the palettes actually requested allocate geometry.
export function operatorSkins(){
  const skin={variants:new Map()}
  return {make:()=>actor([],true,skin),dispose(){
    for(const g of skin.variants.values())g.dispose()
    skin.variants.clear();skin.material?.dispose();skin.material=null;skin.paint=null
  }}
}
export function actor(solids=[],overhead=false,skin=null){
  const cached=skin?.variants.get('Cedar')
  const groups=new Map()
  const rig=new T.Group(),bones=[],parts=[]
  function joint(name,parent,x,y,z){
    const bone=new T.Bone()
    bone.name=name;bone.position.set(x,y,z)
    parent.add(bone);bones.push(bone)
    return bone
  }
  function piece(b,x,y,z,w,h,d,color,box=false,lower=null){
    if(cached)return
    // Overhead operators occupy tens of pixels. Keep the articulated clothing
    // and silhouette but omit fittings smaller than a pixel at this distance.
    if(overhead&&!Array.isArray(box)&&Math.max(w,h,d)<.09)return
    const g=Array.isArray(box)?garment(box,overhead?8:16):overhead?
      (box?new T.BoxGeometry(w,h,d):new T.SphereGeometry(.5,6,4).scale(w,h,d)):box?(Math.min(w,h,d)>.038?padded(w,h,d):new T.BoxGeometry(w,h,d)):new T.SphereGeometry(.5,12,10).scale(w,h,d)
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
    const front=i===1?-.181:-.166
    piece(spine,.086*(i-1),.365,front,.068,.031,.03,boots,true)
    piece(spine,.086*(i-1),.365,front-.016,.044,.018,.005,khaki,true)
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
    piece(spine,s*.111,.168,.32,.032,.051,.019,boots,true)
    piece(spine,s*.111,.168,.331,.023,.021,.006,khaki,true)
    for(let j=0;j<6;j++)piece(spine,s*.131,.32-j*.035,.293,.017,.005,.004,fabric,true)
  }
  for(let i=0;i<3;i++)piece(spine,0,.14+.04*i,.322,.245,.012,.013,fabric,true)
  piece(neck,0,0,0,.165,.18,.16,boots)
  piece(head,0,.024,0,.29,.034,.321,khaki)
  visor(head,piece,boots,vest,trim)
  const limbs=tailoring({joint,piece,hips,spine,head,fabric,vest,boots,trim,khaki})
  const material=skin?(skin.material??=new T.MeshStandardMaterial({vertexColors:true,roughness:.84})):new T.MeshStandardMaterial({vertexColors:true,roughness:.84})
  const geometry=cached||mergeGeometries(parts)
  const model=new T.SkinnedMesh(geometry,material)
  parts.forEach(g=>g.dispose())
  model.add(hips);rig.add(model);model.bind(new T.Skeleton(bones))
  model.castShadow=model.receiveShadow=true;model.frustumCulled=false
  const palettes={
    Cedar:[fabric,vest,trim,khaki],
    Coast:[0x42638b,0x17263b,0x91ddff,0x314766],
    Dune:[0xb5966d,0x715439,0xffd77b,0x5f6351],
    Orchard:[0x52734b,0x263830,0xf0c480,0x475842]
  }
  // Small variations in the dyed fabric remain stable across palette swaps.
  let tone
  if(!cached){
    const pos=geometry.attributes.position
    tone=new Float32Array(pos.count).fill(1)
    for(const id of [fabric,khaki,vest]){
      for(const [a,b] of groups.get(id))for(let i=a;i<b;i++){
        const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
        const noise=Math.sin(x*63+y*21)*Math.cos(z*67-y*39)+.4*Math.sin(y*121+x*80)
        tone[i]=noise>.55?1.29:noise<-.42?.74:1
      }
    }
  }
  function paint(g,name){
    const colors=g.attributes.color
    palettes[name].forEach((value,k)=>{
      const c=new T.Color(value)
      for(const [start,end] of groups.get(palettes.Cedar[k]))
        for(let i=start;i<end;i++)colors.setXYZ(i,c.r*tone[i],c.g*tone[i],c.b*tone[i])
    })
    colors.needsUpdate=true
  }
  if(skin&&!cached){
    paint(geometry,'Cedar');skin.variants.set('Cedar',geometry);skin.paint=paint
  }
  let selected
  function outfit(name){
    if(selected===name)return
    if(skin){
      if(!skin.variants.has(name)){
        const variant=skin.variants.get('Cedar').clone()
        skin.paint(variant,name);skin.variants.set(name,variant)
      }
      model.geometry=skin.variants.get(name)
    }else paint(model.geometry,name)
    selected=name
  }
  outfit('Cedar')
  let facing=1,lateral=0
  let stride=0,pace=0,air=0,clock=0,lean=0,landing=0,harness=0,skid=0,low=0,wasAir=false
  function pose(dt,speed,jumping,forward=1,side=0,normal=null,clearance=1,crouch=false,pitch=null,riding=false,chute=false,sliding=false){
    clock+=dt
    const blend=1-Math.exp(-dt*14)
    // Ease a reversal through neutral instead of teleporting a planted foot.
    const turn=pace<.01?1:1-Math.exp(-dt*20)
    facing+=(forward-facing)*turn
    lateral+=(side-lateral)*turn
    forward=facing;side=lateral
    pace+=(Math.min(speed/6,1)-pace)*blend
    if(wasAir&&!jumping)landing=Math.min(.09,.1*air)
    wasAir=jumping
    landing*=Math.exp(-dt*11)
    lean+=(side*pace-lean)*blend
    spine.rotation.set(0,0,-lean*.14)
    air+=(Number(jumping)-air)*blend
    harness=jumping?harness+(Number(chute)-harness)*blend:0
    skid+=(Number(sliding)-skid)*blend
    // Lower into a crouch over a few frames. A still pose applies it at once.
    low+=(Number(crouch)-low)*(dt?1-Math.exp(-dt*18):1)
    if(skid<.001)skid=0
    const metresPerRad=Math.max(.25,speed/19)
    stride+=speed*dt/metresPerRad
    const walk=pace*(1-air)
    const floating=jumping?air*T.MathUtils.smoothstep(clearance,0,.6):0
    hips.position.y=.897-.29*low-(.06+.013*Math.sin(stride)**2)*walk-.06*air-landing
    spine.rotation.x=-.045-.58*low-.19*pace+.016*Math.sin(clock*3)
    if(skid){
      // Sit back on the trailing hip with the leading leg stretched ahead.
      hips.position.y+=(.42-hips.position.y)*skid
      spine.rotation.x+=(.4-spine.rotation.x)*skid
    }
    spine.rotation.y=.11*Math.sin(stride)*walk*(1-skid)
    head.rotation.y=-spine.rotation.y
    const hipHeight=hips.position.y
    alignSupport(rig,hips,spine,jumping?null:normal)
    for(const {s,leg,knee,arm,elbow,foot} of limbs){
      const phase=s*Math.sin(stride)
      leg.position.x=s*(.105+.056*Math.abs(side)*walk)
      leg.rotation.order="ZXY"
      const angle=stride+(s<0?Math.PI:0)
      let target=legTarget(angle,hipHeight,pace,forward,side,metresPerRad)
      if(!jumping&&(!normal||normal.y>.99999)&&solids.length){
        const {rise,dx,dz}=bootClearance(solids,rig,leg.position.x+target.x,target.z)
        if(rise||dx||dz)target=legTarget(angle,hipHeight,pace,forward,side,metresPerRad,rise,dx,dz)
      }
      leg.rotation.z=target.roll*(1-floating)
      leg.rotation.x=T.MathUtils.lerp(target.hip,s===1?.95:.25,floating)
      knee.rotation.x=T.MathUtils.lerp(target.knee,-.96,floating)
      foot.rotation.x=T.MathUtils.lerp(target.ankle,-.08,floating)
      arm.rotation.x=-.62*phase*walk-.16*pace+.18*air
      arm.rotation.z=s*(.15+.13*pace+.29*air)
      foot.rotation.order="XYZ"
      foot.rotation.z=-leg.rotation.z
      elbow.rotation.x=.29+.78*pace+.4*air
      arm.rotation.y=0
      if(pitch!==null){
        arm.rotation.x=(s>0?.53:1.14)-spine.rotation.x+pitch
        arm.rotation.y=s>0?.25:-.65
        arm.rotation.z=0
        elbow.rotation.x=s>0?1.72:.73
      }
      if(harness){
        // Suspend from the canopy risers instead of holding a weapon
        // or using the free-fall tuck. Ease into the braced harness pose.
        arm.rotation.x=T.MathUtils.lerp(arm.rotation.x,.52,harness)
        arm.rotation.z=T.MathUtils.lerp(arm.rotation.z,s*2.38,harness)
        elbow.rotation.x=T.MathUtils.lerp(elbow.rotation.x,.7,harness)
        leg.rotation.x=T.MathUtils.lerp(leg.rotation.x,.15,harness)
        knee.rotation.x=T.MathUtils.lerp(knee.rotation.x,-.24,harness)
      }
      if(skid){
        const [hip,bend,out]=s<0?[1.25,-.12,-.08]:[1.3,-2.5,.34]
        leg.rotation.x=T.MathUtils.lerp(leg.rotation.x,hip,skid)
        leg.rotation.z=T.MathUtils.lerp(leg.rotation.z,out,skid)
        knee.rotation.x=T.MathUtils.lerp(knee.rotation.x,bend,skid)
        foot.rotation.x=T.MathUtils.lerp(foot.rotation.x,.1,skid)
      }
      if(riding){
        arm.rotation.set(1.76,0,0);elbow.rotation.x=.4
        leg.rotation.set(1.18,0,s*.26);knee.rotation.x=-1.54
        foot.rotation.set(.36,0,0)
      }
    }
  }
  function reset(){
    facing=1;lateral=0
    stride=pace=air=clock=lean=landing=harness=skid=low=0
    wasAir=false
    pose(0,0,false)
  }
  return {rig,pose,model,outfit,reset}
}

export function chase(solids,cast=null){
  const boxes=solids.map(([x,y,z,w,h,d])=>new T.Box3().setFromCenterAndSize(
    new T.Vector3(x,y,z),new T.Vector3(w,h,d)).expandByScalar(.16))
  const ray=new T.Ray(),hit=new T.Vector3()
  const arm=cameraDistance()
  return (camera,dt,air=0)=>{
    ray.origin.copy(camera.position)
    ray.direction.set(.54,.31-.31*air,3.1+4.4*air).applyQuaternion(camera.quaternion).normalize()
    let distance=3.16+4.4*air
    for(const bounds of boxes){
      if(bounds.containsPoint(ray.origin))return false
      if(ray.intersectBox(bounds,hit))distance=Math.min(distance,ray.origin.distanceTo(hit))
    }
    if(cast)distance=Math.min(distance,cast(ray.origin,ray.direction,distance+.015)-.015)
    distance=arm(camera,distance,dt)
    if(distance<1)return false
    camera.position.addScaledVector(ray.direction,distance)
    return true
  }
}
