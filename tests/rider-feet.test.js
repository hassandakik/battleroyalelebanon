// Regression for boots through decks/footrests and hips sunk into saddles.
// Exercise the actual skin, hardware geometry and chassis transform.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Quaternion,Raycaster} from 'three/webgpu'
import {decodeCast} from '../src/cast.js'
import {actor,operatorSkins} from '../src/actor.js'
import {troupe} from '../src/figure.js'
import {vehicle} from '../src/motor.js'
import {motorModel} from '../src/models.js'

const mounts={
 Bike:{grip:[.31,1.11,-.5],seat:[.972,.16],foot:[.32,.49,.06],half:[.115,.09]},
 Quad:{grip:[.4,1.2,-.46],seat:[1,.2],foot:[.39,.575,.1],half:[.13,.25]},
 Boat:{grip:[.12,1.05,.6],seat:[.87,1.25],foot:[.42,.46,.76],half:[.5,1.9]}
}
test('all realistic riders plant their actual boots and sit on visible vehicle supports',async()=>{
 const cast=troupe(await decodeCast(readFileSync('public/cast.bin')))
 let samples=0,worst=0,lowest=Infinity,highest=-Infinity,seatLow=Infinity,seatHigh=-Infinity,highestKnee=-Infinity
 try{
   for(const [kind,{seat,foot,half}] of Object.entries(mounts)){
     const v=vehicle(kind,3,1,8,.7),model=motorModel(v,null),root=model.root
     // Check the surfaces against the rendered chassis, not just pose targets.
     const surface=(x,y,z)=>{
       const origin=root.localToWorld(new Vector3(x,y+.1,z)),down=new Vector3(0,-1,0).applyQuaternion(root.quaternion)
       const hit=new Raycaster(origin,down,0,.2).intersectObject(root,true)[0]
       assert.ok(hit,kind+' missing support surface at '+[x,y,z])
       return root.worldToLocal(hit.point).y
     }
     for(let k=0;k<cast.count;k++){
       const body=cast.make(k),skin=body.model,skel=skin.skeleton
       const {position,skinIndex,skinWeight}=skin.geometry.attributes
       const at=name=>root.worldToLocal(skel.getBoneByName(name).getWorldPosition(new Vector3()))
       const skinned=new Vector3(),indices=skel.bones.map(b=>b.name)
       const weighted=(i,names,threshold=.5)=>{
         let weight=0
         for(let j=0;j<4;j++)if(names.includes(indices[skinIndex.getComponent(i,j)]))weight+=skinWeight.getComponent(i,j)
         return weight>threshold
       }
       const vertex=i=>root.worldToLocal(skin.localToWorld(skin.applyBoneTransform(i,skinned.fromBufferAttribute(position,i))))
       for(const [yaw,slope,bank] of [[0,0,0],[.7,-.1,.2],[2.6,.2,-.3]]){
         body.pose(1/60,5,false,1,0,null,1,false,.2)
         Object.assign(v,{yaw,slope,bank});model.draw();root.updateMatrixWorld(true)
         const ride=model.rider(body.rig)
         body.pose(0,0,false,1,0,null,0,true,null,true,false,0,ride)
         body.rig.updateMatrixWorld(true)
         const seatY=surface(0,...seat)
         assert.ok(Math.abs(seatY-seat[0])<.015,kind+' actual seat height '+seatY)
         // Central pelvis-weighted vertices, not the blended inner thigh.
         let pelvisBottom=Infinity
         for(let i=0;i<position.count;i++)if(weighted(i,['pelvis'],.7)){const p=vertex(i);if(Math.abs(p.x)<.11&&Math.abs(p.z-seat[1])<.18)pelvisBottom=Math.min(pelvisBottom,p.y)}
         const seatGap=pelvisBottom-seatY
         seatLow=Math.min(seatLow,seatGap);seatHigh=Math.max(seatHigh,seatGap)
         assert.ok(seatGap>-.018&&seatGap<.035,kind+' '+k+' pelvis surface gap '+seatGap)
         for(const [s,side] of [[-1,'L'],[1,'R']]){
           const [x,y,z]=foot,bone=skel.getBoneByName('foot'+side)
           const top=surface(s*x,y,z)
           assert.ok(Math.abs(top-y)<.003,kind+' actual footrest height '+top)
           const contact=root.worldToLocal(bone.localToWorld(new Vector3(0,-.105,-.065)))
           const error=contact.distanceTo(new Vector3(s*x,y,z))
           samples++;worst=Math.max(error,worst)
           assert.ok(error<.01,kind+' '+k+' '+side+' boot contact error '+error)
           assert.ok(bone.getWorldQuaternion(new Quaternion()).angleTo(root.quaternion)<1e-6,kind+' boot is not flat')
           const knee=at('shin'+side),hip=at('pelvis')
           highestKnee=Math.max(highestKnee,knee.y-hip.y)
           assert.ok(s*knee.x>.22&&knee.y>y+.12&&knee.y-hip.y<.1,kind+' '+k+' '+side+' knee placement '+knee.toArray()+' vs pelvis '+hip.toArray())
           let bottom=Infinity,contacts=0
           for(let i=0;i<position.count;i++)if(weighted(i,['foot'+side,'toe'+side])){
             const p=vertex(i)
             bottom=Math.min(bottom,p.y)
             if(p.y<=top+.015&&Math.abs(p.x-s*x)<half[0]&&Math.abs(p.z-z)<half[1])contacts++
           }
           const gap=bottom-top
           lowest=Math.min(lowest,gap);highest=Math.max(highest,gap)
           assert.ok(gap>-.012&&gap<.012&&contacts>0,kind+' '+k+' '+side+' skin sole gap '+gap+' contacts '+contacts)
         }
       }
       // Leaving the mounted stance must not retain the solved seat.
       body.rig.position.set(0,0,0);body.rig.quaternion.identity()
       body.pose(0,0,false);body.rig.updateMatrixWorld(true)
       assert.ok(skel.getBoneByName('pelvis').getWorldPosition(new Vector3()).y>.85,kind+' dismount stuck in seated pose')
       skin.skeleton.dispose()
     }
     root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   }
 }finally{cast.dispose()}
 console.log(samples,'boot contacts; worst anchor error',worst,'skin sole gap range',lowest,highest,'seat gap range',seatLow,seatHigh,'highest knee offset',highestKnee)
})

