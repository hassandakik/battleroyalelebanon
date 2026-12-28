// Actual 40-player authoritative state, 16 human reports for every tick.
// Measure synchronous frame packing and a structured-clone round trip
// separately from physics and the HTTP/worker clock gate.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {districtGame} from '../server/district-game.js'
const ids=Array.from({length:16},(_,i)=>'P'+(i+1))
const game=districtGame({ids,teams:ids.map((_,i)=>i>>2),size:4,area:212,seed:82,count:40})
const loot=new Map(),hash=createHash('sha256'),pack=[],clone=[]
let rowObjects=0,rows=0,wireBytes=0
const stats=a=>({total:+a.reduce((n,v)=>n+v,0).toFixed(3),p95:+a.slice().sort((x,y)=>x-y)[Math.floor(a.length*.95)].toFixed(3)})
try{
 for(let t=0;t<600;t++){
   for(const [i,id] of ids.entries())game.receive(id,{commands:Array.from({length:3},(_,j)=>({n:t*3+j+1,a:.45*Math.sin(t/60+i),b:-.3,y:i*Math.PI/8,f:t%120===0?2:0})),view:game.state.t,loot:loot.get(id)})
   game.step()
   const start=performance.now(),seen=id=>loot.get(id)
   const reports=game.reports?game.reports(seen):Object.fromEntries(ids.map(id=>[id,game.report(id,seen(id))]))
   const built=performance.now(),frame=structuredClone(reports),end=performance.now()
   pack.push(built-start);clone.push(end-built)
   const all=Object.values(frame).flatMap(r=>r.players)
   rows+=all.length;rowObjects+=new Set(all).size
   for(const id of ids){assert.equal(frame[id].players.length,40);loot.set(id,frame[id].lootVersion)}
   const json=JSON.stringify(frame);wireBytes+=Buffer.byteLength(json);hash.update(json)
 }
 assert.equal(game.state.t,600)
 console.log(JSON.stringify({ticks:600,views:600*ids.length,rows,rowObjects,pack:stats(pack),clone:stats(clone),wireBytes,digest:hash.digest('hex')}))
}finally{game.close()}
