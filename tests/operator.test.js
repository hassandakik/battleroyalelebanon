import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3} from 'three/webgpu'
import {actor,chase} from '../src/actor.js'
import {ready,simulation} from '../src/physics.js'
await ready
const floor=[0,-.5,0,48,1,60]
const feet=a=>[-1,1].map(s=>a.model.skeleton.getBoneByName('boot'+s))
const sole=(foot,x=0,z=0)=>foot.localToWorld(new Vector3(x,-.093,z))

test('the obstructed side steps up independently and either foot clears a tread',()=>{
 for(const side of [-1,1])for(const h of [.08,.15,.24]){
   const a=actor([[side*.18,h/2,-.4,.32,h,.6]])
   a.pose(.1,0,false)
   for(const [i,foot] of feet(a).entries()){
     const expected=i===(side+1)/2?h:0
     assert.ok(Math.abs(sole(foot,0,-.19).y-expected)<.002)
   }
 }
})
test('camera returns to normal after starting inside a blocked volume',()=>{
 const follow=chase([[0,0,0,2,2,4]])
 const view=new PerspectiveCamera()
 assert.equal(follow(view),false)
 assert.equal(view.position.length(),0)
 view.position.x=4
 assert.equal(follow(view),true)
 assert.ok(view.position.z>2.9)
})
test('both feet stay above the floor through rapid walking reversals',()=>{
 const a=actor()
 for(const hz of [30,60,120]){
   a.reset()
   const boots=feet(a)
   let prev
   for(let i=0;i<4*hz;i++){
     const direction=Math.floor(i*4/hz)%4
     a.pose(1/hz,4.5,false,[1,-1,0,0][direction],[0,0,1,-1][direction])
     const points=boots.map(b=>sole(b))
     for(const [k,p] of points.entries()){
       assert.ok(p.y>=-.001)
       if(prev)assert.ok(p.distanceTo(prev[k])<.34,'foot jumped '+p.distanceTo(prev[k]))
     }
     prev=points
   }
 }
})
test('physical root traverses stairs in both directions and lands after sprinting',t=>{
 const stairs=Array.from({length:4},(_,i)=>[0,.075*(i+1),6-i,4,.15*(i+1),1])
 const boxes=[floor,...stairs],sim=simulation(boxes)
 t.after(()=>sim.dispose())
 const a=actor(boxes),boots=feet(a)
 let checks=0,inFlight=false,landed=false
 for(let i=0;i<260;i++){
   const v=i<18?0:i<93?-4:i<168?4:i<209?8:0
   const before=sim.position()
   sim.tick(0,v,i===174)
   const p=sim.position(),surface=sim.support()
   a.rig.position.set(p.x,surface?.height??p.y-.885,p.z)
   a.pose(1/60,Math.abs(p.z-before.z)*60,!sim.grounded(),v>0?-1:1,0,surface?.normal,sim.clearance())
   if(i>174&&!sim.grounded())inFlight=true
   if(inFlight&&sim.grounded())landed=true
   if(!surface)continue
   for(const b of boots)for(const z of [-.196,.096]){
     const q=sole(b,0,z)
     let y=0
     for(const [,cy,cz,,h,d] of stairs)if(Math.abs(q.z-cz)<d/2)y=cy+h/2
     assert.ok(q.y>=y-.003,JSON.stringify({i,q,y}))
     checks++
   }
 }
 assert.ok(checks>650&&landed)
})

test('sprint against a wall keeps toes on the near side at any stride phase',()=>{
 const a=actor([[0,1,-.835,4,2,1]])
 for(let i=0;i<120;i++){
   a.pose(1/60,8,false)
   for(const b of feet(a))assert.ok(sole(b,0,-.205).z>-.335)
 }
})
test('airborne clearance anticipates landing without changing motion',t=>{
 const sim=simulation([floor])
 t.after(()=>sim.dispose())
 for(let i=0;i<18;i++)sim.tick(0,0,false)
 const start=sim.position().y
 let high=0
 for(let i=0;i<60;i++){
   sim.tick(0,0,i===0)
   const h=sim.clearance()
   assert.ok(Math.abs(Math.min(h,.6)-Math.min(sim.position().y-start,.6))<.004)
   high=Math.max(high,h)
 }
 assert.ok(high>=.6&&sim.clearance()===0)
})

test('parachute pose eases arms overhead without changing ground contact after landing',()=>{
 const a=actor(),bone=name=>a.model.skeleton.getBoneByName(name)
 // Both gloves move up when a chute opens instead of holding a rifle.
 const gloves=[bone('glove-1'),bone('glove1')]
 assert.ok(gloves.every(Boolean))
 a.pose(.2,0,true,1,0,null,10,false,null,false,false)
 a.rig.updateMatrixWorld(true)
 const before=gloves.map(g=>g.getWorldPosition(new Vector3()).y)
 for(let i=0;i<24;i++)a.pose(1/60,0,true,1,0,null,10,false,null,false,true)
 a.rig.updateMatrixWorld(true)
 const after=gloves.map(g=>g.getWorldPosition(new Vector3()).y)
 assert.ok(after.every((v,i)=>v>before[i]+.25),[before,after])
 for(let i=0;i<30;i++)a.pose(1/60,0,false)
 for(const b of feet(a))assert.ok(Math.abs(sole(b).y)<.004)
 a.reset()
})
