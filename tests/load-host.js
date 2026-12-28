import {PerformanceObserver} from 'node:perf_hooks'
import {schedule} from '../server/scheduling.js'
import {threadTime,cpuSince} from '../server/thread-time.js'
schedule()
import {local} from '../server/local.js'
const times=[],costs=[],delays=[],district=[]
const replay=process.env.BRL_REPLAY_FILE?[]:null
const districtProfile=process.env.BRL_DISTRICT_PROFILE==='1'
const districtLast=new Map()
let districtActive=false
function measureDistrict(id,m,receivedAt){
 const prior=districtLast.get(id)
 if(districtActive&&prior)district.push({...m,id,from:prior.at,interval:m.at-prior.at,deliveryMs:receivedAt-m.at})
 districtLast.set(id,m)
}
let lastLate=0,startLate=0
// Optional tick-aligned diagnostics. Never delete slow samples from the gate.
const profile=process.env.BRL_PROFILE==='1'
const frames=[],gc=[]
const collect=entries=>{for(const e of entries)gc.push([e.startTime,e.startTime+e.duration])}
const observer=profile&&new PerformanceObserver(list=>collect(list.getEntries()))
let requests=0,previous
function sample(){
 return {cpu:threadTime(),idle:performance.nodeTiming.idleTime,at:performance.now()}
}
const server=local(0,(dt,cost,delay)=>{
 lastLate=cost+delay;times.push(dt);costs.push(cost);delays.push(delay)
 if(!profile)return
 const current=sample()
 if(previous)frames.push({from:previous.at,to:current.at,requests,
   cpu:cpuSince(previous.cpu,current.cpu),idle:current.idle-previous.idle})
 previous=current;requests=0
},':memory:',{measureDistrict:districtProfile?measureDistrict:null,measureReplay:replay?r=>{if(replay.length<1802)replay.push(r)}:null})
if(profile){
 previous=sample()
 server.on('request',()=>requests++)
 observer.observe({entryTypes:['gc']})
}
function spikes(){
 if(!profile)return
 collect(observer.takeRecords())
 observer.disconnect()
 const round=x=>x===null?null:+x.toFixed(2)
 return frames.map(({from,to,requests,cpu,idle},i)=>({
   tick:i+1,intervalMs:round(times[i]),lateMs:round(delays[i]),stepMs:round(costs[i]),requests,
   mainCpuMs:round(cpu),idleMs:round(idle),
   gcMs:round(gc.reduce((n,[a,b])=>n+Math.max(0,Math.min(to,b)-Math.max(from,a)),0))
 })).sort((a,b)=>b.intervalMs-a.intervalMs).slice(0,3)
}
server.on('listening',()=>process.send(server.address().port))
process.on('message',m=>{
 if(m==='start'){district.length=0;districtActive=true;startLate=lastLate;frames.length=gc.length=times.length=costs.length=delays.length=0;process.send('ready')}
 if(m==='end'){
   districtActive=false
   process.send({times,costs,delays,startLate,endLate:lastLate,spikes:spikes(),district,replay})
   // The driver closes IPC only after receiving the entire timing trace.
   // Closing here can lose the final multi-buffer reply on Windows.
   server.close();server.closeAllConnections()
 }
})
process.on('disconnect',()=>{if(server.listening)server.close()})
