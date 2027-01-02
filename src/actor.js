import {cameraDistance} from './camera.js'
import {padded,visor} from './kit.js'
import {garment,tailoring} from './tailoring.js'
import {mountBend} from './mount.js'
import {weaponHands,weaponOrigin,weaponPole,proneBlendPitch,transitioningWeapon,proneWeaponPole,backMount} from './weapon-pose.js'
import {alignSupport,legTarget,bootClearance} from './gait.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const gunEuler=new T.Euler(),gunCentre=new T.Vector3(),gunChest=new T.Vector3(),gunSpine=new T.Vector3(),gunPalm=new T.Vector3(),gunRigQ=new T.Quaternion()
const proneQ=new T.Quaternion(),proneEuler=new T.Euler(),proneRight=new T.Vector3(),bootPoint=new T.Vector3(),bootAxis=new T.Vector3(),bootQ=new T.Quaternion()
function leanBone(bone,weight,x,y,z,order='XYZ'){bone.quaternion.slerp(proneQ.setFromEuler(proneEuler.set(x,y,z,order)),weight)}
const mountStart=new T.Vector3(),mountTarget=new T.Vector3(),mountCentre=new T.Vector3(),gloveOffset=new T.Vector3(),shoulderFrame=new T.Quaternion()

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
  const weapon=new T.Object3D();weapon.name='Weapon anchor';weapon.userData.weaponAnchor=true;rig.add(weapon)
  const sling=backMount(spine,.36,.334)
  let hands=weaponHands('carbine')
  const right=bones.find(b=>b.name==='glove1')
  let facing=1,lateral=0
  let stride=0,pace=0,air=0,clock=0,lean=0,landing=0,harness=0,flat=0,hurt=0,duck=0,wasAir=false,fresh=true
  function pose(dt,speed,jumping,forward=1,side=0,normal=null,clearance=1,crouch=false,pitch=null,riding=false,chute=false,lying=0,ride=null){
    clock+=dt
    const blend=1-Math.exp(-dt*14)
    const groundBlend=fresh||!dt?1:1-Math.exp(-dt*8)
    fresh=false
    flat+=(Number(!!lying&&!riding&&!chute)-flat)*groundBlend
    hurt+=(Number(lying>1)-hurt)*groundBlend
    if(riding||chute||jumping&&!lying)flat=hurt=0
    // Retain the upright stance while lowering; blend any new crouch on exit.
    if(!lying||groundBlend===1)duck+=(Number(crouch)-duck)*(flat&&dt?groundBlend:1)
    if(flat<.001)flat=0
    else if(flat>.999)flat=1
    if(hurt<.001)hurt=0
    else if(hurt>.999)hurt=1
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
    const metresPerRad=Math.max(.25,speed/19)
    stride+=speed*dt/metresPerRad
    const walk=pace*(1-air)
    const floating=jumping?air*T.MathUtils.smoothstep(clearance,0,.6):0
    hips.position.y=.897-.29*duck-(.06+.013*Math.sin(stride)**2)*walk-.06*air-landing
    spine.rotation.x=-.045-.58*duck-.19*pace+.016*Math.sin(clock*3)
    spine.rotation.y=.11*Math.sin(stride)*walk
    head.rotation.set(0,-spine.rotation.y,0)
    const hipHeight=hips.position.y
    alignSupport(rig,hips,spine,jumping?null:normal)
    if(riding&&ride){
      hips.position.set(0,ride.seat[0]+.12,ride.seat[1])
      hips.quaternion.identity()
      spine.rotation.set(-.62,0,0);head.rotation.set(.3,0,0)
      // Shoulder frame is relative to the rig; the chassis yaw and tilt
      // are already carried by motorModel.rider().
      shoulderFrame.copy(spine.quaternion)
    }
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
      leg.rotation.set(T.MathUtils.lerp(target.hip,s===1?.95:.25,floating),0,target.roll*(1-floating))
      knee.rotation.set(T.MathUtils.lerp(target.knee,-.96,floating),0,0)
      foot.rotation.set(T.MathUtils.lerp(target.ankle,-.08,floating),0,0)
      arm.rotation.x=-.62*phase*walk-.16*pace+.18*air
      arm.rotation.z=s*(.15+.13*pace+.29*air)
      foot.rotation.order="XYZ"
      foot.rotation.z=-leg.rotation.z
      elbow.rotation.set(.29+.78*pace+.4*air,0,0)
      arm.rotation.y=0

      if(harness){
        // Suspend from the canopy risers instead of holding a weapon
        // or using the free-fall tuck. Ease into the braced harness pose.
        arm.rotation.x=T.MathUtils.lerp(arm.rotation.x,.52,harness)
        arm.rotation.z=T.MathUtils.lerp(arm.rotation.z,s*2.38,harness)
        elbow.rotation.x=T.MathUtils.lerp(elbow.rotation.x,.7,harness)
        leg.rotation.x=T.MathUtils.lerp(leg.rotation.x,.15,harness)
        knee.rotation.x=T.MathUtils.lerp(knee.rotation.x,-.24,harness)
      }
      if(riding){
        arm.rotation.set(1.76,0,0);elbow.rotation.x=.4
        leg.rotation.set(1.18,0,s*.26);knee.rotation.x=-1.54
        foot.rotation.set(.36,0,0)
      }
      if(riding&&ride){
        const f=ride.feet
        leg.position.x=s*.105
        mountStart.copy(hips.position).add(leg.position)
        mountTarget.set(s*f[0],f[1]+.093,f[2]+.055)
        const [thigh,shin]=mountBend(mountStart,mountTarget,.41,.395,s*.95,0,-1)
        leg.quaternion.copy(thigh)
        knee.quaternion.copy(thigh).invert().multiply(shin)
        foot.quaternion.copy(shin).invert()
        // Reach for the centre of the palm rather than the wrist. Repeat
        // the two-bone solve after accounting for the glove's local offset.
        const g=ride.grip
        mountCentre.set(s*g[0],g[1],g[2])
        mountStart.copy(arm.position).applyQuaternion(shoulderFrame).add(spine.position).add(hips.position)
        mountTarget.copy(mountCentre)
        for(let pass=0;pass<4;pass++){
          const [upper,lower]=mountBend(mountStart,mountTarget,.302,.27,s*.5,-1,.2,true)
          arm.quaternion.copy(shoulderFrame).invert().multiply(upper)
          elbow.quaternion.copy(upper).invert().multiply(lower)
          mountTarget.copy(mountCentre).sub(gloveOffset.set(0,-.045,0).applyQuaternion(lower))
        }
      }
      if(flat){
        // Ease to a crawl or a slumped pose, including the return to
        // standing. Only the non-armed/slumped pose uses the free arms.
        const reach=s*Math.sin(stride)*Math.min(1,speed/1.1)
        leanBone(arm,flat,(s>0?2.7:1.3)*hurt+(1.9+.32*reach)*(1-hurt),0,s*(.35*hurt+.42*(1-hurt)))
        leanBone(elbow,flat,(s>0?.3:1.5)*hurt+(1.25-.3*reach)*(1-hurt),0,0)
        leanBone(leg,flat,(.06-.22*reach)*hurt+(-.025-.16*reach)*(1-hurt),0,s*.16,'ZXY')
        leanBone(knee,flat,-.12*hurt-.33*(1-hurt)-.55*Math.max(0,-reach),0,0)
        leanBone(foot,flat,.95,0,0)
      }
    }
    if(flat){
      hips.position.multiplyScalar(1-flat);hips.position.y+=.21*flat+.46*flat*(1-flat)*(1-hurt)
      leanBone(hips,flat,-1.48,-.35*(1-hurt),0,'YXZ')
      leanBone(spine,flat,.02*hurt+.22*(1-hurt),0,0)
      leanBone(head,flat,-.1*hurt+.6*(1-hurt),0,0)
      if(flat<1&&hurt<.1){
        // A rotated boot is longer than its upright ankle clearance.
        // Keep its conservative local box above the support plane during
        // the stance transition, without updating the skinned mesh.
        let low=0
        for(const {leg,knee,foot} of limbs){
          bootPoint.copy(foot.position).applyQuaternion(knee.quaternion).add(knee.position)
            .applyQuaternion(leg.quaternion).add(leg.position).applyQuaternion(hips.quaternion).add(hips.position)
          bootQ.copy(hips.quaternion).multiply(leg.quaternion).multiply(knee.quaternion).multiply(foot.quaternion)
          bootAxis.set(0,1,0).applyQuaternion(bootQ.invert())
          low=Math.min(low,bootPoint.y+.020*bootAxis.y-.0595*bootAxis.z
            -.084*Math.abs(bootAxis.x)-.113*Math.abs(bootAxis.y)-.1455*Math.abs(bootAxis.z))
        }
        hips.position.y-=low
      }
    }
    // Solve both arms against the same contact coordinates used by the
    // detailed and batched guns. All calculations are in the rig frame,
    // without updating the entire skeleton once per arm.
    const prone=(lying===1||flat>0&&pitch!==null&&!lying&&hurt<.1)&&!riding&&!chute,ready=pitch!==null&&!riding&&!lying&&!chute
    if(prone||ready){
      pitch=prone?proneBlendPitch(pitch,flat):pitch
      const stand=prone?1-flat:1
      spine.rotation.y-=.32*stand;head.rotation.y+=.32*stand
      head.rotation.x=T.MathUtils.lerp(head.rotation.x,T.MathUtils.clamp(pitch*.6-spine.rotation.x,-.85,.85),stand)
      gunRigQ.multiplyQuaternions(hips.quaternion,spine.quaternion)
      gunSpine.copy(spine.position).applyQuaternion(hips.quaternion).add(hips.position)
      gunChest.set(0,.38,0).applyQuaternion(gunRigQ).add(gunSpine)
      gunPalm.copy(head.position).applyQuaternion(neck.quaternion).add(neck.position).applyQuaternion(gunRigQ).add(gunSpine)
      mountStart.copy(limbs[0].arm.position).applyQuaternion(gunRigQ).add(gunSpine)
      if(prone){
        proneRight.copy(limbs[1].arm.position).applyQuaternion(gunRigQ).add(gunSpine)
        transitioningWeapon(gunCentre,gunChest,.572,pitch,hands,gunPalm.x,mountStart,proneRight,.617,flat)
      }else weaponOrigin(gunCentre,gunChest,.572,pitch,hands,gunPalm.x,mountStart,.617)
      weapon.quaternion.setFromEuler(gunEuler.set(pitch,0,0))
      for(const {s,arm,elbow} of limbs){
        mountStart.copy(arm.position).applyQuaternion(gunRigQ).add(gunSpine)
        gunPalm.fromArray(hands[s>0?0:1]).applyQuaternion(weapon.quaternion).add(gunCentre)
        // The glove centre is another 45 mm along the forearm. Reach
        // that point directly rather than iterating the wrist target.
        if(prone)proneWeaponPole(mountCentre,s,pitch,flat);else weaponPole(mountCentre,s,pitch)
        const [upper,lower]=mountBend(mountStart,gunPalm,.302,.315,mountCentre.x,mountCentre.y,mountCentre.z,true)
        arm.quaternion.copy(gunRigQ).invert().multiply(upper)
        elbow.quaternion.copy(upper).invert().multiply(lower)
      }
    }else weapon.quaternion.setFromEuler(gunEuler.set(lying?0:-.38,0,0))
    // Mount from the actual right palm, including the non-aiming poses.
    // The skeleton's glove1 is still the glove bone for other consumers.
    gunPalm.set(0,-.045,0)
    for(let b=right;b!==rig&&b!==model;b=b.parent)gunPalm.applyQuaternion(b.quaternion).add(b.position)
    weapon.position.copy(gunPalm).sub(gloveOffset.fromArray(hands[0]).applyQuaternion(weapon.quaternion))
  }
  function reset(){
    facing=1;lateral=0
    stride=pace=air=clock=lean=landing=harness=flat=hurt=duck=0
    wasAir=false
    pose(0,0,false)
    fresh=true
  }
  return {rig,pose,model,outfit,reset,weapon,sling,hold(id,grip=false){hands=weaponHands(id,grip)}}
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
