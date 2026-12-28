// Maximum supported national human capacity over loopback HTTP.
// Keep the existing server tick budgets; separately measure worker progress
// through duty snapshots and the opt-in worker completion trace.
import assert from 'node:assert/strict'
import {fork} from 'node:child_process'
import {once} from 'node:events'
import {writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {setTimeout as sleep} from 'node:timers/promises'
const cap=16,area=Number(process.env.AREA||208)
const duration=Number(process.env.DURATION||30)
assert.ok(Number.isFinite(duration)&&duration>=30,'duration must be at least 30 seconds')
const server=fork(new URL('./load-host.js',import.meta.url),{env:{...process.env,BRL_DISTRICT_PROFILE:'1'}})
const stopped=once(server,'exit')
const message=()=>Promise.race([once(server,'message'),stopped.then(([code,signal])=>{throw Error("Load host exited before timing report: "+[code,signal])})])
let samples=0,bytes=0
try{
 const [port]=await message()
 async function post(command,count=false){
   const r=await fetch('http://127.0.0.1:'+port+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(command)})
   const body=await r.text()
   assert.equal(r.status,200,body.slice(0,100))
   if(count){samples++;bytes+=Buffer.byteLength(body)}
   return JSON.parse(body)
 }
 const clients=await Promise.all(Array.from({length:cap},()=>post({op:'hello'})))
 const room=await post({key:clients[0].key,op:'create',mode:'District',size:4,cap,area})
 await Promise.all(clients.slice(1).map(c=>post({op:'join',key:c.key,code:room.code})))
 const {round}=await post({key:clients[0].key,op:'start'})
 await Promise.all(clients.map(async c=>{
   let r
   for(let i=0;i<240;i++){
     r=await post({key:c.key,op:'poll',round})
     if(r.duty)break
     await sleep(250)
   }
   assert.ok(r.duty,'national worker did not become ready')
   Object.assign(c,{tick:r.tick,worker:r.duty.t,loot:r.duty.lootVersion,ack:0,n:0,landed:false})
 }))
 server.send('start');await message()
 const start=performance.now(),lag=[]
 // Optional mixed asset traffic: four returning clients download the actual
 // national map, then revalidate it four times during the same live match.
 // Keep this separate from the ordinary timing gate.
 const mapReloads=process.env.BRL_MAP_RELOADS==='1'?{requests:0,full:0,unchanged:0,bodyBytes:0}:null
 const mapCheck=mapReloads?Promise.all(Array.from({length:4},async(_,i)=>{
   const path='http://127.0.0.1:'+port+'/lebanon.bin',expected=readFileSync(new URL('../public/lebanon.bin',import.meta.url))
   const tag='"'+createHash('sha256').update(expected).digest('hex')+'"'
   for(let n=0;n<5;n++){
     await sleep(n?4000:i*70)
     const response=await fetch(path,{headers:n?{'If-None-Match':tag}:{}})
     const body=Buffer.from(await response.arrayBuffer())
     mapReloads.requests++;mapReloads.bodyBytes+=body.length
     if(n&&response.status===304){assert.equal(body.length,0);assert.equal(response.headers.get('etag'),tag);mapReloads.unchanged++}
     else{assert.equal(response.status,200);assert.deepEqual(body,expected);mapReloads.full++}
   }
 })):null
 await Promise.all([mapCheck,Promise.all(clients.map(async(c,i)=>{
   const offset=i*5
   await sleep(offset)
   while(performance.now()-start<duration*1000){
     const commands=Array.from({length:6},()=>({n:++c.n,a:.3*Math.sin(c.n/180+i),b:-.25,y:i*Math.PI/8,f:c.n%120===1?2:0}))
     const r=await post({key:c.key,op:'poll',round,duty:{commands,view:c.worker,loot:c.loot}},true)
     assert.equal(r.id,c.id);assert.equal(r.round,round);assert.equal(r.code,room.code)
     const d=r.duty
     assert.ok(d&&d.players.length===40&&d.t>=c.worker&&d.me.at.every(Number.isFinite))
     assert.equal(d.capture,undefined,'private replay capture leaked into duty')
     assert.ok(d.me.ack>=c.ack&&d.me.ack<=c.n)
     const debt=(r.tick-c.tick)-(d.t-c.worker)
     c.debt=(c.debt||0)+debt
     c.workerProgress=(c.workerProgress||0)+d.t-c.worker
     c.tick=r.tick;c.worker=d.t;c.ack=d.me.ack;c.loot=d.lootVersion;c.landed||=!d.me.falling
     lag.push(c.debt)
     await sleep(95)
   }
 }))])
 const seconds=(performance.now()-start)/1000
 const reply=message()
 server.send('end')
 const [{times,costs,delays,district,spikes,replay}]=await reply
 server.disconnect()
 assert.deepEqual(await stopped,[0,null])
 if(process.env.BRL_REPLAY_FILE){
   assert.ok(replay?.length>1,'missing generated replay')
   writeFileSync(process.env.BRL_REPLAY_FILE,JSON.stringify(replay)+'\n')
   assert.ok(!replay.some(r=>r.type==='overflow'),'replay capture overflow')
 }
 const p95=a=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length*.95)]
 const drift=times.reduce((s,t)=>s+t-50,0)
 const intervals=district.map(d=>d.interval),workerCosts=district.map(d=>d.cost)
 const result={area,cap,samples,seconds,ticks:times.length,hz:times.length/seconds,p95:p95(times),max:Math.max(...times),
   driftMs:drift,stepP95:p95(costs),lateP95:p95(delays),responseKBpsPerClient:bytes/seconds/cap/1000,
   workerTicksMin:Math.min(...clients.map(c=>c.workerProgress)),workerDebtMax:Math.max(...clients.map(c=>c.debt)),
   sampledWorkerDebtMax:Math.max(...lag),landed:clients.filter(c=>c.landed).length,
   workerIntervals:intervals.length,workerP95:p95(intervals),workerMax:Math.max(...intervals),
   workerDriftMs:intervals.reduce((s,t)=>s+t-50,0),workerCostP95:p95(workerCosts),workerCostMax:Math.max(...workerCosts)}
 // GC observer callbacks can arrive on the subsequent message. Correlate
 // recorded event times, not their delivery tick; flag incomplete traces.
 const gc=district.flatMap(d=>d.gc)
 const cpuFields=['humanCpuMs','botCpuMs','packCpuMs']
 const fields=['queueMs','humanMs','botMs','packMs','ordersMs','previousSendMs','deliveryMs','commandAttempts','peakAttempts',...cpuFields]
 for(const d of district){
   assert.ok(fields.every(k=>Number.isFinite(d[k])&&d[k]>=0||cpuFields.includes(k)&&d[k]===null),'invalid worker category timing')
   assert.ok(Number.isInteger(d.commandAttempts)&&d.commandAttempts<=cap*30&&Number.isInteger(d.peakAttempts)&&d.peakAttempts<=30&&d.peakAttempts<=d.commandAttempts,'invalid command workload')
   assert.ok(d.gc.every(([a,b])=>Number.isFinite(a)&&Number.isFinite(b)&&b>=a))
   d.gcMs=gc.reduce((n,[a,b])=>n+Math.max(0,Math.min(d.at,b)-Math.max(d.from,a)),0)
 }
 result.workerComponentsP95=Object.fromEntries([...fields,'gcMs'].map(k=>[k,district.every(d=>d[k]!==null)?p95(district.map(d=>d[k])):null]))
 if(mapReloads)result.mapReloads=mapReloads
 if(spikes)result.hubSpikes=spikes
 result.workerGcOverflow=district.reduce((n,d)=>n+d.gcOverflow,0)
 if(process.env.BRL_PHYSICS_PROFILE==='1'){
   const groups=['stream','doors','walk','teleport','free','ray','landing','pose','actions','vehicles']
   for(const d of district)for(const k of groups){
     const v=d.physics?.[k]
     assert.ok(v&&Number.isSafeInteger(v.calls)&&v.calls>=0&&Number.isFinite(v.ms)&&v.ms>=0,'invalid physics detail')
   }
   result.physicsP95=Object.fromEntries(groups.map(k=>[k,{calls:p95(district.map(d=>d.physics[k].calls)),ms:p95(district.map(d=>d.physics[k].ms))}]))
   result.physicsTotals=Object.fromEntries(groups.map(k=>[k,{calls:district.reduce((n,d)=>n+d.physics[k].calls,0),ms:district.reduce((n,d)=>n+d.physics[k].ms,0)}]))
 }
 if(process.env.BRL_SOLVER_PROFILE==='1'){
   const groups=['worldStep','controller']
   for(const d of district)for(const k of groups){
     const v=d.solver?.[k]
     assert.ok(v&&Number.isSafeInteger(v.calls)&&v.calls>=0&&Number.isFinite(v.ms)&&v.ms>=0&&Number.isFinite(v.maxMs)&&v.maxMs>=0&&v.maxMs<=v.ms&&(v.cpuMs===null||Number.isFinite(v.cpuMs)&&v.cpuMs>=0),'invalid solver detail')
   }
   result.solverP95=Object.fromEntries(groups.map(k=>[k,{calls:p95(district.map(d=>d.solver[k].calls)),ms:p95(district.map(d=>d.solver[k].ms)),cpuMs:district.every(d=>d.solver[k].cpuMs!==null)?p95(district.map(d=>d.solver[k].cpuMs)):null}]))
 }
 result.workerSpikes=[...district].sort((a,b)=>b.interval-a.interval).slice(0,3).map(({t,interval,cost,gcMs,orderCount,...d})=>({t,interval,cost,gcMs,orderCount,...Object.fromEntries(fields.map(k=>[k,d[k]])),...(d.physics?{physics:d.physics}:{}),...(d.solver?{solver:d.solver}:{})}))
 console.log(JSON.stringify(result))
 if(process.env.BRL_TRACE_FILE)writeFileSync(process.env.BRL_TRACE_FILE,JSON.stringify({result,times,costs,delays,district,spikes})+'\n')
 assert.ok(Math.abs(drift)<50&&p95(times)<60,'existing clock gate')
 assert.ok(district.length>=times.length-8&&district.every((d,i)=>!i||d.id===district[i-1].id&&d.t===district[i-1].t+1),'incomplete worker trace')
 assert.ok(Math.abs(result.workerDriftMs)<50&&result.workerP95<60,'worker clock gate')
 // Ready snapshots can differ by the four outstanding worker steps and
 // client polling phase. Verify sustained progress rather than accepting
 // a healthy lobby clock with a stalled match.
 assert.ok(clients.every(c=>c.workerProgress>=times.length-8&&c.debt<=4&&c.landed),'worker fell behind or failed to land')
}finally{if(server.connected)server.kill()}
