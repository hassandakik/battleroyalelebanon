// Fixed geometry vehicle obstruction CPU sample, not a render or match clock
// measurement. Run in separate processes against the exact parent/candidate.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {terrain} from '../server/district-game.js'
import {overlaps,vehicle} from '../src/motor.js'
const areas=[0,1,100,200,208,212]
const sample=[]
for(const area of areas){
 const {level}=terrain(area),window=level.solidWindow
 for(let i=0;i<20000;i++){
   // Dense district and dispersed road locations with all three footprints.
   const scale=i%2?220:area>=100?960:220
   const x=Math.sin(i*1.193+area)*scale,z=Math.cos(i*.717+area)*scale
   sample.push({area,window,v:vehicle(['Car','Bike','Truck'][i%3],x,level.site.ground(x,z),z,i*.052)})
 }
}
const choose=(window,v)=>window.vehicleAt?.(v)||window.at(v)
const output=new Uint8Array(sample.length)
let candidates=0,checks=0
// Count work in a separate pass, keeping timers free of counter overhead.
for(const {window,v} of sample){
 const list=choose(window,v)
 candidates+=list.length
 for(const b of list){checks++;if(overlaps(v,b))break}
}
const start=performance.now()
for(let i=0;i<sample.length;i++){
 const {window,v}=sample[i]
 output[i]=+choose(window,v).some(b=>overlaps(v,b))
}
const elapsed=performance.now()-start
assert.ok(output.some(Boolean)&&output.some(x=>!x))
console.log(JSON.stringify({queries:sample.length,candidates,checks,blocked:output.reduce((a,b)=>a+b,0),
 elapsedMs:elapsed,digest:createHash('sha256').update(output).digest('hex')}))
