import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,ready,simulation} from '../src/physics.js'
import {clientSimulation} from '../src/client-physics.js'
import {walk} from '../src/drill.js'
await ready
const floor=[0,-.5,0,60,1,400]
function setup(t,boxes=[],make=simulation){
 const s=make([floor,...boxes])
 t.after(()=>s.dispose())
 for(let i=0;i<18;i++)s.tick(0,0,false)
 return s
}
const move=(s,ticks=1,o={})=>{for(let i=0;i<ticks;i++)walk(s,{a:0,b:1,run:true,yaw:0,jump:false,...o})}

test('only a grounded sprint turns a crouch into a slide',t=>{
 const s=setup(t)
 s.crouch(true);assert.ok(s.crouched()&&!s.sliding(),'standing still');s.crouch(false)
 move(s,10,{run:false});s.crouch(true);assert.ok(!s.sliding(),'walking');s.crouch(false)
 move(s,10);move(s,2,{jump:true});assert.ok(!s.grounded())
 s.crouch(true);assert.ok(!s.sliding(),'airborne')
 const r=setup(t);move(r,10);r.crouch(true);assert.ok(r.sliding()&&r.crouched())
})
test('a slide starts fast, only slows down and ends in a crouch walk',t=>{
 const s=setup(t)
 move(s,20);s.crouch(true)
 const start=s.position().z,speeds=[]
 let last=start
 while(s.sliding()&&speeds.length<120){move(s);const z=s.position().z;speeds.push((z-last)*60);last=z}
 assert.ok(speeds[0]>9&&speeds[0]<=9.5,'start '+speeds[0])
 // The last entry is the first crouch-walk tick.
 for(let i=1;i<speeds.length;i++)assert.ok(speeds[i]<speeds[i-1]+.01,i+' '+speeds[i])
 assert.ok(speeds.length>45&&speeds.length<60,'ticks '+speeds.length)
 assert.ok(last-start>4.5&&last-start<6,'distance '+(last-start))
 assert.ok(s.crouched());move(s,30)
 assert.ok(Math.abs(s.position().z-last-1.15)<.02,'crouch walk')
})
test('repeated slides never outrun a plain sprint',t=>{
 for(const hold of [1,3,8,14,20,40,55]){
   const s=setup(t),plain=setup(t)
   move(s,20);move(plain,20)
   for(let i=0;i<1200;i++){
     if(!s.crouched())s.crouch(true)
     else if(i%hold===0)s.crouch(false)
     move(s);move(plain)
   }
   // One slide may be ahead by a fraction of a metre, never cumulatively.
   assert.ok(s.position().z<plain.position().z+1.5,hold+': '+(s.position().z-plain.position().z))
 }
})
test('steering bends a slide without adding speed or reversing it',t=>{
 const side=setup(t),back=setup(t)
 for(const s of [side,back]){move(s,20);s.crouch(true)}
 const start=back.position().z
 let last=side.position()
 for(let i=0;i<30;i++){
   move(side,1,{a:1,b:0});move(back,1,{b:-1})
   const p=side.position()
   assert.ok(Math.hypot(p.x-last.x,p.z-last.z)*60<=9.5);last=p
 }
 assert.ok(Math.abs(side.position().x)>.5&&Math.abs(side.position().x)<3,'bend '+side.position().x)
 assert.ok(back.position().z>start+3)
})
test('a wall ends a slide',t=>{
 const s=setup(t,[[0,1.5,14,6,3,.4]])
 const open=setup(t)
 for(const r of [s,open]){move(r,12);r.crouch(true);move(r,38)}
 assert.ok(open.sliding(),'open ground still sliding')
 assert.ok(!s.sliding()&&s.position().z<13.5,'z '+s.position().z)
})
test('standing or jumping out needs headroom',t=>{
 const s=setup(t)
 move(s,20);s.crouch(true);move(s)
 assert.ok(s.crouch(false)&&!s.sliding()&&!s.crouched())
 const j=setup(t)
 move(j,20);j.crouch(true);move(j,3,{jump:true})
 assert.ok(j.sliding()&&j.grounded(),'too early to jump')
 move(j,12);move(j,3,{jump:true});assert.ok(!j.crouched()&&!j.grounded(),'jumped')
 const u=setup(t,[[0,1.65,13,6,.7,6]])
 move(u,8);u.crouch(true);move(u,25)
 assert.ok(u.sliding()&&u.position().z>10.3,'below the beam '+u.position().z)
 assert.equal(u.crouch(false),false);assert.ok(u.sliding())
 move(u,1,{jump:true});assert.ok(u.crouched()&&u.grounded())
})
test('teleport and reset clear a slide',t=>{
 const s=setup(t)
 move(s,20);s.crouch(true);s.teleport({x:0,y:.9,z:0});assert.ok(!s.sliding())
 const r=setup(t);move(r,20);r.crouch(true);r.reset();assert.ok(!r.sliding()&&!r.crouched())
})
test('browser and authority copies follow the same slide at 30, 60 and 120 Hz',t=>{
 const traces=[[simulation,30],[clientSimulation,60],[simulation,120]].map(([make,hz])=>{
   const s=setup(t,[[2,1,14,3,2,1]],make),trace=[]
   let rest=0,i=0
   for(let k=0;k<hz*5;k++)rest=advance(rest,1/hz,()=>{
     if(i===40||i===200)s.crouch(true)
     if(i===120)s.crouch(false)
     move(s,1,{a:Math.sin(i/25)*.4,yaw:i/200,jump:i===220});i++
     const p=s.position();trace.push([p.x,p.y,p.z,s.sliding()])
   }).remaining
   return trace
 })
 assert.equal(traces[0].length,300)
 assert.ok(traces[0].some(p=>p[3]))
 assert.deepEqual(traces[0],traces[1]);assert.deepEqual(traces[1],traces[2])
})
