import test from 'node:test'
import assert from 'node:assert/strict'
import {building} from '../src/building.js'
import {simulation,ready} from '../src/physics.js'
await ready
export function layout(){
 const solids=[],doors=[]
 building({doors,sign(){},box(x,y,z,w,h,d,c,solid){if(solid)solids.push([x,y,z,w,h,d])}},[1,2])
 return {solids,doors}
}
test('enter, climb to apartment, step out on balcony, reach roof and descend',t=>{
 const {solids,doors}=layout()
 const s=simulation([[0,-.5,0,40,1,40],...solids],null,{doors})
 t.after(()=>s.dispose())
 const go=(x,z,y)=>{
   for(let i=0;i<260;i++){
     const p=s.position(),dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz)
     if(d<.045)break
     s.tick(3*dx/d,3*dz/d,false)
   }
   const p=s.position()
   assert.ok(Math.hypot(x-p.x,z-p.z)<.07&&Math.abs(p.y-y-.885)<.09,JSON.stringify({x,z,y,p}))
 }
 assert.equal(s.interact(),false)
 for(let i=0;i<130;i++)s.tick(0,-3,false)
 assert.ok(s.position().z>3.25)
 assert.ok(s.interact())
 go(0,2.9,0);assert.equal(s.interact(),false)
 go(0,1.8,0);go(3.8,1.8,0);go(3.8,-7,3.2)
 go(1.4,-7,3.2);assert.ok(s.interact())
 go(-1.7,-7,3.2);go(-1.7,1.8,3.2);go(-3,1.8,3.2);go(-3,4,3.2)
 go(-3,1.8,3.2);go(-1.7,1.8,3.2);go(-1.7,-7,3.2);go(1.4,-7,3.2)
 go(1.4,1.8,6.4);go(-2,1.8,6.4);go(1.4,1.8,6.4)
 go(1.4,-7,3.2);go(3.8,-7,3.2);go(3.8,1.8,0);go(0,1.8,0);go(0,5,0)
 s.reset();assert.ok(doors.every(d=>!d.open))
})

test('reset closes an open physical door even when the shared flag was already cleared',t=>{
 const door={shape:[0,1,0,2,2,.2],open:true,mesh:{visible:false}}
 const s=simulation([[0,-.5,0,20,1,20]],null,{doors:[door],resetDoors(){door.open=false}})
 t.after(()=>s.dispose())
 const from={x:0,y:1,z:2},direction={x:0,y:0,z:-1}
 assert.equal(s.ray(from,direction,4),Infinity)
 s.reset()
 assert.equal(door.open,false)
 assert.equal(door.mesh.visible,true,'closed door is drawn immediately after reset')
 assert.ok(s.ray(from,direction,4)<2,'closed door blocks the same frame without waiting for a later doors() poll')
})
