import assert from 'node:assert/strict'
import test from 'node:test'
import {districtGame} from '../server/district-game.js'

test('measured authority counts catch-up and silent commands without changing match snapshots',()=>{
 const options={ids:['P1','P2'],teams:[0,1],size:1,area:9,seed:13,count:20}
 const plain=districtGame(options),measured=districtGame(options)
 let serial=0,burst=false,silent=false
 try{
   for(let t=1;t<=65;t++){
     // Ten idle ticks build credit; a large arrival must still obey the
     // original 30-command cap, then consume three per subsequent tick.
     if(t===11){
       const commands=Array.from({length:45},()=>({n:++serial,a:.2,b:-.25,y:.3,f:0}))
       for(const g of [plain,measured])g.receive('P1',{commands,view:g.state.t})
     }
     const profile={}
     plain.step();measured.step(profile)
     assert.deepEqual(plain.reports(()=>undefined),measured.reports(()=>undefined))
     for(const k of ['humanMs','botMs'])assert.ok(Number.isFinite(profile[k])&&profile[k]>=0,k)
     for(const k of ['humanCpuMs','botCpuMs'])if(process.threadCpuUsage)assert.ok(Number.isFinite(profile[k])&&profile[k]>=0,k);else assert.equal(profile[k],null)
     assert.ok(profile.commandAttempts>=profile.peakAttempts&&profile.peakAttempts<=30)
     if(t===11){assert.equal(profile.commandAttempts,30);assert.equal(profile.peakAttempts,30);burst=true}
     if(t===12){assert.equal(profile.commandAttempts,3);assert.equal(profile.peakAttempts,3)}
     if(t===21){assert.equal(profile.commandAttempts,3);assert.equal(profile.peakAttempts,3);silent=true}
   }
   assert.ok(burst&&silent)
 }finally{plain.close();measured.close()}
})
