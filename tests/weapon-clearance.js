import {readFileSync} from 'node:fs'
import {troupe} from '../src/figure.js'
import {decodeCast} from '../src/cast.js'
import {actor,operatorSkins} from '../src/actor.js'
import {Vector3,Matrix4,Object3D} from 'three/webgpu'
import {weaponHands} from '../src/weapon-pose.js'
const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins()
// The rig has a randomized idle offset. Seed each construction alike so
// the diagnostic compares the same motion samples across revisions.
function seeded(n,make){
 let seed=961+n
 const random=Math.random
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 try{return make()}finally{Math.random=random}
}
const bodies=[...Array.from({length:cast.count},(_,n)=>seeded(n,()=>cast.make(n))),seeded(cast.count,()=>actor()),seeded(cast.count+1,()=>pool.make())]
// Diagnostic only: count head/neck-dominant skinned vertices inside the
// carbine stock or receiver on the sampled self/local render path. Mesh
// seams may duplicate vertices, and arm/clothing/sling intersections,
// other weapons, triangle crossings and the remote path need separate review.
const baseline=process.env.BASELINE==='1'
const point=new Vector3(),q=new Vector3(),inv=new Matrix4(),oldWeapon=new Object3D()
const parts=baseline?[[.27,.08,.1,.18,0],[0,.089,.115,.39,0]]:[[.27,.065,.085,.18,-.08],[0,.089,.115,.39,0]]
let worst=0,headHits=0,contact=0,samples=0,hitPoses=0
for(const [n,body] of bodies.entries()){
 const g=body.model.geometry,skel=body.model.skeleton,heads=new Set(skel.bones.map((b,i)=>/^(neck|head)/.test(b.name)?i:-1).filter(i=>i>=0)),{position,skinIndex,skinWeight}=g.attributes
 const headVerts=[]
 for(let i=0;i<position.count;i++){
   let weight=0
   for(let j=0;j<4;j++)if(heads.has(skinIndex.getComponent(i,j)))weight+=skinWeight.getComponent(i,j)
   if(weight>=.5)headVerts.push(i)
 }
 for(const pitch of [-1.45,-1.2,-.8,0,.8,1.45,1.59])for(const [speed,crouch] of [[0,false],[6,false],[2,true]]){
   body.hold?.('carbine');body.reset();samples++
   for(let t=0;t<36;t++)body.pose(1/60,speed,false,1,0,null,1,crouch,pitch)
   body.rig.updateMatrixWorld(true);skel.update()
   let weapon=body.weapon
   if(baseline){
     // Parent third-person range transform, not the new contact anchor.
     body.model.skeleton.getBoneByName('glove1').getWorldPosition(oldWeapon.position)
     oldWeapon.rotation.set(pitch,0,0,'YXZ');oldWeapon.translateY(.056);oldWeapon.translateZ(-.055)
     oldWeapon.updateMatrixWorld(true);weapon=oldWeapon
   }
   inv.copy(weapon.matrixWorld).invert()
   let hits=0,depth=0
   for(const i of headVerts){
     point.copy(body.model.applyBoneTransform(i,q.fromBufferAttribute(position,i))).applyMatrix4(body.model.matrixWorld).applyMatrix4(inv)
     // The stock/receiver's exact chamfered cross section (mesh-local).
     for(const [z,w,h,d,tilt] of parts){
       const x=point.x,y=point.y*Math.cos(tilt)+(point.z-z)*Math.sin(tilt),zz=(point.z-z)*Math.cos(tilt)-point.y*Math.sin(tilt)
       const a=w/2,b=h/2,e=baseline?0:Math.min(w,h)*.18
       const p=Math.min(a-Math.abs(x),b-Math.abs(y),d/2-Math.abs(zz),(a+b-e-Math.abs(x)-Math.abs(y))/Math.SQRT2)
       if(p>.002){hits++;depth=Math.max(depth,p)}
     }
   }
   const palm=body.model.skeleton.getBoneByName(body.figure?'handL':'glove-1').localToWorld(body.figure?new Vector3(.028,-.08,0):new Vector3(0,-.045,0))
   const gap=palm.distanceTo(weapon.localToWorld(new Vector3(...weaponHands('carbine')[1])))
   contact=Math.max(contact,gap)
   if(hits){hitPoses++;headHits+=hits;worst=Math.max(worst,depth);console.log({n,pitch,speed,crouch,hits,depth:+depth.toFixed(5)})}
 }
}
console.log({baseline,samples,hitPoses,headHits,worst,contact})
