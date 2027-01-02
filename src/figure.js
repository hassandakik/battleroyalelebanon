import {mountBend} from './mount.js'
import {weaponHands,weaponOrigin,weaponPole,proneBlendPitch,transitioningWeapon,proneWeaponPole,backMount} from './weapon-pose.js'
// Realistic rigged figures from the character pack (src/cast.js). A figure
// answers the same calls as the built-in soldier in src/actor.js (rig, pose,
// outfit, reset and the hand, back and boot anchors), so the two can stand in
// for each other. Display only: nothing here decides an outcome.
//
// Every bone rests with its limb straight down and its hinge across the
// body, facing -Z like the soldier. Standing, walking and running come from
// recorded motions; crouching, lying, falling, the parachute, a saddle and
// the hands on a weapon are set from the pose arguments.
import * as T from 'three/webgpu'
import {castBones,decodeCast} from './cast.js'
import {fromBase64} from './unpack.js'
import {legTarget,bootClearance} from './gait.js'

const names=castBones.map(b=>b[0]),up=castBones.map(b=>b[1]),N=names.length
const B=Object.fromEntries(names.map((n,i)=>[n,i]))
const limbs=[-1,1].map(s=>{
 const k=s<0?'L':'R'
 return {s,collar:B['collar'+k],arm:B['arm'+k],fore:B['fore'+k],hand:B['hand'+k],thigh:B['thigh'+k],shin:B['shin'+k],foot:B['foot'+k],toe:B['toe'+k]}
})
// Cloth is multiplied by the outfit colour; the armbands take the trim.
export const looks={
 Cedar:{cloth:[.6,.8,.74],band:0xff682c},
 Coast:{cloth:[.46,.66,1],band:0x91ddff},
 Dune:{cloth:[1,.8,.55],band:0xffd77b},
 Orchard:{cloth:[.6,.9,.5],band:0xf0c480}
}
// Which figure the player's own Outfit setting picks.
const chosen={Cedar:0,Coast:1,Dune:3,Orchard:2}
export const ownFigure=(name,count)=>(chosen[name]??0)%count

// The pack arrives after the first screen: a separate file on the hosted
// site, a block of text inside the single-file pages. Until it is here, and
// for good if it is missing or damaged, the built-in soldier is drawn.
let company=null,calling=null
export const figures=()=>company
export function summon(){
 return calling??=(async()=>{
   try{
     const inside=document.getElementById('cast')
     if(!inside&&location.protocol==='file:')return null
     let bytes
     if(inside)bytes=fromBase64(inside.textContent.replace(/\s+/g,''))
     else{
       const answer=await fetch('cast.bin')
       if(!answer.ok)return null
       bytes=new Uint8Array(await answer.arrayBuffer())
     }
     const cast=await decodeCast(bytes)
     company=troupe(cast,await pictures(cast))
   }catch{company=null}
   return company
 })()
}
// How many realistic figures a quality tier may show at once, and how near.
export const allowance={Low:{most:0,near:0},Medium:{most:4,near:26},High:{most:8,near:40}}
// Realistic figures cost more to draw than the built-in soldier, so they
// are handed out one at a time while frames keep coming quickly and taken
// back one at a time while they do not: a device that is already slow draws
// none. Call once a frame; returns how many may be shown now.
export function pacing(){
 let pace=1/60,grant=0,step=0,calm=1
 return (most,dt)=>{
   if(dt>0){
     // About half a second of frames, each counted at most as 0.15 s.
     pace+=(Math.min(dt,.15)-pace)*Math.min(1,dt*2)
     step-=dt
     if(pace>1/22){
       // Under 22 frames a second: give one back every half second, and
       // ask for four calm seconds before taking any again.
       calm=4
       if(step<=0&&grant>0){grant--;step=.5}
     }else{
       calm-=dt
       // Over 28 frames a second, after the calm: one more.
       if(pace<1/28&&calm<=0&&step<=0&&grant<most){grant++;step=.5}
     }
   }
   if(grant>most)grant=most
   return grant
 }
}
// Which figure stands for a player: steady for the whole match.
export function faceOf(id,count){
 let h=2166136261
 for(const ch of String(id))h=Math.imul(h^ch.charCodeAt(0),16777619)
 return (h>>>0)%count
}

