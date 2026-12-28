// Diagnostic: actual authoritative district step + all human snapshots
// with generated commands at the maximum supported human room capacity.
// Not the HTTP clock/load gate and not a physical-device performance test.
import assert from 'node:assert/strict'
import {districtGame} from '../server/district-game.js'
const area=Number(process.env.AREA||208),ids=Array.from({length:16},(_,i)=>'P'+(i+1))
const game=districtGame({ids,teams:ids.map((_,i)=>i>>2),size:4,area,seed:82,count:40})
const loot=new Map(),times=[]
try{
 for(let t=0;t<600;t++){
   const start=performance.now()
   for(const [i,id] of ids.entries()){
     const commands=Array.from({length:3},(_,j)=>({n:t*3+j+1,a:.45*Math.sin(t/60+i),b:-.3,y:i*Math.PI/8,f:t%120===0?2:0}))
     game.receive(id,{commands,view:game.state.t,loot:loot.get(id)})
   }
   game.step()
   for(const id of ids){
     const r=game.report(id,loot.get(id))
     assert.equal(r.players.length,40)
     assert.ok(r.me.at.every(Number.isFinite))
     assert.equal(r.me.ack,3*(t+1))
     loot.set(id,r.lootVersion)
   }
   times.push(performance.now()-start)
 }
 assert.equal(game.state.t,600,'round must run through the measurement window')
 const sorted=times.slice().sort((a,b)=>a-b),r=v=>+v.toFixed(3)
 console.log(JSON.stringify({area,humans:ids.length,bots:40-ids.length,ticks:times.length,alive:game.state.alive,
   totalMs:r(times.reduce((a,b)=>a+b,0)),p50:r(sorted[Math.floor(times.length*.5)]),p95:r(sorted[Math.floor(times.length*.95)]),max:r(sorted.at(-1))}))
}finally{game.close()}
