// Isolated residency candidate selection, not a match clock or hardware test.
// Run against the exact parent and candidate; ordered selection must agree.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {terrain} from '../server/district-game.js'
const sample=[]
for(const area of [0,1,100,200,208,212]){
 const {level}=terrain(area)
 for(let i=0;i<20000;i++){
   const scale=i%2?220:area>=100?960:220
   const p={x:Math.sin(i*1.193+area)*scale,z:Math.cos(i*.717+area)*scale}
   sample.push({window:level.solidWindow,p})
 }
}
const near=(p,b)=>Math.abs(p.x-b[0])<120+b[3]/2&&Math.abs(p.z-b[2])<120+b[5]/2
let candidates=0,selected=0
const digest=createHash('sha256')
for(const {window,p} of sample){
 const list=window.at(p),hits=list.filter(b=>near(p,b))
 candidates+=list.length;selected+=hits.length
 digest.update(hits.map(b=>window.order.get(b)).join(',')+';')
}
const times=[]
for(let n=0;n<5;n++){
 let count=0
 const start=performance.now()
 for(const {window,p} of sample)count+=window.at(p).filter(b=>near(p,b)).length
 times.push(performance.now()-start)
 assert.equal(count,selected)
}
console.log(JSON.stringify({queries:sample.length,candidates,selected,times,digest:digest.digest('hex')}))
