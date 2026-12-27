// Offline process-only diagnostic. This deliberately does not qualify network or live server timing.
import assert from 'node:assert/strict'
import {hub} from '../server/hub.js'
import {accounts} from '../server/accounts.js'
import {pack} from '../src/wire.js'
for (const cap of [8,16,32,50,100]){
 const db=accounts(),h=hub(db)
 try{
  const people=Array.from({length:cap},()=>h.request({op:'hello'}))
  const act=(i,op,extra={})=>h.request({op,key:people[i].key,...extra})
  const room=act(0,'create',{cap,size:1,mode:'FFA'})
  for(let i=1;i<cap;i++)act(i,'join',{code:room.code})
  const {round}=act(0,'start')
  let samples=0,missed=0,bytes=0,reordered=0
  const costs=[]
  const seq=people.map(()=>0)
  for(let t=0;t<1200;t++){
   const now=performance.now()
   h.advance()
   for(let i=t%2;i<cap;i+=2){
    seq[i]++
    if((seq[i]+i)%10===0){missed++;continue}
    const input={dx:Math.cos(seq[i]/30),dz:Math.sin(seq[i]/30),yaw:i%3,fire:true}
    const r=act(i,'poll',{round,seq:seq[i],input})
    assert.equal(r.ack,seq[i]);assert.equal(r.id,people[i].id);assert.equal(r.code,room.code);assert.equal(r.game.players.length,cap)
    const b=Buffer.byteLength(JSON.stringify(pack(r.game)));bytes+=b;samples++
    if(i===1&&seq[i]%50===15){
     const delayed=act(i,'poll',{round,seq:seq[i]-2,input:{...input,dx:-1}})
     assert.equal(delayed.ack,seq[i]);reordered++
    }
   }
   costs.push(performance.now()-now)
  }
  costs.sort((a,b)=>a-b)
  console.log(JSON.stringify({cap,ticks:1200,samples,missed,reordered,p95InProcessMs:+costs[Math.floor(costs.length*.95)].toFixed(2),bytes}))
 }finally{db.close()}
}
console.log('PASS: in-process load and stale commands; no sockets, live clock, device or release qualification')
