import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3,Matrix4,Triangle,Quaternion,Euler,Scene,PerspectiveCamera} from 'three/webgpu'
import {decodeCast} from '../src/cast.js'
import {troupe} from '../src/figure.js'
import {actor,operatorSkins} from '../src/actor.js'
import {guns} from '../src/arsenal.js'
import {range} from '../src/range.js'
import {rifle,rifleBatch} from '../src/models.js'
import {weaponHands,placeWeapon} from '../src/weapon-pose.js'

const cast=troupe(await decodeCast(readFileSync('public/cast.bin')))
const rigs=()=>[...Array.from({length:cast.count},(_,n)=>cast.make(n)),actor(),operatorSkins().make()]
const palm=(body,s)=>body.model.skeleton.getBoneByName(body.figure?(s>0?'handR':'handL'):'glove'+s)
  .localToWorld(body.figure?new Vector3(-s*.028,-.08,0):new Vector3(0,-.045,0))
const gap=(body,id,s,grip=false)=>palm(body,s).distanceTo(body.weapon.localToWorld(new Vector3(...weaponHands(id,grip)[s>0?0:1])))

test('all weapon variants have actual mesh surfaces at the hand contact points on both mesh paths',()=>{
 const tri=new Triangle(),closest=new Vector3()
 for(const id of Object.keys(guns))for(const overhead of [false,true]){
   const {root}=rifle(overhead,id),g=root.geometry
   assert.ok(g.index.count/3<=(overhead?350:650),id+' prop triangle ceiling')
   for(const pt of weaponHands(id)){
     const at=new Vector3(...pt),p=g.attributes.position
     let min=Infinity
     for(let i=0;i<g.index.count;i+=3){
       tri.a.fromBufferAttribute(p,g.index.getX(i));tri.b.fromBufferAttribute(p,g.index.getX(i+1));tri.c.fromBufferAttribute(p,g.index.getX(i+2))
       tri.closestPointToPoint(at,closest)
       min=Math.min(min,closest.distanceTo(at))
     }
     assert.ok(min<.045,id+' '+overhead+' '+pt+' nearest mesh '+min)
   }
   root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
 }
})

test('every arsenal variant stays with the palms in standing, moving, crouching and extreme aim poses',()=>{
 const bodies=rigs()
 let right=0,left=0,count=0
 for(const [i,b] of bodies.entries()){
   b.rig.position.set(7,1,-3);b.rig.rotation.y=.71+i*.42
   for(const id of Object.keys(guns))for(const pitch of [-1.45,-.8,0,.8,1.45])for(const [speed,crouch,forward,side] of [[0,false,1,0],[6,false,1,0],[2,true,1,0],[3,false,0,1]]){
     b.hold(id);b.reset()
     for(let n=0;n<36;n++){
       b.pose(1/60,speed,false,forward,side,null,1,crouch,pitch)
       if(n<20||n%5)continue
       const r=gap(b,id,1),l=gap(b,id,-1),name=i+' '+id+' '+pitch+' '+speed+' '+n
       right=Math.max(right,r);left=Math.max(left,l);count++
       assert.ok(r<1e-6,name+' right palm '+r)
       assert.ok(l<.045,name+' left palm '+l)
       const expected=new Quaternion().setFromEuler(new Euler(pitch,b.rig.rotation.y,0,'YXZ'))
       assert.ok(b.weapon.getWorldQuaternion(new Quaternion()).angleTo(expected)<1e-6,name+' pitch/yaw')
     }
   }
   b.model.skeleton.dispose()
 }
 console.log('Ready weapon contacts',{count,rightMetres:right,leftMetres:left})
})

test('equipped foregrip has its own support-palm contact on the local rig and never changes the trigger palm',()=>{
 const bodies=rigs()
 let count=0,worst=0
 for(const id of Object.keys(guns).filter(id=>!guns[id].side)){
   const {root,grip}=rifle(false,id)
   root.updateMatrixWorld(true)
   const contact=new Vector3(...weaponHands(id,true)[1])
   grip.geometry.computeBoundingBox()
   assert.ok(Math.abs(grip.geometry.boundingBox.distanceToPoint(grip.worldToLocal(contact))-.015)<1e-6,id+' palm offset outside grip surface')
   assert.deepEqual(weaponHands(id,true)[0],weaponHands(id)[0])
   assert.notDeepEqual(weaponHands(id,true)[1],weaponHands(id)[1])
   root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   for(const b of bodies)for(const pitch of [-1.59,-.8,0,.8,1.59]){
     b.hold(id,true);b.reset()
     for(let t=0;t<60;t++){
       b.pose(1/60,t<20?0:t<40?6:2,false,1,t<40?0:1,null,1,t>=40,pitch)
       if(t%5!==4)continue
       const r=gap(b,id,1,true),l=gap(b,id,-1,true)
       count++;worst=Math.max(worst,l)
       assert.ok(r<1e-6,id+' right '+r)
       assert.ok(l<.045,id+' equipped left '+l)
     }
   }
 }
 for(const b of bodies){
   // Removing a grip restores the normal support point; sidearms ignore it.
   b.hold('carbine');b.pose(0,0,false,1,0,null,1,false,0)
   assert.ok(gap(b,'carbine',-1)<.045)
   for(const id of Object.keys(guns).filter(id=>guns[id].side)){
     assert.equal(weaponHands(id,true),weaponHands(id))
     b.hold(id,true);b.pose(0,0,false,1,0,null,1,false,0)
     assert.ok(gap(b,id,1,true)<1e-6)
     assert.ok(gap(b,id,-1,true)<.045)
   }
   b.model.skeleton.dispose()
 }
 console.log('Equipped support-palm contacts',{count,worstMetres:worst})
})