// Low quality and a missing or damaged pack use these same built-in rigs.
test('built-in and pooled riders share the visible seat, both grips and footrests',()=>{
 const pool=operatorSkins(),plain=actor(),pooled=pool.make()
 let worstPalm=0,worstSole=0,samples=0,skinLow=Infinity,skinHigh=-Infinity
 try{
   for(const [kind,{seat,foot,grip}] of Object.entries(mounts)){
     const v=vehicle(kind,3,1,8,0),model=motorModel(v,null),root=model.root
     for(const body of [plain,pooled])for(const [yaw,slope,bank] of [[0,0,0],[.7,-.1,.2],[2.6,.2,-.3]]){
       body.pose(1/60,5,false,1,0,null,1,false,.2)
       Object.assign(v,{yaw,slope,bank});model.draw();root.updateMatrixWorld(true)
       body.pose(0,0,false,1,0,null,0,true,null,true,false,0,model.rider(body.rig))
       body.rig.updateMatrixWorld(true)
       const bone=(name,p)=>root.worldToLocal(body.model.skeleton.getBoneByName(name).localToWorld(p))
       const hip=bone('pelvis',new Vector3())
       assert.ok(hip.distanceTo(new Vector3(0,seat[0]+.12,seat[1]))<.01)
       for(const s of [-1,1]){
         const sole=bone('boot'+s,new Vector3(0,-.093,-.055))
         const palm=bone('glove'+s,new Vector3(0,-.045,0))
         const soleError=sole.distanceTo(new Vector3(s*foot[0],foot[1],foot[2]))
         const palmError=palm.distanceTo(new Vector3(s*grip[0],grip[1],grip[2]))
         worstSole=Math.max(worstSole,soleError);worstPalm=Math.max(worstPalm,palmError);samples++
         assert.ok(soleError<.01&&palmError<.01,kind+' fallback sole/palm error '+soleError+'/'+palmError)
         assert.ok(body.model.skeleton.getBoneByName('boot'+s).getWorldQuaternion(new Quaternion()).angleTo(root.quaternion)<1e-6)
         const skin=body.model,{position,skinIndex,skinWeight}=skin.geometry.attributes
         const id=skin.skeleton.bones.indexOf(skin.skeleton.getBoneByName('boot'+s))
         let bottom=Infinity
         const vertex=new Vector3()
         for(let i=0;i<position.count;i++)if(skinIndex.getX(i)===id&&skinWeight.getX(i)>.5){
           skin.applyBoneTransform(i,vertex.fromBufferAttribute(position,i))
           bottom=Math.min(bottom,root.worldToLocal(skin.localToWorld(vertex)).y)
         }
         const gap=bottom-foot[1]
         skinLow=Math.min(skinLow,gap);skinHigh=Math.max(skinHigh,gap)
         assert.ok(Math.abs(gap)<.012,kind+' fallback rendered sole gap '+gap)
       }
       body.rig.position.set(0,0,0);body.rig.quaternion.identity();body.pose(0,0,false);body.rig.updateMatrixWorld(true)
       assert.ok(body.model.skeleton.getBoneByName('pelvis').getWorldPosition(new Vector3()).y>.85,kind+' fallback dismount stuck')
       for(const s of [-1,1]){
         const skel=body.model.skeleton,knee=skel.getBoneByName('knee'+s).rotation,foot=skel.getBoneByName('boot'+s).rotation,elbow=skel.getBoneByName('elbow'+s).rotation
         assert.equal(skel.getBoneByName('thigh'+s).rotation.y,0);assert.equal(knee.y,0);assert.equal(knee.z,0);assert.equal(foot.y,0);assert.equal(elbow.y,0);assert.equal(elbow.z,0)
       }
     }
     root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   }
 }finally{for(const b of [plain,pooled])b.model.skeleton.dispose();plain.model.geometry.dispose();plain.model.material.dispose();pool.dispose()}
 console.log(samples,'fallback contacts; worst palm',worstPalm,'worst sole',worstSole,'skin sole gap range',skinLow,skinHigh)
})