export async function pictures(cast){
 return Promise.all(cast.avatars.map(a=>createImageBitmap(new Blob([a.picture],{type:'image/webp'}))))
}

// Shared meshes, pictures and materials for every figure on the page.
export function troupe(cast,images=[]){
 const reference=cast.avatars[0].rest[1]
 const kinds=cast.avatars.map((a,i)=>{
   const base=new T.BufferGeometry()
   base.setAttribute('position',new T.BufferAttribute(a.position,3))
   base.setAttribute('normal',new T.BufferAttribute(a.normal,3))
   base.setAttribute('uv',new T.BufferAttribute(a.uv,2))
   base.setAttribute('skinIndex',new T.BufferAttribute(a.joints,4))
   base.setAttribute('skinWeight',new T.BufferAttribute(a.weight,4))
   base.setIndex(new T.BufferAttribute(a.index,1))
   let map=null
   if(images[i]){
     map=new T.Texture(images[i])
     map.flipY=false;map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;map.needsUpdate=true
   }
   const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.9,metalness:0})
   const rest=[],inverses=[]
   const p=new T.Vector3(),q=new T.Quaternion(),one=new T.Vector3(1,1,1)
   for(let b=0;b<N;b++){
     rest.push(new T.Vector3().fromArray(a.rest,b*3))
     inverses.push(new T.Matrix4().compose(p.fromArray(a.bind,b*7),q.fromArray(a.bind,b*7+3),one).invert())
   }
   const hip=rest[B.pelvis].y,thigh=rest[B.shinR].length(),shin=rest[B.footR].length()
   // Measure the central rear torso from the actual bind mesh once per
   // avatar. Some outfits have a thick rucksack and others have a vest.
   let backDepth=0
   for(let i=0;i<a.verts;i++){
     p.fromArray(a.position,i*3).applyMatrix4(inverses[B.ribs])
     if(Math.abs(p.x)<.15&&Math.abs(p.y)<.16)backDepth=Math.max(backDepth,p.z)
   }
   const variants=new Map()
   function variant(name){
     let g=variants.get(name)
     if(g)return g
     const look=looks[name]||looks.Cedar,band=new T.Color(look.band),colors=new Uint8Array(a.verts*4)
     for(let v=0;v<a.verts;v++){
       // WebGPU vertex strides must be four-byte aligned. The opaque
       // alpha also keeps normalized RGBA equivalent to RGB on WebGL.
       colors[v*4+3]=255
       const t=a.tone[v]
       if(t===255){colors[v*4]=band.r*255;colors[v*4+1]=band.g*255;colors[v*4+2]=band.b*255;continue}
       for(let k=0;k<3;k++)colors[v*4+k]=255*(1+(look.cloth[k]-1)*t/200)
     }
     g=new T.BufferGeometry()
     for(const key in base.attributes)g.setAttribute(key,base.attributes[key])
     g.setAttribute('color',new T.BufferAttribute(colors,4,true))
     g.setIndex(base.index)
     // Figures are placed by the match and never culled one by one.
     g.boundingSphere=new T.Sphere(new T.Vector3(0,.9,0),1.7)
     variants.set(name,g)
     return g
   }
   return {name:a.name,material,map,rest,inverses,variant,variants,base,backDepth,scale:hip/reference,
     hip,thigh,shin,ankle:hip-thigh-shin,sole:hip-thigh-shin+rest[B.toeR].y,upper:rest[B.foreR].length(),fore:rest[B.handR].length()}
 })
 return {
   count:kinds.length,kinds,
   make:(kind=0,solids=[])=>figure(kinds[kind%kinds.length],cast.clips,solids),
   dispose(){
     for(const k of kinds){
       for(const g of k.variants.values())g.dispose()
       k.variants.clear();k.base.dispose();k.material.dispose();k.map?.dispose()
     }
   }
 }
}

const qa=new T.Quaternion(),qb=new T.Quaternion(),qc=new T.Quaternion(),euler=new T.Euler()
const va=new T.Vector3(),vb=new T.Vector3(),vc=new T.Vector3(),vd=new T.Vector3(),ve=new T.Vector3(),vf=new T.Vector3()
const basis=new T.Matrix4(),X=new T.Vector3(),Y=new T.Vector3(),Z=new T.Vector3()
const turn=(x,y,z,order='XYZ')=>qa.setFromEuler(euler.set(x,y,z,order))
const smooth=(x,a,b)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)}

