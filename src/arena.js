import {quay} from './quay.js'
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {operatorSkins} from './actor.js'
import {drawTrails,rifleBatch} from './models.js'
import {sight,coverDistance,sites} from './round.js'
const teal=0x41ffe2,amber=0xff653d
const line=(geometry,color)=>new T.LineSegments(geometry,new T.LineBasicMaterial({color}))
export function canopy(){
 const group=new T.Group()
 const cords=[],patches=[]
 for(let i=0;i<12;i++){
   const patch=new T.SphereGeometry(1.85,4,6,i*Math.PI/6,Math.PI/6,0,Math.PI*.42)
   const tint=new T.Color(i%2?0xff6b32:0xf6e3bf)
   const colors=new T.BufferAttribute(new Float32Array(patch.attributes.position.count*3),3)
   for(let k=0;k<colors.count;k++)colors.setXYZ(k,tint.r,tint.g,tint.b)
   patch.setAttribute('color',colors)
   patches.push(patch.scale(1,.52,1).translate(0,3.5,0))
   const a=i*Math.PI/6
   cords.push(0,1.4,0,1.79*Math.cos(a),3.73,1.79*Math.sin(a))
 }
 const cloth=new T.Mesh(mergeGeometries(patches),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide}))
 group.add(cloth)
 patches.forEach(g=>g.dispose())
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(cords,3))
 group.add(line(geo,0x232931))
 return group
}
// One draw for team rings, one for grounded contact shadows. The rings
// stay on the roof while chutes descend so players can judge landing sites.
export function indicators(){
 const rings=new T.InstancedMesh(new T.RingGeometry(.71,.78,32),new T.MeshBasicMaterial({side:T.DoubleSide}),100)
 const disk=new T.CircleGeometry(.66,24)
 const rgba=new T.BufferAttribute(new Float32Array(disk.attributes.position.count*4),4)
 rgba.setXYZW(0,.012,.018,.025,.62)
 disk.setAttribute('color',rgba)
 const shadows=new T.InstancedMesh(disk,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}),100)
 for(const group of [rings,shadows]){
   group.geometry.rotateX(-Math.PI/2)
   group.frustumCulled=false
   group.instanceMatrix.setUsage(T.DynamicDrawUsage)
   group.count=0
 }
 const transform=new T.Matrix4(),tint=new T.Color()
 const ground=new T.Sphere(new T.Vector3(),.8)
 function update(players,me,frustum){
   rings.count=shadows.count=0
   for(const p of players){
     if(!p.hp)continue
     // A parachute and its ground marker can occupy different screen areas.
     ground.center.set(p.x,.08,p.z)
     if(frustum&&!frustum.intersectsSphere(ground))continue
     rings.setColorAt(rings.count,tint.set(p===me?0xffffff:p.team===me.team?teal:amber))
     rings.setMatrixAt(rings.count++,transform.makeTranslation(p.x,.08,p.z))
     if(!p.y)shadows.setMatrixAt(shadows.count++,transform.makeScale(1,.98,.78).setPosition(p.x,.048,p.z+.07))
   }
   if(rings.instanceColor)rings.instanceColor.needsUpdate=true
   rings.instanceMatrix.needsUpdate=shadows.instanceMatrix.needsUpdate=true
 }
 return {rings,shadows,update}
}
export function arena(scene,camera){
 const root=new T.Group(),pool=[]
 root.visible=false;scene.add(root);root.add(quay())
 const zone=new T.Mesh(new T.CylinderGeometry(1,1,5,128,1,true),new T.MeshBasicMaterial({color:0x25bfee,transparent:true,opacity:.19,side:T.DoubleSide,depthWrite:false}))
 zone.position.y=2.5;root.add(zone)
 function ring(radius,color){
   const mesh=new T.Mesh(new T.RingGeometry(radius*.91,radius,96),new T.MeshBasicMaterial({color,side:T.DoubleSide}))
   mesh.rotation.x=-Math.PI/2;mesh.position.y=.05;root.add(mesh);return mesh
 }
 const edge=ring(1,0x4eeaff),ping=ring(1,0xffff61),objective=ring(1,0xf2bf65)
 edge.geometry.dispose();edge.geometry=new T.RingGeometry(.986,1,128)
 const guide=line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),0xffea9b)
 guide.frustumCulled=false;root.add(guide)
 const sail=canopy(),weapons=rifleBatch(100),marks=indicators()
 root.add(marks.rings,marks.shadows,weapons.mesh)
 const frustum=new T.Frustum(),clip=new T.Matrix4()
 const sphere=new T.Sphere(new T.Vector3(),1.7)
 const visible=new Map(),spare=[]
 const paths=new T.BufferGeometry(),tint=new T.Color()
 const points=new T.BufferAttribute(new Float32Array(100*6),3).setUsage(T.StreamDrawUsage)
 const colors=new T.BufferAttribute(new Float32Array(100*6),3).setUsage(T.StreamDrawUsage)
 paths.setAttribute('position',points);paths.setAttribute('color',colors)
 const trails=new T.LineSegments(paths,new T.LineBasicMaterial({vertexColors:true}))
 trails.frustumCulled=false;root.add(trails)
 const skins=operatorSkins()
 function make(){
   const body=skins.make(),chute=sail.clone()
   root.add(body.rig,chute)
   const slot={body,chute,hand:body.model.skeleton.getBoneByName('glove1')}
   pool.push(slot);return slot
 }
 function segment(mesh,p,x,z){
   const a=mesh.geometry.attributes.position
   a.setXYZ(0,p.x,1.26,p.z);a.setXYZ(1,x,1.26,z);a.needsUpdate=true
 }
 // Sabotage props are built on first use: the second site ring, painted
 // site letters, the charge case and the ring that marks where it is.
 let kit
 function sabotageKit(){
   const letter=(text,q)=>{
     const cv=document.createElement('canvas');cv.width=cv.height=64
     const g=cv.getContext('2d')
     g.font='700 54px Arial';g.textAlign='center';g.textBaseline='middle';g.fillStyle='#ffe2a8';g.fillText(text,32,36)
     const mesh=new T.Mesh(new T.PlaneGeometry(2.4,2.4),new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false}))
     mesh.rotation.x=-Math.PI/2;mesh.position.set(q.x,.06,q.z);root.add(mesh);return mesh
   }
   const crate=new T.Mesh(new T.BoxGeometry(.62,.3,.42),new T.MeshBasicMaterial({color:0x2a3138}))
   crate.position.y=.15;root.add(crate)
   return {second:ring(1,0xf2bf65),mark:ring(1,0xffd34d),crate,letters:sites.map((q,i)=>letter('AB'[i],q))}
 }
 function drawSabotage(state,s){
   kit??=sabotageKit()
   const c=s.charge,blink=state.t%(s.clock<200?4:10)<2,holder=c.carrier&&state.players.find(p=>p.id===c.carrier)
   for(const [i,mesh] of [objective,kit.second].entries()){
     mesh.visible=true
     mesh.position.set(sites[i].x,.07,sites[i].z);mesh.scale.setScalar(sites[i].radius)
     mesh.material.color.setHex(c.site===i&&blink?0xff5a3c:0xf2bf65)
   }
   // The mark follows the carrier, widens with progress and bursts on detonation.
   const burst=s.pause&&s.last.how==='detonated'?1+(60-s.pause)*.3:1
   kit.mark.position.set(holder?holder.x:c.x,.1,holder?holder.z:c.z)
   kit.mark.scale.setScalar((c.planted||!holder?.7:1.05)*burst+s.progress*.012)
   kit.mark.material.color.setHex(c.planted?blink?0xff5a3c:0xffe08a:0xffd34d)
   kit.crate.visible=!holder
   kit.crate.position.set(c.x,.15,c.z)
   kit.crate.material.color.setHex(c.planted&&blink?0xff5a3c:0x2a3138)
 }
 function draw(state,me,dt,signal){
   root.visible=true
   const focus=me.hp?me:state.players.find(q=>q.hp&&q.team===me.team)||state.players.find(q=>q.hp)||me
   const high=focus.y
   camera.position.set(focus.x,16+high,focus.z+4.5)
   camera.lookAt(focus.x,high+1,focus.z)
   camera.updateMatrixWorld()
   zone.visible=edge.visible=state.mode==='Royale'
   zone.scale.set(state.radius,1,state.radius)
   edge.scale.setScalar(state.radius)
   const point=state.objective,plot=state.sabotage
   objective.visible=!!point
   if(kit)kit.second.visible=kit.mark.visible=kit.crate.visible=kit.letters[0].visible=kit.letters[1].visible=!!plot
   if(plot)drawSabotage(state,plot)
   if(point){
     objective.position.set(point.x,.07,point.z)
     objective.scale.setScalar(point.radius)
     objective.material.color.setHex(point.contested?0xf09a72:point.team===null?0xf2bf65:point.team===me.team?0x81edd5:0xfc906a)
   }
   ping.visible=!!signal
   if(signal){ping.position.set(signal.x,.09,signal.z);ping.scale.setScalar(1+.3*Math.sin(state.t/3))}
   guide.visible=me.hp>0&&!high
   if(guide.visible){
     const dx=Math.sin(me.yaw),dz=Math.cos(me.yaw)
     const lo=Math.min(5,coverDistance(me,dx,dz,5))
     segment(guide,me,me.x+dx*lo,me.z+dz*lo)
   }
   frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
   const list=state.players
   marks.update(list,me,frustum)
   // Trace shots independently so a shooter beyond the screen can still
   // leave a visible streak. Allocate rigs only for the current camera.
   visible.clear();spare.length=0
   let n=0
   for(const p of list){
     if(!p.hp)continue
     if(p.shot&&state.t-p.shot.t<=3){
       points.setXYZ(n,p.x,1.26,p.z);points.setXYZ(n+1,p.shot.x,1.26,p.shot.z)
       tint.set(p.shot.hit?0xff6436:0xffe691)
       for(let k=0;k<2;k++)colors.setXYZ(n++,tint.r,tint.g,tint.b)
     }
     sphere.radius=p.chute?3.5:1.7
     sphere.center.set(p.x,p.y+(p.chute?2.2:1),p.z)
     if(frustum.intersectsSphere(sphere))visible.set(p.id,null)
   }
 drawTrails(trails,n)
   for(const slot of pool){
     if(visible.has(slot.id))visible.set(slot.id,slot)
     else{
       slot.body.rig.visible=slot.chute.visible=false
       spare.push(slot)
     }
   }
   weapons.begin()
   for(const p of list){
     if(!visible.has(p.id))continue
     const slot=visible.get(p.id)||spare.pop()||make()
     const {body,chute}=slot
     if(slot.id!==p.id){slot.id=p.id;body.reset()}
     body.rig.visible=true
     const friend=p.team===me.team
     body.outfit(p.outfit||(p===me?'Cedar':friend?'Coast':'Dune'))
     body.rig.position.set(p.x,p.y,p.z)
     body.rig.rotation.y=p.yaw+Math.PI
     body.pose(dt,p.speed,!!p.y,1,0,null,1,false,p.y?null:0,false,p.chute)

     chute.visible=!!p.chute
     chute.position.copy(body.rig.position)
     if(!p.y)weapons.add(slot.hand,p.yaw+Math.PI)
   }
   weapons.end()
 }
 const target=new T.Vector3(),ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),-1.26)
 function aim(p,mouse,state){
   if(mouse){
     ray.setFromCamera(mouse,camera)
     const q=ray.ray.intersectPlane(plane,target)
     if(q)return Math.atan2(q.x-p.x,q.z-p.z)
   }
   let nearest=null,best=Infinity
   for(const q of state.players){
     if(!q.hp||q.team===p.team||q.y)continue
     const dx=q.x-p.x,dz=q.z-p.z
     const distance=dx*dx+dz*dz
     if(distance<best&&sight(p,q)){nearest=q;best=distance}
   }
   return nearest?Math.atan2(nearest.x-p.x,nearest.z-p.z):p.yaw
 }
 return {draw,aim,visible:()=>root.visible,hide(){root.visible=false}}
}
