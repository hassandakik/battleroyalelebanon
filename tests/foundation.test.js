import test from 'node:test'
import assert from 'node:assert/strict'
import {ready,simulation} from '../src/physics.js'
import {adjust,preset,resolution} from '../src/quality.js'
await ready
function setup(t){
 const sim=simulation([[0,-.5,0,36,1,44],[0,1,4,4,2,1]])
 t.after(()=>sim.dispose())
 for(let i=0;i<60;i++)sim.tick(0,0,false)
 return sim
}
test('gravity settles capsule, jump peaks and lands',t=>{
 const s=setup(t),floor=s.position().y
 assert.ok(Math.abs(floor-.885)<.02)
 s.tick(0,0,true)
 for(let i=0;i<20;i++)s.tick(0,0,false)
 assert.ok(s.position().y>floor+1)
 for(let i=0;i<60;i++)s.tick(0,0,false)
 assert.ok(Math.abs(s.position().y-floor)<.02)
})
test('sprint into solid wall stops at capsule radius',t=>{
 const s=setup(t)
 for(let i=0;i<80;i++)s.tick(0,-8,false)
 assert.ok(Math.abs(s.position().z-4.835)<.03)
 s.reset();assert.equal(s.position().z,8)
})
test('falling outside the world respawns',t=>{
 const s=setup(t)
 for(let i=0;i<200;i++)s.tick(8,0,false)
 assert.ok(s.position().x<5)
})
test('hardware tiers and resolution budgets',()=>{
 assert.equal(preset({hardwareConcurrency:12,deviceMemory:2}),'Low')
 assert.equal(preset({hardwareConcurrency:8,maxTouchPoints:1}),'Medium')
 assert.equal(preset({hardwareConcurrency:8}),'High')
 for(const [tier,max] of Object.entries({Low:9e5,Medium:18e5,High:36e5}))
 assert.ok(3840*2160*resolution(3840,2160,3,tier)**2<=max+1)
})
test('adaptive resolution falls and recovers within limits',()=>{
 assert.equal(adjust(.56,20,1),.55)
 assert.equal(adjust(.8,45,1),.8)
 assert.equal(adjust(.97,60,1),1)
})
