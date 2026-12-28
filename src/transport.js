// Lightweight, original twin-prop transport silhouette. No external assets.
import * as T from 'three/webgpu'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {flightAt} from './insertion.js'
export function transport(route){
 const rig=new T.Group(),metal=new T.MeshStandardMaterial({color:0x80958d,roughness:.7}),dark=new T.MeshStandardMaterial({color:0x243744}),cream=new T.MeshStandardMaterial({color:0xe8d6a6})
 function part(g,m,x,y,z){
   const p=new T.Mesh(g,m);p.position.set(x,y,z);rig.add(p);return p
 }
 part(new T.CapsuleGeometry(1.25,8,4,10).rotateX(Math.PI/2),metal,0,0,0)
 part(new T.SphereGeometry(1.1,10,6).scale(1,.6,1.2),dark,0,.65,3.8)
 part(new T.BoxGeometry(20,.25,2.9),metal,0,.3,.3)
 part(new T.BoxGeometry(7,.18,1.4),metal,0,.5,-4.6)
 part(new T.BoxGeometry(.25,2.9,1.8),metal,0,1.4,-4.3)
 part(new T.BoxGeometry(2.1,.12,.5),cream,0,1.24,.9)
 // Recessed-looking windows and original bright livery, batched by material.
 const windows=[],stripe=[]
 for(const side of [-1,1]){
   for(let z=-2.7;z<=2.7;z+=.9)windows.push(new T.BoxGeometry(.055,.29,.42).translate(side*1.22,.12,z))
   stripe.push(new T.BoxGeometry(.06,.1,5.8).translate(side*1.18,-.3,0))
   windows.push(new T.BoxGeometry(.07,.95,.72).translate(side*1.18,-.11,-3.65))
 }
 for(const [pieces,m] of [[windows,dark],[stripe,cream]]){
   part(mergeGeometries(pieces),m,0,0,0)
   pieces.forEach(g=>g.dispose())
 }
 const rotors=[]
 for(const x of [-4.3,4.3]){
   part(new T.CapsuleGeometry(.67,2,3,8).rotateX(Math.PI/2),metal,x,.15,1.15)
   const rotor=part(new T.BoxGeometry(3.5,.13,.14),dark,x,.15,2.9)
   rotors.push(rotor)
 }
 rig.rotation.y=Math.atan2(route.end.x-route.start.x,route.end.z-route.start.z)
 return {rig,draw(t,dt){
   const p=flightAt(route,t);rig.position.set(p.x,p.y,p.z)
   for(const r of rotors)r.rotation.z+=dt*42
   rig.visible=t<route.until
 },camera(camera,orbit=0){
   const a=rig.rotation.y+orbit
   camera.position.set(rig.position.x+18*Math.cos(a)-22*Math.sin(a),rig.position.y+10,rig.position.z-18*Math.sin(a)-22*Math.cos(a))
   camera.lookAt(rig.position)
 },dispose(){rig.traverse(o=>o.geometry?.dispose());for(const m of [metal,dark,cream])m.dispose()}}
}
