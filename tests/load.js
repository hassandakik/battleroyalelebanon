import {fork} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const endurance=process.argv.includes('--endurance')
const faults=process.env.BRL_FAULTS==='1'
const failures=[]
const sizes=[8,16,32,50,100]
const only=process.argv.find(a=>a.startsWith('--clients='))
if(only)assert.ok(!endurance&&sizes.includes(Number(only.slice(10))))
for(const cap of endurance?[100]:only?[Number(only.slice(10))]:sizes){
 let intervals=[],bytes=0,samples=0,missed=0
 const server=fork(new URL('./load-host.js',import.meta.url))
 const [port]=await once(server,'message')
 async function post(data,close=false){
   const r=await fetch('http://127.0.0.1:'+port+'/match',{method:'POST',headers:{'Content-Type':'application/json',...(close?{Connection:'close'}:{})},body:JSON.stringify(data)})
   const text=await r.text()
   assert.equal(r.status,200,text.slice(0,100))
   if(data.op==='poll'){samples++;bytes+=Buffer.byteLength(text)}
   return JSON.parse(text)
 }
 try{
   const clients=await Promise.all(Array.from({length:cap},()=>post({op:'hello'})))
   const room=await post({...clients[0],op:'create',cap,size:1,mode:'FFA'})
   await Promise.all(clients.slice(1).map(p=>post({op:'join',key:p.key,code:room.code})))
   // A second room shares this host but must never receive the first
   // room's snapshot or accept its controls. Keep the normal sweep intact.
   let other,privateRoom
   if(faults){
     other=await post({op:'hello'})
     await post({op:'create',key:other.key,cap:8,size:1,mode:'FFA'})
     privateRoom=await post({op:'start',key:other.key})
   }
   const {round,roster}=await post({op:'start',key:clients[0].key})
   server.send("start");await once(server,"message")
   let resumed=0,reordered=0,isolated=0
   const start=performance.now()
   await Promise.all(clients.map(async({key,id},i)=>{
     await sleep(i%50)
     let seq=0,last=0
     while(performance.now()-start<(endurance?120000:30000)){
       seq++
       if(seq===10&&i===0)await sleep(1200)
       if((seq+i)%10===0){missed++;await sleep(100);continue}
       const r=await post({key,seq,round,op:'poll',input:{dx:Math.cos(seq/30),dz:Math.sin(seq/30),yaw:i%3,fire:true}},faults&&i===0&&seq===9)
       assert.ok(r.tick>=last&&r.ack===seq&&r.id===id&&r.game.players.length===cap)
       assert.equal(r.code,room.code)
       assert.equal(r.round,round)
       if(faults&&i===0&&seq===11){
         // Poll 10 was skipped during a 1.2 s outage. Verify the full
         // roster after closing the connection on poll 9.
         const fresh=await post({key,op:'poll',roster:true})
         assert.equal(fresh.id,id)
         assert.equal(fresh.code,room.code)
         assert.equal(fresh.round,round)
         assert.deepEqual(fresh.roster.map(m=>m.id),roster.map(m=>m.id))
         assert.deepEqual(fresh.game.players.map(p=>p[0]),roster.map(m=>m.id))
         resumed++
       }
       if(faults&&i===1&&seq%50===15){
         const input={dx:-1,dz:0,yaw:1,fire:true}
         await sleep(180)
         const late=await post({key,op:'poll',round,seq:seq-2,input})
         assert.equal(late.ack,seq)
         reordered++
         const separate=await post({op:'poll',key:other.key,round,seq,input})
         assert.equal(separate.round,privateRoom.round)
         assert.equal(separate.code,privateRoom.code)
         assert.equal(separate.ack,0)
         assert.deepEqual(separate.game.players.map(p=>p[0]),privateRoom.game.players.map(p=>p[0]))
         isolated++
       }
       last=r.tick
       await sleep(80+i%40)
     }
   }))
   const seconds=(performance.now()-start)/1000
   const stopped=once(server,'exit')
   const reply=once(server,'message')
   server.send("end")
   const [{times,costs,delays,startLate,endLate,spikes}]=await Promise.race([
     reply,stopped.then(([code,signal])=>{throw Error('Load host exited before timing report: '+[code,signal])})
   ])
   assert.ok(server.connected,'Host must wait for receipt before closing IPC')
   server.disconnect()
   assert.deepEqual(await stopped,[0,null],'load host must close cleanly')
   if(faults){
     console.log({cap,resumed,reordered,isolated})
     assert.ok(resumed===1&&reordered>0&&isolated===reordered)
   }
   if(process.env.BRL_PROFILE==='1'){
     assert.equal(spikes.length,3)
     assert.equal(spikes[0].intervalMs,+Math.max(...times).toFixed(2))
     console.table(spikes)
   }
   intervals=times
   assert.ok(times.length>0&&times.length===costs.length&&times.length===delays.length)
   const drift=intervals.reduce((sum,t)=>sum+t-50,0)
   // Diagnose debt carried into the sample separately. Always judge raw drift.
   assert.ok([startLate,endLate].every(Number.isFinite))
   console.log({startLateMs:+startLate.toFixed(2),endLateMs:+endLate.toFixed(2),
     scheduleShiftMs:+(drift+startLate-endLate).toFixed(2)})
   if(!(Math.abs(drift)<50))failures.push({cap,drift})
   const p95=a=>+a.sort((a,b)=>a-b)[Math.floor(a.length*.95)].toFixed(2)
   intervals.sort((a,b)=>a-b)
   if(!(intervals[Math.floor(intervals.length*.95)]<60))failures.push({cap,p95:p95(intervals)})
   console.log({cap,driftMs:+drift.toFixed(2),simulationP95:p95(costs),latenessP95:p95(delays),ticks:intervals.length,hz:+(intervals.length/seconds).toFixed(2),p95:+intervals[Math.floor(intervals.length*.95)].toFixed(2),max:Math.round(intervals.at(-1)),samples,missed,kBpsPerClient:Math.round(bytes/seconds/cap/1000)})
 }finally{if(server.connected)server.kill()}
}
assert.deepEqual(failures,[],'p95 interval must stay below 60 ms and absolute drift below 50 ms')
