import test from 'node:test'
import assert from 'node:assert/strict'
import {stickVector,stickSprint} from '../src/stick.js'
test('touch aim starts continuously beyond the radial dead zone and saturates without diagonal boost',()=>{
 for(const travel of [20,26,32,40]){
  assert.deepEqual(stickVector(0,0,travel),[0,0])
  assert.deepEqual(stickVector(3,4,travel),[0,0])
  assert.ok(Math.hypot(...stickVector(5.01,0,travel))<.001)
  let previous=0
  for(let x=0;x<100;x+=.25){
   const a=stickVector(x,0,travel),b=stickVector(x/Math.SQRT2,x/Math.SQRT2,travel)
   assert.ok(Math.abs(Math.hypot(...a)-Math.hypot(...b))<1e-12)
   assert.ok(a[0]>=previous-1e-12&&a[0]<=1+1e-12);previous=a[0]
  }
  assert.equal(stickVector(travel,0,travel)[0],1)
 }
})
test('sprint holds across small changes at the outer edge but clears as the stick releases',()=>{
 assert.equal(stickSprint(.93,0,false),false)
 assert.equal(stickSprint(.96,0,false),true)
 assert.equal(stickSprint(.87,0,true),true)
 assert.equal(stickSprint(.8,0,true),false)
 assert.equal(stickSprint(0,0,true),false)
})
