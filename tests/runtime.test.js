import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {samples,budget,frameWindow} from '../src/performance.js'
import {legTarget} from '../src/gait.js'
import {ready,simulation} from '../src/physics.js'
import {climate} from '../src/climate.js'
import {cloudField} from '../src/sky.js'
import {lockMouse} from '../src/recovery.js'
await ready

test('performance window retains stalls, excludes pauses, and rolls over',()=>{
 const s=samples(100)
 for(const ms of [400,0,NaN,-1,...Array(94).fill(10),20,30,40,50,60,200])s.add(ms)
 const r=s.report()
 assert.equal(r.p95Ms,20);assert.equal(r.p99Ms,60)
 assert.equal(r.stallsOver100ms,1);assert.equal(r.maxMs,200)
 assert.equal(r.frames,100)
 s.clear();assert.equal(s.report(),null)
})
test('scene budgets lower rapidly and recover slowly without overriding device ceiling',()=>{
 const next=budget('Medium')
 assert.equal(next(12).tier,'Low')
 for(let i=0;i<10;i++)next(5)
 assert.equal(next(60).scale,.55)
 assert.equal(next(60).scale,.55)
 assert.equal(next(60).scale,.65)
 for(let i=0;i<30;i++)next(60)
 assert.deepEqual(next(60),{tier:'Medium',scale:1})
})
test('recurring slow frames lower Auto quality even when average FPS exceeds 55',()=>{
 const frames=frameWindow(),adapt=budget('Medium')
 function measure(intervals){
   frames.reset(0)
   let now=0
   for(const ms of intervals){
     const result=frames.sample(now+=ms)
     if(result)return result
   }
 }
 const uneven=Array.from({length:100},(_,i)=>i%10===0?54:12)
 const rate=measure(uneven)
 assert.equal(rate.fps,60)
 assert.equal(rate.pressure,true)
 assert.deepEqual(adapt(rate.fps,rate),{tier:'Low',scale:.9})
 const isolated=measure([120,...Array(100).fill(16)])
 assert.equal(isolated.pressure,false)
 assert.equal(isolated.steady,true)
 for(let i=0;i<4;i++)assert.equal(adapt(61,{steady:false}).scale,.9)
 for(let i=0;i<2;i++)assert.equal(adapt(isolated.fps,isolated).scale,.9)
 assert.equal(adapt(isolated.fps,isolated).scale,1)
 frames.reset(5000)
 assert.equal(frames.sample(4999),undefined)
 assert.equal(frames.sample(5016),undefined)
})
test('immediate jump during spawn survives the first ground contact, reset clears buffer',t=>{
 const sim=simulation([[0,-.5,0,36,1,44]])
 t.after(()=>sim.dispose())
 sim.tick(0,0,true)
 for(let i=0;i<26;i++)sim.tick(0,0,false)
 assert.ok(sim.position().y>1.8)
 sim.tick(0,0,true);sim.reset()
 for(let i=0;i<22;i++)sim.tick(0,0,false)
 assert.ok(sim.grounded())
})
test('idle and stance phase solve to flat soles within 4 mm',()=>{
 for(let i=0;i<=60;i++){
   const theta=Math.PI-1.1+2.2*i/60
   const h=.837-.013*Math.sin(theta)**2
   const {hip,knee,ankle}=legTarget(theta,h,1,1)
   const sole=h-.41*Math.cos(hip)-.395*Math.cos(hip+knee)-.093
   assert.ok(Math.abs(sole)<.004)
   assert.ok(Math.abs(hip+knee+ankle)<1e-6)
 }
})
test('paused renders preserve partial precipitation transitions',()=>{
 const update=climate()
 update(0,'Noon','Clear')
 const state=update(.4,'Cycle','Rain')
 const frozen=update(0,'Cycle','Rain')
 assert.equal(frozen.rain,state.rain);assert.equal(frozen.hour,state.hour)
 assert.ok(frozen.rain>0&&frozen.rain<1)
})
test('procedural sky tiles stay deterministic',()=>{
 const a=cloudField(64),b=cloudField(64)
 assert.deepEqual(a.image.data,b.image.data)
 assert.ok(new Set(a.image.data).size>50)
 a.dispose();b.dispose()
 // Capture the cloud data used by the sky and sea before optimizing the bake.
 for(const [size,digest] of [
   [256,'5f0ef51518ba9902158759aa1a13d66636dd4764d73d0b59e860cebebb47555b'],
   [63,'b6535ecdad2cf7fdf336ecd8cbc219930a770537def078f073e5ce6a9c42e716']
 ]){
   const map=cloudField(size)
   assert.equal(createHash('sha256').update(map.image.data).digest('hex'),digest)
   map.dispose()
 }
})
test('mouse lock failure leaves drag controls available',()=>{
 lockMouse({})
 lockMouse({requestPointerLock(){throw new Error('denied')}})
 lockMouse({requestPointerLock:()=>Promise.reject(new Error('denied'))})
})