test('the rendered support glove touches the installed grip rather than floating beside it',()=>{
 const {root,grip}=rifle(false,'carbine'),v=new Vector3()
 grip.geometry.computeBoundingBox()
 for(const b of rigs()){
   b.hold('carbine',true);b.reset()
   const geometry=b.model.geometry,{position,skinIndex,skinWeight}=geometry.attributes
   const skel=b.model.skeleton,hand=skel.bones.indexOf(skel.getBoneByName(b.figure?'handL':'glove-1'))
   assert.ok(hand>=0)
   for(const pitch of [-1.45,-.8,0,.8,1.45]){
     b.pose(0,2,false,1,0,null,1,true,pitch)
     b.rig.updateMatrixWorld(true);skel.update()
     placeWeapon(root,b.weapon);root.updateMatrixWorld(true)
     let d=Infinity
     for(let i=0;i<position.count;i++){
       let weight=0
       for(let j=0;j<4;j++)if(skinIndex.getComponent(i,j)===hand)weight+=skinWeight.getComponent(i,j)
       if(weight<.5)continue
       b.model.applyBoneTransform(i,v.fromBufferAttribute(position,i)).applyMatrix4(b.model.matrixWorld)
       d=Math.min(d,grip.geometry.boundingBox.distanceToPoint(grip.worldToLocal(v)))
     }
     assert.ok(d<.004,'support glove gap '+d)
   }
   b.model.skeleton.dispose()
 }
 root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
})

test('right palm keeps contact across walking, crouch, prone and weapon switches',()=>{
 for(const b of rigs()){
   for(let n=0;n<120;n++){
     const id=n<40?'carbine':n<80?'revolver':'sniper'
     b.hold(id)
     b.pose(1/60,n<30?5:1,false,1,0,null,1,n>=30,n<25?null:n<75?.65:null,false,false,n>=90?1:0)
     assert.ok(gap(b,id,1)<1e-6)
   }
   b.model.skeleton.dispose()
 }
})

test('own detailed and remote instanced weapons have the same exact pose and orientation',()=>{
 for(const b of rigs()){
   b.rig.position.set(5,2,-7);b.rig.rotation.y=2.21
   for(const id of ['carbine','hush','bolt']){
     b.hold(id);b.pose(0,0,false,1,0,null,1,true,-.7)
     const {root}=rifle(false,id),batch=rifleBatch(1,id)
     placeWeapon(root,b.weapon);root.updateMatrixWorld(true)
     batch.add(b.weapon);batch.end()
     const remote=new Matrix4();batch.mesh.getMatrixAt(0,remote)
     assert.equal(batch.mesh.count,1)
     assert.ok(remote.elements.every((v,i)=>Math.abs(v-root.matrixWorld.elements[i])<1e-6),id+' transform')
     assert.ok(root.position.distanceTo(b.weapon.getWorldPosition(new Vector3()))<1e-6)
     assert.ok(root.quaternion.angleTo(b.weapon.getWorldQuaternion(new Quaternion()))<1e-6)
     batch.dispose();root.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})
   }
   b.model.skeleton.dispose()
 }
})

test('actual Training draw uses the body pose in third person and preserves the camera-ray sight in first person',()=>{
 const scene=new Scene(),camera=new PerspectiveCamera(),position=new Vector3(0,2,0)
 const sim={position:()=>position,ray:()=>Infinity,vaulting:()=>false,crouched:()=>false}
 const combat=range(scene,sim,false,()=>{}),body=actor()
 const id=combat.state.held()
 body.hold(id);body.rig.position.set(4,0,-5);body.rig.rotation.y=.9
 body.pose(0,0,false,1,0,null,1,false,.6)
 camera.position.set(0,2,4);camera.rotation.set(-.32,.15,0,'YXZ')
 combat.state.kick=.12
 combat.render(camera,body.weapon,true)
 const weapon=scene.getObjectByName('Held weapon '+id)
 assert.ok(weapon.visible)
 assert.ok(weapon.position.distanceTo(body.weapon.getWorldPosition(new Vector3()))<1e-6)
 assert.ok(weapon.quaternion.angleTo(body.weapon.getWorldQuaternion(new Quaternion()))<1e-6)
 combat.render(camera,null,true)
 const expected=new Vector3(.2,-.205,-.47+.12*.32).applyQuaternion(camera.quaternion).add(camera.position)
 assert.ok(weapon.position.distanceTo(expected)<1e-6)
 const angle=new Quaternion().setFromEuler(new Euler(0,.1,0))
 assert.ok(weapon.quaternion.angleTo(camera.quaternion.clone().multiply(angle))<1e-6)
 combat.render(camera,body.weapon,true,true)
 assert.equal(weapon.visible,false)
 body.model.skeleton.dispose()
})
