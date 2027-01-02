import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Quaternion,Euler} from 'three/webgpu'
import {decodeCast} from '../src/cast.js'
import {troupe} from '../src/figure.js'
import {actor,operatorSkins} from '../src/actor.js'
import {weaponHands,pronePitch} from '../src/weapon-pose.js'

test('prone entry, travel, exit and weapon swaps retain actual palm contacts on both rigs',async()=>{
 const cast=troupe(await decodeCast(readFileSync('public/cast.bin'))),pool=operatorSkins()
 const bodies=[],random=Math.random
 try{
   let seed=961;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
   for(let i=0;i<cast.count;i++)bodies.push(cast.make(i))
   bodies.push(actor(),pool.make())
 }finally{Math.random=random}
 const p=new Vector3(),q=new Vector3(),rot=new Quaternion(),target=new Quaternion(),e=new Euler()
 let samples=0,right=0,left=0,transition=0,angular=0,floor=0,transitionAt,floorAt
 try{
   for(const [index,b] of bodies.entries()){
     const skel=b.model.skeleton
     for(const [id,grip] of [['carbine',false],['bolt',true],['revolver',false]])for(const pitch of [-1.45,0,1.45])for(const crouch of [false,true]){
       b.reset();b.hold(id,grip);b.pose(0,0,false,1,0,null,1,crouch,pitch)
       let previous=b.weapon.position.clone(),orientation=b.weapon.quaternion.clone()
       for(let t=0;t<150;t++){
         const lying=t<76?1:0,held=t>=60&&t<76?'pistol':id,equipped=held===id&&grip
         b.hold(held,equipped)
         b.pose(1/60,lying&&t>=20&&t<60?1.1:0,false,t<40?1:-1,0,null,1,!!lying||crouch,pitch,false,false,lying)
         b.rig.updateMatrixWorld(true);skel.update()
         const name=[index,id,pitch,crouch,t].join('/')
         for(const [i,s] of [1,-1].entries()){
           const bone=skel.getBoneByName(b.figure?(s>0?'handR':'handL'):'glove'+s)
           const dist=bone.localToWorld(b.figure?p.set(-s*.028,-.08,0):p.set(0,-.045,0))
             .distanceTo(b.weapon.localToWorld(q.fromArray(weaponHands(held,equipped)[i])))
           if(i){left=Math.max(left,dist);assert.ok(dist<.045,name+' left '+dist)}
           else{right=Math.max(right,dist);assert.ok(dist<1e-6,name+' right '+dist)}
         }
         if(t===59||t===149){
           target.setFromEuler(e.set(t===59?pronePitch(pitch):pitch,0,0))
           assert.ok(b.weapon.getWorldQuaternion(rot).angleTo(target)<.002,name+' settled pitch')
         }
         // Do not measure change of shape during an intentional weapon swap.
         if(t!==60&&t!==76){
           if(previous.distanceTo(b.weapon.position)>transition){transition=previous.distanceTo(b.weapon.position);transitionAt=name}
           angular=Math.max(angular,orientation.angleTo(b.weapon.quaternion))
         }
         previous.copy(b.weapon.position);orientation.copy(b.weapon.quaternion)
         if(t%5===4&&lying){
           const positions=b.model.geometry.attributes.position
           for(let v=0;v<positions.count;v++){
             b.model.applyBoneTransform(v,p.fromBufferAttribute(positions,v)).applyMatrix4(b.model.matrixWorld)
             if(-p.y>floor){floor=-p.y;floorAt=[name,skel.bones[b.model.geometry.attributes.skinIndex.getX(v)].name]}
           }
         }
         samples++
       }
       // A downed actor is slumped, not aiming a two-handed weapon.
       b.pose(0,0,false,1,0,null,1,true,null,false,false,2)
       assert.ok(b.weapon.quaternion.angleTo(rot.identity())<1e-6)
     }
   }
 }finally{
   for(const b of bodies)b.model.skeleton.dispose()
   bodies[cast.count].model.geometry.dispose();bodies[cast.count].model.material.dispose()
   cast.dispose();pool.dispose()
 }
 console.log('Prone transition samples',{samples,right,left,transition,angular,floor,transitionAt,floorAt})
 assert.ok(transition<.25,'weapon jumped '+transition)
 assert.ok(angular<.4,'weapon snapped '+angular)
 // Track transition only; steady prone body clearance is checked separately.
 assert.ok(floor<.075,'ground penetration '+floor)
})
