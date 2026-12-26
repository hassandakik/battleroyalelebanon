// Reproduce the measured long stall on an isolated loopback host.
import {local} from '../server/local.js'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const intervals=[]
const server=local(0,ms=>{
 intervals.push(ms)
 if(intervals.length===10)Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,277)
})
try{
 await sleep(3500)
 const elapsed=intervals.reduce((sum,dt)=>sum+dt,0)
 const drift=elapsed-intervals.length*50
 console.log({steps:intervals.length,max:Math.max(...intervals),drift})
 assert.ok(intervals.length>=68&&Math.max(...intervals)>=277)
 assert.ok(Math.abs(drift)<50)
}finally{server.close()}
