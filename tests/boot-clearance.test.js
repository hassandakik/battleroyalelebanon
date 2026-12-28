import test from 'node:test'
import assert from 'node:assert/strict'
import {bootClearance} from '../src/gait.js'
import {terrain} from '../server/district-game.js'

// Reference scans every descriptor and evaluates the original vertical
// and horizontal tests in source order. The result is order dependent.
function reference(solids,rig,x,z){
 const c=Math.cos(rig.rotation.y),s=Math.sin(rig.rotation.y)
 const cx=rig.position.x+c*x+s*(z-.054),cz=rig.position.z-s*x+c*(z-.054)
 const rx=Math.abs(c)*.085+Math.abs(s)*.154,rz=Math.abs(s)*.085+Math.abs(c)*.154
 let rise=0,xShift=0,zShift=0
 for(const [bx,by,bz,w,h,d,pitch,roof] of solids){
   const top=by+h/2-rig.position.y
   if(pitch||roof||top<=0||by-h/2>rig.position.y+.35)continue
   const vx=cx+xShift-bx,vz=cz+zShift-bz
   const ox=w/2+rx-Math.abs(vx),oz=d/2+rz-Math.abs(vz)
   if(ox<=0||oz<=0)continue
   if(top<=.26)rise=Math.max(rise,top)
   else if(ox<oz)xShift+=Math.sign(vx)*ox
   else zShift+=Math.sign(vz)*oz
 }
 return {rise,dx:c*xShift-s*zShift,dz:s*xShift+c*zShift}
}
test('foot contact retains ordered shifts, low step rise, exclusions and origin changes',()=>{
 const solids=[[0,.1,-.3,1,.2,.7],[-.2,1,0,.25,2,.8],[.3,1,0,.25,2,.8],
   [0,3,0,2,1,2],[0,.15,0,2,.3,2,1],[0,.15,0,2,.3,2,0,[[0,0,0,1,1,1]]]]
 const rig={position:{x:0,y:0,z:0},rotation:{y:0}}
 for(let n=0;n<1000;n++){
   rig.rotation.y=n*.031
   rig.position.x=Math.sin(n*.11)*.5+(n>500?256:0);rig.position.z=Math.cos(n*.13)*.5-(n>500?256:0)
   const x=.18*Math.sin(n*.2),z=.22*Math.cos(n*.17)
   assert.deepEqual(bootClearance(solids,rig,x,z),reference(solids,rig,x,z))
   if(n===500){for(const b of solids){b[0]+=256;b[2]-=256}rig.position.x+=256;rig.position.z-=256}
 }
 // Replace list entries after a stream update; no stale index is allowed.
 solids.splice(0,solids.length,[0,.1,0,1,.2,1])
 rig.position={x:0,y:0,z:0};rig.rotation.y=0
 assert.deepEqual(bootClearance(solids,rig,0,0),{rise:.2,dx:0,dz:0})
})
test('exact foot clearance on real district, corridor and national collision geometry',()=>{
 for(const area of [0,1,100,208,212]){
   const {level}=terrain(area),rig={position:{x:0,y:0,z:0},rotation:{y:0}}
   for(let n=0;n<600;n++){
     const scale=n%3===0?4:n%3===1?18:180
     const x=Math.sin(n*.11)*scale,z=Math.cos(n*.13)*scale
     rig.position={x,y:level.site.ground(x,z)+(n%5===0?3.25:0),z}
     rig.rotation.y=n*.037
     for(const s of [-1,1]){
       const u=s*.18+Math.sin(n*.2)*.13,v=Math.cos(n*.17)*.22
       assert.deepEqual(bootClearance(level.solids,rig,u,v),reference(level.solids,rig,u,v),JSON.stringify({area,n,s}))
     }
   }
 }
})
