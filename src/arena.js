import {quay} from './quay.js'
import * as T from 'three/webgpu'
import {actor} from './actor.js'
import {rifle} from './models.js'
import {sight} from './round.js'
const teal=0x41ffe2,amber=0xff653d
const line=(geometry,color)=>new T.LineSegments(geometry,new T.LineBasicMaterial({color}))
function canopy(){
 const group=new T.Group()
 const cords=[]
 for(let i=0;i<12;i++){
   const patch=new T.SphereGeometry(1.85,4,6,i*Math.PI/6,Math.PI/6,0,Math.PI*.42)
   const panel=new T.Mesh(patch,new T.MeshStandardMaterial({color:i%2?0xff6b32:0xf6e3bf,side:T.DoubleSide}))
   panel.scale.y=.52;panel.position.y=3.5;group.add(panel)
   const a=i*Math.PI/6
   cords.push(0,1.4,0,1.79*Math.cos(a),3.73,1.79*Math.sin(a))
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(cords,3))
 group.add(line(geo,0x232931))
 return group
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
 const edge=ring(1,0x4eeaff),ping=ring(1,0xffff61)
 edge.geometry.dispose();edge.geometry=new T.RingGeometry(.986,1,128)
 const guide=line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),0xffea9b)
 guide.frustumCulled=false;root.add(guide)
 const sail=canopy()
 function make(){
   const body=actor(),gun=rifle().root,chute=sail.clone(),marker=ring(.78,teal)
   const beam=line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),0xffc648)
   beam.frustumCulled=false
   root.add(body.rig,gun,chute,beam)
   const slot={body,gun,chute,marker,beam}
   pool.push(slot);return slot
 }
 function segment(mesh,p,x,z){
   const a=mesh.geometry.attributes.position
   a.setXYZ(0,p.x,1.26,p.z);a.setXYZ(1,x,1.26,z);a.needsUpdate=true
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
   ping.visible=!!signal
   if(signal){ping.position.set(signal.x,.09,signal.z);ping.scale.setScalar(1+.3*Math.sin(state.t/3))}
   guide.visible=me.hp>0&&!high
   segment(guide,me,me.x+Math.sin(me.yaw)*5,me.z+Math.cos(me.yaw)*5)
   const list=state.players.filter(q=>q.hp)
   for(let i=0;i<Math.max(list.length,pool.length);i++){
     const p=list[i],slot=pool[i]||make()
     const {body,gun,marker,chute,beam}=slot
     body.rig.visible=marker.visible=!!p
     chute.visible=gun.visible=beam.visible=false
     if(!p)continue
     const friend=p.team===me.team
     body.outfit(p===me?'Cedar':friend?'Coast':'Dune')
     body.rig.position.set(p.x,p.y,p.z)
     body.rig.rotation.y=p.yaw+Math.PI
     body.pose(dt,p.speed,!!p.y,1,0,null,1,false,p.y?null:0)
     marker.position.set(p.x,.08,p.z)
     marker.material.color.set(p===me?0xffffff:friend?teal:amber)
     chute.visible=!!p.chute
     chute.position.copy(body.rig.position)
     gun.visible=!p.y
     body.model.skeleton.getBoneByName('glove1').getWorldPosition(gun.position)
     gun.rotation.y=p.yaw+Math.PI;gun.position.y+=.05
     if(p.shot&&state.t-p.shot.t<=3){
       beam.visible=true;segment(beam,p,p.shot.x,p.shot.z)
       beam.material.color.set(p.shot.hit?0xff6436:0xffe691)
     }
   }
 }
 const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),-1.26)
 function aim(p,mouse,state){
   if(mouse){
     ray.setFromCamera(mouse,camera)
     const q=ray.ray.intersectPlane(plane,new T.Vector3())
     if(q)return Math.atan2(q.x-p.x,q.z-p.z)
   }
   const d=q=>Math.hypot(q.x-p.x,q.z-p.z)
   const q=state.players.filter(q=>q.hp&&q.team!==p.team&&!q.y&&sight(p,q)).sort((a,b)=>d(a)-d(b))[0]
   return q?Math.atan2(q.x-p.x,q.z-p.z):p.yaw
 }
 return {draw,aim,hide(){root.visible=false}}
}
