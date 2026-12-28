import test from 'node:test'
import assert from 'node:assert/strict'
import {Worker} from 'node:worker_threads'
import {once,EventEmitter} from 'node:events'
import {replayDistrict} from './replay-room.js'
import {districts} from '../server/district-host.js'

test('local worker capture exactly replays ordered arrivals, queue cap, silent intervals, and release',async t=>{
 const cfg={ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:13,count:20,skill:1}
 const worker=new Worker(new URL('../server/district-worker.js',import.meta.url),{workerData:{...cfg,profile:true,captureReplay:true}})
 let stopped=false
 t.after(()=>{if(!stopped)return worker.terminate()})
 const [initial]=await once(worker,'message')
 assert.equal(initial.capture.type,'start')
 assert.equal(initial.reports.P1.capture,undefined)
 const records=[initial.capture]
 let serial=0
 for(let i=0;i<600;i++){
   if(i===12||i>=44){
     const commands=Array.from({length:i===12?45:3},()=>({n:++serial,a:.4,b:-.7,y:.3,f:i%70===0?2:0,ignored:'DO-NOT-RECORD'}))
     worker.postMessage(['orders','P1',{commands,view:i,loot:initial.reports.P1.lootVersion,private:'DO-NOT-RECORD'}])
     if(i===12)worker.postMessage(['orders','P1',{commands,view:i-1,loot:0}])
   }
   if(i===42)worker.postMessage(['release','P2'])
   const reply=once(worker,'message')
   worker.postMessage(['step',performance.now()])
   const [frame]=await reply
   assert.equal(frame.capture.type,'step')
   assert.equal(frame.reports.P1.capture,undefined)
   records.push(frame.capture)
 }
 assert.ok(!JSON.stringify(records).includes('DO-NOT-RECORD'))
 assert.equal(records.flatMap(r=>r.events||[]).filter(e=>e[0]==='release').length,1)
 assert.equal(records[13].events.length,2)
 // Wait for the capture worker's exit before allocating a second Rapier
 // world in this process. Do not overlap forced WASM worker termination.
 await worker.terminate();stopped=true
 const result=replayDistrict(records)
 assert.equal(result.steps,600)
 assert.equal(result.releases,1)
 assert.equal(result.peakAttempts,30)
 assert.ok(result.landed>0)
 const corrupt=structuredClone(records)
 corrupt[11].digest='0'.repeat(64)
 assert.throws(()=>replayDistrict(corrupt),/report digest.*11/)
 assert.throws(()=>replayDistrict([records[0],records[2]]),/step sequence/)
 assert.throws(()=>replayDistrict([...records,{type:'overflow'}]),/overflow/)
})

test('capture is explicit server-side option; host never routes it to client reports',()=>{
 // Host-level message routing is deterministic. Use the same worker
 // interface without repeatedly loading/terminating native WASM runtimes
 // in one test process; the preceding real worker test checks the frames.
 let worker
 class Observed extends EventEmitter{
   constructor(url,options){super();this.options=options;worker=this}
   postMessage(){}
   terminate(){return Promise.resolve(0)}
 }
 const cfg={ids:['P1'],teams:[0],size:1,area:0,seed:1,count:20}
 const ordinary=districts(1,Observed).start(cfg)
 assert.equal(worker.options.workerData.captureReplay,undefined)
 ordinary.close()
 const records=[]
 const match=districts(1,Observed,null,r=>records.push(r)).start(cfg)
 assert.equal(worker.options.workerData.captureReplay,true)
 const initial={type:'start',version:1,digest:'initial'}
 const next={type:'step',t:1,events:[],digest:'next'}
 const report={lootVersion:1}
 worker.emit('message',{t:0,winner:null,players:[],reports:{P1:report},capture:initial})
 assert.deepEqual(records,[initial])
 assert.deepEqual(match.report('P1'),report)
 match.step()
 worker.emit('message',{t:1,winner:null,players:[],reports:{P1:report},capture:next})
 assert.deepEqual(records,[initial,next])
 assert.equal(match.state.capture,undefined)
 assert.deepEqual(match.report('P1'),report)
 match.close()
})

test('capture rejects incomplete bounded streams rather than silently dropping packets',async()=>{
 const {districtCapture}=await import('../server/district-replay.js')
 const c=districtCapture({ids:['P1'],teams:[0],size:1,area:0,seed:1,count:20},{steps:2,events:1,commands:2})
 c.receive('P1',{commands:[{n:1,a:0,b:0,y:0,f:0}]})
 c.receive('P1',{commands:[{n:2,a:0,b:0,y:0,f:0}]})
 assert.deepEqual(c.step(1,{}),{type:'overflow'})
 assert.deepEqual(c.step(2,{}),{type:'overflow'})
 const steps=districtCapture({ids:['P1']},{steps:1,events:10,commands:10})
 assert.equal(steps.step(1,{}).type,'step')
 assert.equal(steps.step(2,{}).type,'overflow')
})
