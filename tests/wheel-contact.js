// Compare parked poses on district roads with the former yaw-only pose.
// Measure the lowest tire vertex relative to the actual four-metre triangles.
import {Vector3} from 'three/webgpu'
import {places,plan} from '../src/geo.js'
import {tiles} from '../src/land.js'
import {vehicle} from '../src/motor.js'
import {motorModel} from '../src/models.js'
import assert from 'node:assert/strict'
const p=new Vector3()
function surface(ground){
 const grid=new Float32Array(129*129)
 for(const {vertices:v} of tiles(ground))for(let i=0;i<v.length;i+=3){
   grid[(v[i]+256)/4+129*(v[i+2]+256)/4]=v[i+1]
 }
 return (x,z)=>{
   const u=64+x/4,w=64+z/4,i=Math.floor(u),j=Math.floor(w),a=u-i,b=w-j,k=i+129*j
   return a+b<=1?grid[k]*(1-a-b)+grid[k+1]*a+grid[k+129]*b:
     grid[k+130]*(a+b-1)+grid[k+129]*(1-a)+grid[k+1]*(1-b)
 }
}
function contacts(model,floor,errors){
 model.draw();model.root.updateMatrixWorld(true)
 for(const wheel of model.root.children.slice(1)){
   // The tire is the first cylinder in the merged wheel.
   const vertex=wheel.geometry.attributes.position
   let bottom=Infinity
   for(let i=0;i<34;i++){
     p.fromBufferAttribute(vertex,i).applyMatrix4(wheel.matrixWorld)
     bottom=Math.min(bottom,p.y-floor(p.x,p.z))
   }
   assert.ok(Number.isFinite(bottom))
   errors.push(Math.abs(bottom))
 }
}
for(const kind of ['Car','Truck','Bike']){
 const before=[],after=[]
 for(const place of places){
   const {ground,origin,segments}=plan(place),floor=surface(ground)
   const v=vehicle(kind,0,0,0),flat=motorModel(v),fitted=motorModel(v,ground)
   const start=after.length
   for(const {a,b,width,grade} of segments){
     if(grade||width<5||Math.hypot(a.x-b.x,a.z-b.z)<=7)continue
     const x=(a.x+b.x)/2-origin.x,z=(a.z+b.z)/2-origin.z,yaw=Math.atan2(a.x-b.x,a.z-b.z)
     if(Math.max(Math.abs(x),Math.abs(z))>196)continue
     const h=d=>ground(x+Math.sin(yaw)*d,z+Math.cos(yaw)*d)
     if(Math.abs(h(-4.5)-h(4.5))>2)continue
     Object.assign(v,{x,z,y:ground(x,z),yaw})
     contacts(flat,floor,before);contacts(fitted,floor,after)
   }
   assert.ok(after.length>start,place.name)
 }
 function stats(a){
   a.sort((a,b)=>a-b)
   return {mean:a.reduce((s,e)=>s+e,0)/a.length,p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)}
 }
 const old=stats(before),current=stats(after)
 console.log(kind,after.length,{old,current})
 assert.ok(current.mean<old.mean&&current.p95<old.p95)
}
