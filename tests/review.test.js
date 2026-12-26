import assert from 'node:assert/strict'
import test from 'node:test'
import {review} from '../tools/device-review.js'
import {deviceTest} from '../src/device-test.js'

const build='0000000000000000'
function fixture(extended){
 const test=deviceTest(0,extended)
 for(let ms=0;ms<=test.seconds*1000;ms+=16)
   test.next(ms,()=>({geometries:12,textures:3,draws:12,triangles:550,tier:'Low',scale:1,width:960,height:540}))
 test.next(test.seconds*1000+32,()=>({geometries:12,textures:3,draws:12,triangles:550,tier:'Low',scale:1,width:960,height:540}))
 return {build,complete:true,browser:'Synthetic test only',backend:'WebGL 2',preset:'Auto',ao:'On',shadows:'On',compression:'R8',screen:[960,540],devicePixelRatio:1,results:test.results,resources:test.resources}
}
test('synthetic device exports can be screened but never certify hardware',()=>{
 const a=fixture(false),b=fixture(true)
 const report=review(build,'capable',a,b)
 assert.deepEqual(report.failures,[])
 assert.match(report.qualification,/Pending physical/)
 b.resources.pop();a.results[1].p95Ms=41;b.complete=false
 b.build='1111111111111111';a.backend='WebGPU'
 const errors=review(build,'mobile',a,b).failures
 for(const text of ['gaps','frame budget','wrong build','backend'])assert.ok(errors.some(m=>m.includes(text)))
})
test('device screening checks the actual render workload and timing distribution',()=>{
 const a=fixture(false),b=fixture(true),point=a.resources[3],stage=b.results[0]
 const check=()=>review(build,'capable',a,b).failures
 function reject(object,patch,pattern){
   const previous={...object}
   Object.assign(object,patch)
   assert.match(check().join(' '),pattern)
   Object.assign(object,previous)
 }
 reject(point,{width:480},/buffer/)
 reject(point,{tier:'Ultra'},/buffer/)
 reject(point,{scale:.5,width:480,height:270},/buffer/)
 reject(stage,{medianMs:2,p95Ms:3,p99Ms:4,maxMs:5},/timing/)
 reject(stage,{medianMs:1,p95Ms:16,p99Ms:16,maxMs:16},/timing/)
 reject(a,{resources:[...a.resources,{weather:'Extra',at:0}]},/sequence/)
 reject(a,{resources:a.resources.slice(27).concat(a.resources.slice(0,27))},/sequence/)
 for(const r of [a,b])r.preset='High'
 assert.match(check().join(' '),/buffer/)
 for(const r of [a,b])r.preset='Auto'
 Object.assign(point,{scale:.8,width:768,height:432})
 assert.deepEqual(check(),[])
 const summary=review(build,'capable',a,b).results[0]
 assert.equal(summary.minScale,.8)
 assert.equal(summary.bufferChanges,2)
})