function figure(kind,clips,solids){
 const rig=new T.Group(),bones=names.map((n,i)=>{
   const b=new T.Bone();b.name=n;b.position.copy(kind.rest[i]);return b
 })
 for(let i=1;i<N;i++)bones[up[i]].add(bones[i])
 const model=new T.SkinnedMesh(kind.variant('Cedar'),kind.material)
 model.add(bones[0]);rig.add(model)
 model.bind(new T.Skeleton(bones,kind.inverses),new T.Matrix4())
 model.castShadow=model.receiveShadow=true;model.frustumCulled=false
 // The game asks for these by the soldier's bone names.
 const grip=new T.Object3D(),sling=backMount(bones[B.ribs],.035,kind.backDepth+.018),anchors={glove1:grip}
 grip.name='Weapon anchor';grip.userData.weaponAnchor=true
 rig.add(grip)
 for(const {s,foot} of limbs){
   const sole=new T.Object3D()
   sole.position.y=.093-kind.ankle;bones[foot].add(sole);anchors['boot'+s]=sole
 }
 const find=model.skeleton.getBoneByName.bind(model.skeleton)
 model.skeleton.getBoneByName=name=>anchors[name]||find(name)

 const local=names.map(()=>new T.Quaternion()),world=names.map(()=>new T.Quaternion()),point=names.map(()=>new T.Vector3())
 const root=new T.Vector3(),slope=new T.Quaternion(),held=new T.Vector3(),palm=new T.Vector3(),wrist=new T.Vector3()
 const kept=[new T.Quaternion(),new T.Quaternion(),new T.Quaternion()]
 // Joint places and turns in the figure's own frame, from the local turns.
 function solve(){
   world[0].copy(local[0]);point[0].copy(root)
   for(let i=1;i<N;i++){
     const p=up[i]
     world[i].multiplyQuaternions(world[p],local[i])
     point[i].copy(kind.rest[i]).applyQuaternion(world[p]).add(point[p])
   }
 }
 // Blend a recorded motion into the pose: its share of the total so far.
 let mixed=0
 function play(clip,at,weight){
   if(weight<=0)return
   const f=(at-Math.floor(at))*clip.frames,i0=Math.floor(f)%clip.frames,i1=(i0+1)%clip.frames,t=f-Math.floor(f)
   const a=clip.turn,o0=i0*N*4,o1=i1*N*4,share=weight/(mixed+weight)
   for(let b=0;b<N;b++){
     const x0=a[o0+b*4],y0=a[o0+b*4+1],z0=a[o0+b*4+2],w0=a[o0+b*4+3]
     let x1=a[o1+b*4],y1=a[o1+b*4+1],z1=a[o1+b*4+2],w1=a[o1+b*4+3]
     if(x0*x1+y0*y1+z0*z1+w0*w1<0){x1=-x1;y1=-y1;z1=-z1;w1=-w1}
     qa.set(x0+(x1-x0)*t,y0+(y1-y0)*t,z0+(z1-z0)*t,w0+(w1-w0)*t).normalize()
     if(mixed)local[b].slerp(qa,share);else local[b].copy(qa)
   }
   const r=clip.root
   va.set(r[i0*3]+(r[i1*3]-r[i0*3])*t,(r[i0*3+1]+(r[i1*3+1]-r[i0*3+1])*t)*kind.scale,r[i0*3+2]+(r[i1*3+2]-r[i0*3+2])*t)
   if(mixed)root.lerp(va,share);else root.copy(va)
   mixed+=weight
 }
 // Ease a bone toward a turn given in its parent's frame, and keep its
 // turn in the figure's frame current for the bones below it.
 function bend(i,q,w){
   if(w>=1)local[i].copy(q);else if(w>0)local[i].slerp(q,w)
   if(i)world[i].multiplyQuaternions(world[up[i]],local[i]);else world[0].copy(local[0])
 }
 // The same for a turn given in the figure's frame.
 const aim=(i,q,w)=>bend(i,qb.copy(world[up[i]]).invert().multiply(q),w)
 const rest=new T.Quaternion()
 // Treat a held palm as the end of the forearm plus the actual offset
 // in the glove. Solve this combined segment directly: iterating a
 // wrist target can oscillate when the grip is close to the shoulder.
 const heldFore=limbs.map(({s})=>{
   const roll=s>0?0:-.5
   const fromElbow=new T.Vector3(-s*.028,-.08,0).applyQuaternion(turn(0,roll,0))
   fromElbow.y-=kind.fore
   const length=fromElbow.length()
   return {roll,length,correction:new T.Quaternion().setFromUnitVectors(fromElbow.normalize(),new T.Vector3(0,-1,0))}
 })
 // Two-bone reach: shoulder to wrist, elbow toward the pole. Needs solve().
 function reach(limb,target,pole,roll=0,palmSegment=null){
   // The caller may use the same scratch vector as the direction below.
   vc.copy(pole)
   const S=point[limb.arm],d=vb.copy(target).sub(S),fore=palmSegment?.length??kind.fore,far=(kind.upper+fore)*.995
   const length=Math.min(far,Math.max(.08,palmSegment?Math.abs(kind.upper-fore)+.001:0,d.length()))
   d.normalize()
   const a=(kind.upper*kind.upper-fore*fore+length*length)/(2*length),h=Math.sqrt(Math.max(1e-6,kind.upper*kind.upper-a*a))
   vc.addScaledVector(d,-vc.dot(d))
   if(vc.lengthSq()<1e-8){
     // Even a target parallel to the bend pole needs a stable hinge.
     vc.set(0,1,0)
     if(Math.abs(d.y)>.9)vc.set(1,0,0)
     vc.addScaledVector(d,-vc.dot(d))
   }
   vc.normalize()
   const E=vd.copy(S).addScaledVector(d,a).addScaledVector(vc,h)
   const W=ve.copy(S).addScaledVector(d,length)
   const u=vf.copy(E).sub(S).normalize(),f=W.sub(E).normalize()
   X.crossVectors(u,f).normalize()
   Y.copy(u).negate();Z.crossVectors(X,Y)
   aim(limb.arm,qc.setFromRotationMatrix(basis.makeBasis(X,Y,Z)),1)
   Y.copy(f).negate();Z.crossVectors(X,Y)
   qc.setFromRotationMatrix(basis.makeBasis(X,Y,Z))
   if(palmSegment)qc.multiply(palmSegment.correction)
   aim(limb.fore,qc,1)
   bend(limb.hand,turn(0,roll,0),1)
 }
 // Place the ankle above the contact surface, with its boot flat in
 // the chassis frame. The knee bends forward and out past the bodywork.
 function plant(limb,feet,w){
   const {s,thigh,shin,foot,toe}=limb,S=point[thigh]
   const [upper,lower]=mountBend(S,vb.set(s*feet[0],feet[1]+.105,feet[2]+.065),kind.thigh,kind.shin,s*.95,0,-1)
   aim(thigh,upper,w);aim(shin,lower,w)
   aim(foot,qa.identity(),w);bend(toe,qa.identity(),w)
 }
 const keep=limb=>{kept[0].copy(local[limb.arm]);kept[1].copy(local[limb.fore]);kept[2].copy(local[limb.hand])}
 // Ease from the kept arm toward the one just reached.
 function settle(limb,w){
   const {arm,fore,hand}=limb
   if(w<1){
     local[arm].copy(qc.copy(kept[0]).slerp(local[arm],w))
     local[fore].copy(qc.copy(kept[1]).slerp(local[fore],w))
     local[hand].copy(qc.copy(kept[2]).slerp(local[hand],w))
   }
   for(const i of [arm,fore,hand])world[i].multiplyQuaternions(world[up[i]],local[i])
 }

 let selected
 function outfit(name){
   if(selected===name)return
   model.geometry=kind.variant(name);selected=name
 }
 outfit('Cedar')
 let hands=weaponHands('carbine')
 const walk=clips.walk,run=clips.run,sprint=clips.sprint,idle=clips.idle
 const speedOf=c=>c.stride*c.fps/c.frames
 const walkSpeed=speedOf(walk),runSpeed=speedOf(run),sprintSpeed=speedOf(sprint)
 let facing=1,lateral=0,phase=0,pace=0,air=0,clock=0,lean=0,landing=0,harness=0,wasAir=false
 let moving=0,duck=0,flat=0,saddle=0,ready=0,hurt=0,fresh=true
 // Each figure idles out of step with its neighbours.
 const offset=Math.random()
 function pose(dt,speed,jumping,forward=1,side=0,normal=null,clearance=1,crouch=false,pitch=null,riding=false,chute=false,lying=0,ride=null){
   clock+=dt
   // The first pose after a reset, and a pose with no time step, take
   // their stance at once.
   const ease=rate=>fresh||!dt?1:1-Math.exp(-dt*rate)
   const blend=ease(14),steer=pace<.01?1:ease(20)
   facing+=(forward-facing)*steer;lateral+=(side-lateral)*steer
   pace+=(Math.min(speed/6,1)-pace)*blend
   if(wasAir&&!jumping)landing=Math.min(.09,.1*air)
   wasAir=jumping
   landing*=Math.exp(-dt*11)
   lean+=(lateral*pace-lean)*blend
   air+=(Number(jumping)-air)*blend
   harness=jumping?harness+(Number(chute)-harness)*blend:0
   moving+=(smooth(speed,.15,.9)-moving)*blend
   duck+=(Number(crouch&&!riding&&!lying)-duck)*ease(12)
   flat+=(Number(!!lying)-flat)*ease(8)
   hurt+=(Number(lying>1)-hurt)*ease(8)
   if(riding||chute||jumping&&!lying)flat=hurt=0
   if(flat<.001)flat=0
   else if(flat>.999)flat=1
   if(hurt<.001)hurt=0
   else if(hurt>.999)hurt=1
   saddle+=(Number(riding)-saddle)*ease(12)
   ready+=(Number(pitch!==null&&!lying&&!riding)-ready)*ease(16)
   fresh=false
   // Step length follows the speed through the three recorded gaits.
   let w0=1,w1=0,w2=0
   if(speed>runSpeed){w0=0;w2=Math.min(1,(speed-runSpeed)/(sprintSpeed-runSpeed));w1=1-w2}
   else if(speed>walkSpeed){w1=(speed-walkSpeed)/(runSpeed-walkSpeed);w0=1-w1}
   const step=(w0*walk.stride+w1*run.stride+w2*sprint.stride)*Math.min(1.2,Math.max(1,speed/sprintSpeed))
   phase+=(facing<0?-1:1)*speed*dt/step
   phase-=Math.floor(phase)
   mixed=0
   play(idle,offset+clock*idle.fps/idle.frames,1-moving)
   play(walk,phase,moving*w0);play(run,phase,moving*w1);play(sprint,phase,moving*w2)
   root.y-=landing+.29*duck
   root.z+=.05*duck
   local[B.spine].multiply(turn(-.2*duck,0,-lean*.1))
   local[B.chest].multiply(turn(-.2*duck,0,0))
   local[B.ribs].multiply(turn(-.18*duck,0,0))
   local[B.neck].multiply(turn(.2*duck,0,0))
   local[B.head].multiply(turn(.22*duck,0,0))
   const tilted=!!normal&&!jumping&&normal.y>=.7&&normal.y<=.99999
   solve()
   // Sideways and backward steps, a crouch and the stairs are placed foot
   // by foot; the recorded gaits only know how to go forward.
   const straight=Math.max(0,Math.abs(facing)-.8*Math.abs(lateral))
   const placed=Math.max(duck,moving*(1-straight))
   const ground=!jumping&&!riding&&(!lying||flat<1)
   const floating=jumping?air*smooth(clearance,0,.6):0
   const angle=2*Math.PI*(phase+.5),metresPerRad=step/(2*Math.PI)
   for(const limb of limbs){
     const {s,thigh,shin,foot,toe}=limb
     const stagger=-s*.1*duck*(1-moving)
     if(ground&&(placed>0||solids.length)){
       const hipY=point[thigh].y,a=angle+(s<0?Math.PI:0)
       let weight=placed,target=legTarget(a,hipY,pace,facing,lateral,metresPerRad,0,0,stagger,kind.thigh,kind.shin,kind.ankle)
       if(!tilted&&solids.length){
         const {rise,dx,dz}=bootClearance(solids,rig,point[thigh].x+target.x,target.z)
         if(rise||dx||dz){weight=1;target=legTarget(a,hipY,pace,facing,lateral,metresPerRad,rise,dx,dz+stagger,kind.thigh,kind.shin,kind.ankle)}
       }
       if(weight>0){
         aim(thigh,turn(target.hip,0,target.roll,'ZXY'),weight)
         bend(shin,turn(target.knee,0,0),weight)
         aim(foot,qa.identity(),weight)
         bend(toe,qa.identity(),weight)
       }
     }
     if(floating){
       aim(thigh,turn(s===1?.95:.25,0,0),floating)
       bend(shin,turn(-.96,0,0),floating)
       bend(foot,turn(-.08,0,0),floating)
     }
     if(harness){
       aim(thigh,turn(.15,0,-s*.05),harness)
       bend(shin,turn(-.24,0,0),harness)
     }
   }
   if(ground&&!tilted){
     // Recorded steps on other leg lengths: never let a sole sink.
     solve()
     let low=0
     for(const {foot,toe} of limbs)low=Math.min(low,point[foot].y-kind.ankle,point[toe].y-kind.sole)
     root.y-=low
   }
   // Arms swing with the recorded gait unless something below takes them.
   const fall=Math.max(floating,air*.6)*(1-harness)
   for(const limb of limbs){
     const {s}=limb
     if(fall>0){
       bend(limb.collar,rest,fall)
       aim(limb.arm,turn(.25,0,s*1.05),fall)
       bend(limb.fore,turn(.75,0,0),fall)
       bend(limb.hand,rest,fall)
     }
     if(harness){
       // Hands up on the canopy risers.
       bend(limb.collar,rest,harness)
       aim(limb.arm,turn(.52,0,s*2.38),harness)
       bend(limb.fore,turn(.7,0,0),harness)
       bend(limb.hand,rest,harness)
     }
   }
   if(saddle){
     // Seated, leaning to the bars. The game places the rig on the saddle.
     root.lerp(va.set(0,ride?ride.seat[0]+.055:kind.hip-.29,ride?ride.seat[1]:0),saddle)
     bend(B.pelvis,turn(ride?-.22:-.12,0,0),saddle)
     bend(B.spine,turn(ride?-.32:-.2,0,0),saddle);bend(B.chest,turn(ride?-.25:-.18,0,0),saddle);bend(B.ribs,turn(-.13,0,0),saddle)
     bend(B.neck,turn(ride?.37:.25,0,0),saddle);bend(B.head,turn(ride?.45:.3,0,0),saddle)
     for(const limb of limbs){
       const {s}=limb
       aim(limb.thigh,turn(1.18,0,s*.26,'ZXY'),saddle)
       bend(limb.shin,turn(-1.54,0,0),saddle)
       bend(limb.foot,turn(.36,0,0),saddle)
       bend(limb.collar,rest,saddle)
     }
     solve()
     if(ride)for(const limb of limbs)plant(limb,ride.feet,saddle)
     for(const limb of limbs){
       keep(limb)
       if(ride){
         const grip=ride.grip
         palm.set(limb.s*grip[0],grip[1],grip[2])
         wrist.copy(palm)
         for(let pass=0;pass<4;pass++){
           if(pass)wrist.copy(palm).sub(vc.set(-limb.s*.028,-.08,0).applyQuaternion(world[limb.hand]))
           reach(limb,wrist,va.set(limb.s*.5,-1,.2))
         }
       }else reach(limb,va.set(limb.s*.24,.875,-.78),vb.set(limb.s*.5,-1,.2))
       settle(limb,saddle)
     }
   }
   if(tilted){
     // Lower body in the support plane, upper body upright, as the
     // built-in soldier stands on a slope.
     const c=Math.cos(rig.rotation.y),s=Math.sin(rig.rotation.y)
     slope.set(s*normal.x+c*normal.z,0,-(c*normal.x-s*normal.z),1+normal.y).normalize()
     solve()
     qc.copy(world[B.spine])
     local[B.pelvis].premultiply(slope);root.applyQuaternion(slope)
     local[B.spine].copy(qa.copy(local[B.pelvis]).invert().multiply(qc))
   }
   if(flat){
     // Face down on the elbows, or slumped when knocked down. Opposite arm
     // and leg reach together as the body crawls.
     root.lerp(va.set(0,.2,0),flat)
     // The knees need extra clearance while the pelvis rotates to horizontal.
     root.y+=.46*flat*(1-flat)*(1-hurt)
     bend(B.pelvis,turn(-1.48,-.35*(1-hurt),0,'YXZ'),flat)
     const low=.02*hurt+.2*(1-hurt),look=-.1*hurt+.62*(1-hurt)
     bend(B.spine,turn(low*.3,0,0),flat);bend(B.chest,turn(low*.35,0,0),flat);bend(B.ribs,turn(low*.35,0,0),flat)
     bend(B.neck,turn(look*.45,0,0),flat);bend(B.head,turn(look*.55,0,0),flat)
     const crawl=Math.sin(2*Math.PI*phase)*Math.min(1,speed/1.1)
     for(const limb of limbs){
       const {s}=limb,r=s*crawl
       bend(limb.collar,rest,flat)
       qc.copy(turn(s>0?2.7:1.3,0,s*.35)).slerp(turn(1.9+.32*r,0,s*.42),1-hurt)
       bend(limb.arm,qc,flat)
       bend(limb.fore,turn((s>0?.3:1.5)*hurt+(1.25-.3*r)*(1-hurt),0,0),flat)
       bend(limb.hand,rest,flat)
       bend(limb.thigh,turn(hurt*(.06-.22*r)+(1-hurt)*(-.025-.16*r),0,s*.16,'ZXY'),flat)
       bend(limb.shin,turn(-.12*hurt-.33*(1-hurt)-.55*Math.max(0,-r),0,0),flat)
       bend(limb.foot,turn(.95,0,0),flat);bend(limb.toe,rest,flat)
     }
     if(flat<1&&hurt<.1){
       solve()
       let low=0
       for(const {foot,toe} of limbs)low=Math.min(low,point[foot].y-kind.ankle,point[toe].y-kind.sole)
       root.y-=low
     }
   }
   const prone=(lying===1||flat>0&&pitch!==null&&!lying&&hurt<.1)&&!riding&&!chute
   const p=prone?proneBlendPitch(pitch,flat):pitch??0,c=Math.cos(p),sn=Math.sin(p)
   if(prone||ready>0){
     // Shoulder the weapon: the chest turns to it and both hands go to it.
     const stand=prone?1-flat:ready
     local[B.chest].multiply(turn(-p*.18*(prone?stand:1),-.2*stand,0))
     local[B.ribs].multiply(turn(-p*.22*(prone?stand:1),-.24*stand,0))
     local[B.neck].multiply(turn(p*.34*(prone?stand:1),.2*stand,0))
     local[B.head].multiply(turn(p*.62*(prone?stand:1),.22*stand,0))
     solve()
     // The point the weapon is drawn at swings about the shoulder line.
     if(prone)transitioningWeapon(held,point[B.ribs],kind.upper+kind.fore,p,hands,point[B.head].x,point[limbs[0].arm],point[limbs[1].arm],kind.upper+heldFore[0].length,flat)
     else weaponOrigin(held,point[B.ribs],kind.upper+kind.fore,p,hands,point[B.head].x,point[limbs[0].arm],kind.upper+heldFore[0].length)
     const [right,left]=hands
     for(const limb of limbs){
       const own=limb.s>0,[x,y,z]=own?right:left
       palm.set(held.x+x,held.y+y*c-z*sn,held.z+z*c+y*sn)
       keep(limb)
       const segment=heldFore[own?1:0]
       reach(limb,palm,prone?proneWeaponPole(va,limb.s,p,flat):weaponPole(va,limb.s,p),segment.roll,segment)
       settle(limb,prone?1:ready)
     }
   }
   bones[0].position.copy(root)
   for(let i=0;i<N;i++)bones[i].quaternion.copy(local[i].normalize())
   // The weapon hangs from the right hand when it is not shouldered.
   solve()
   const hand=limbs[1].hand
   vb.set(-.028,-.08,0).applyQuaternion(world[hand]).add(point[hand])
   // Relative to the actual right palm even during stance changes: a
   // weapon never detaches just because the body is blending into a pose.
   grip.quaternion.copy(turn(prone?p:p*ready+(lying?0:-.38)*(1-ready),0,0))
   grip.position.copy(vb).sub(vc.fromArray(hands[0]).applyQuaternion(grip.quaternion))
 }
 function reset(){
   facing=1;lateral=0
   phase=pace=air=clock=lean=landing=harness=moving=duck=flat=saddle=ready=hurt=0
   wasAir=false;fresh=true
   pose(0,0,false)
   fresh=true
 }
 reset()
 return {rig,pose,model,outfit,reset,weapon:grip,sling,hold(id,grip=false){hands=weaponHands(id,grip)},figure:true}
}
