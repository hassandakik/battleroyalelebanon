import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,ready,simulation} from '../src/physics.js'
await ready
const floor=[0,-.5,0,48,1,60]
function setup(t,...boxes){
  const s=simulation([floor,...boxes])
  t.after(()=>s.dispose())
  for(let i=0;i<18;i++)s.tick(0,0,false)
  return s
}
test('30, 60 and 120 Hz reproduce the same 60 Hz movement trace',t=>{
 const traces=[30,60,120].map(hz=>{
   const s=setup(t,[2,1,1,3,2,1])
   let remainder=0,index=0
   const trace=[]
   for(let i=0;i<hz*10;i++){
     const state=advance(remainder,1/hz,()=>{
       s.tick(Math.sin(index/30)*3,Math.cos(index/50)*4,index%70===14)
       trace.push({...s.position()})
       index++
     })
     remainder=state.remaining
   }
   assert.equal(index,600)
   return trace
 })
 assert.deepEqual(traces[0],traces[1]);assert.deepEqual(traces[1],traces[2])
 assert.equal(advance(0,30,()=>{}).ticks,9)
})
test('low ceiling halts ascent and the capsule lands again',t=>{
 const s=setup(t,[0,2.4,8,4,.4,4])
 let high=0
 for(let i=0;i<60;i++){
   s.tick(0,0,i===0)
   high=Math.max(high,s.position().y)
 }
 assert.ok(high>1.1&&high<=1.33,'apex '+high)
 assert.ok(s.grounded())
})
test('walks up four 15 cm steps and descends to the floor',t=>{
 const s=setup(t,...Array.from({length:4},(_,i)=>[0,.075*(i+1),6-i,4,.15*(i+1),1]))
 for(let i=0;i<75;i++)s.tick(0,-4,false)
 assert.ok(Math.abs(s.position().y-1.485)<.04,'step '+JSON.stringify(s.position()))
 for(let i=0;i<75;i++)s.tick(0,4,false)
 assert.ok(s.grounded()&&Math.abs(s.position().y-.885)<.03)
})
test('climbs a 15 degree ramp without jumping',t=>{
 const s=setup(t,[0,.67,3,4,.2,6,Math.PI/12])
 for(let i=0;i<75;i++)s.tick(0,-4,false)
 assert.ok(s.position().z<3.6&&s.position().y>1.46,'ramp '+JSON.stringify(s.position()))
})
test('diagonal sprint into a corner stays separated from both walls',t=>{
 const s=setup(t,[3,2,5,1,4,15],[0,2,3,15,4,1])
 for(let i=0;i<180;i++)s.tick(5.65,-5.65,i%55===0)
 assert.ok(s.position().x<2.19&&s.position().z>3.81)
})
test('jump grace expires after leaving a ledge',t=>{
 for(const wait of [1,9]){
   const s=simulation([[0,-.5,7.5,5,1,4],[0,-2,0,20,1,40]])
   t.after(()=>s.dispose())
   for(let i=0;i<18;i++)s.tick(0,0,false)
   assert.ok(s.grounded())
   for(let i=0;i<40&&s.grounded();i++)s.tick(0,-8,false)
   assert.ok(!s.grounded())
   for(let i=0;i<wait;i++)s.tick(0,-8,false)
   const before=s.position().y
   s.tick(0,-8,true)
   assert.equal(s.position().y>before,wait===1)
 }
})
