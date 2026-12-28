import test from 'node:test'
import assert from 'node:assert/strict'
import {projection,clampPin} from '../public/drop-planner.js'
test('north-up planning map precisely roundtrips field coordinates for all map scales',()=>{
 for(const half of [256,1024]){
  const {point,world}=projection(half)
  assert.deepEqual(point({x:0,z:0}),[256,256])
  assert.deepEqual(point({x:-half,z:-half}),[0,0])
  assert.deepEqual(point({x:half,z:half}),[512,512])
  for(const p of [{x:0,z:-12},{x:53,z:85},{x:-123,z:20}])assert.deepEqual(world(...point(p)),p)
  assert.deepEqual(clampPin({x:-half*2,z:half*2},half),{x:-half,z:half})
 }
})
