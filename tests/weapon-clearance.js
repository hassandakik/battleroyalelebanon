import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {troupe} from '../src/figure.js'
import {decodeCast} from '../src/cast.js'
import {actor,operatorSkins} from '../src/actor.js'
import {Vector3,Matrix4,Object3D} from 'three/webgpu'
import {weaponHands} from '../src/weapon-pose.js'

// The rig has a randomized idle offset. Seed each construction alike so
// the diagnostic compares the same motion samples across revisions.
function seeded(n,make){
 let seed=961+n
 const random=Math.random
 Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
 try{return make()}finally{Math.random=random}
}

// Count head/neck-dominant skinned vertices inside the carbine stock or
// receiver on the sampled local render path. The 2 mm interior cutoff is
// unchanged. Mesh seams may duplicate vertices; this is not a complete
// mesh/mesh intersection test (clothing, helmet attachments, other weapons
// and triangle crossings still require separate review).
export async function inspectWeaponClearance({baseline=false,motion=false,verbose=false}={}){
 const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins()
 const bodies=[...Array.from({length:cast.count},(_,n)=>seeded(n,()=>cast.make(n))),seeded(cast.count,()=>actor()),seeded(cast.count+1,()=>pool.make())]
 const point=new Vector3(),q=new Vector3(),inv=new Matrix4(),oldWeapon=new Object3D()
 const parts=baseline?[[.27,.08,.1,.18,0],[0,.089,.115,.39,0]]:[[.27,.065,.085,.18,-.08],[0,.089,.115,.39,0]]
 const pitches=motion?[-1.59,-1.45,-1.2,-.8,-.4,0,.4,.8,1.2,1.45,1.59]:[-1.45,-1.2,-.8,0,.8,1.45,1.59]
 const directions=[[0,false,1,0,false],[6,false,1,0,false],[2,true,1,0,false]]
 if(motion)directions.push([3,false,0,1,false],[3,false,0,-1,false],[3,false,-1,0,false],[2,false,1,0,true])
 let worst=0,headHits=0,contact=0,rightContact=0,samples=0,hitPoses=0
 try{
   for(const [n,body] of bodies.entries()){
     const g=body.model.geometry,skel=body.model.skeleton,heads=new Set(skel.bones.map((b,i)=>/^(neck|head)/.test(b.name)?i:-1).filter(i=>i>=0)),{position,skinIndex,skinWeight}=g.attributes
     const headVerts=[]
     for(let i=0;i<position.count;i++){
       let weight=0
       for(let j=0;j<4;j++)if(heads.has(skinIndex.getComponent(i,j)))weight+=skinWeight.getComponent(i,j)
       if(weight>=.5)headVerts.push(i)
     }
     for(const pitch of pitches)for(const [speed,crouch,forward,side,jumping] of directions){
       body.hold?.('carbine');body.reset()
       const frames=motion?60:36
       for(let t=0;t<frames;t++){
         body.pose(1/60,speed,jumping,forward,side,null,jumping?1.5:1,crouch,pitch)
         if(motion?t%5!==4:t!==frames-1)continue
         samples++
         body.rig.updateMatrixWorld(true);skel.update()
         let weapon=body.weapon
         if(baseline){
           // Original third-person range transform before the shared palm anchor.
           skel.getBoneByName('glove1').getWorldPosition(oldWeapon.position)
           oldWeapon.rotation.set(pitch,0,0,'YXZ');oldWeapon.translateY(.056);oldWeapon.translateZ(-.055)
           oldWeapon.updateMatrixWorld(true);weapon=oldWeapon
         }
         inv.copy(weapon.matrixWorld).invert()
         let hits=0,depth=0
         for(const i of headVerts){
           point.copy(body.model.applyBoneTransform(i,q.fromBufferAttribute(position,i))).applyMatrix4(body.model.matrixWorld).applyMatrix4(inv)
           for(const [z,w,h,d,tilt] of parts){
             const x=point.x,y=point.y*Math.cos(tilt)+(point.z-z)*Math.sin(tilt),zz=(point.z-z)*Math.cos(tilt)-point.y*Math.sin(tilt)
             const a=w/2,b=h/2,e=baseline?0:Math.min(w,h)*.18
             const p=Math.min(a-Math.abs(x),b-Math.abs(y),d/2-Math.abs(zz),(a+b-e-Math.abs(x)-Math.abs(y))/Math.SQRT2)
             if(p>.002){hits++;depth=Math.max(depth,p)}
           }
         }
         for(const s of [-1,1]){
           const palm=skel.getBoneByName(body.figure?(s>0?'handR':'handL'):'glove'+s)
             .localToWorld(body.figure?q.set(-s*.028,-.08,0):q.set(0,-.045,0))
           const gap=palm.distanceTo(weapon.localToWorld(point.fromArray(weaponHands('carbine')[s>0?0:1])))
           if(s>0)rightContact=Math.max(rightContact,gap)
           else contact=Math.max(contact,gap)
         }
         if(hits){
           hitPoses++;headHits+=hits;worst=Math.max(worst,depth)
           if(verbose)console.log({n,pitch,speed,crouch,forward,side,jumping,t,hits,depth:+depth.toFixed(5)})
         }
       }
     }
   }
 }finally{
   for(const b of bodies)b.model.skeleton.dispose()
   bodies[cast.count].model.geometry.dispose();bodies[cast.count].model.material.dispose()
   pool.dispose();cast.dispose()
 }
 return {baseline,motion,samples,hitPoses,headHits,worst,contact,rightContact}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
 console.log(await inspectWeaponClearance({baseline:process.env.BASELINE==='1',motion:process.env.MOTION==='1',verbose:process.env.VERBOSE!=='0'}))
