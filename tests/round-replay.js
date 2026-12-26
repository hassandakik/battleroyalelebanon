// Supply a local copy of the reference round module as an .mjs file.
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {match} from '../src/round.js'
const {match:reference}=await import(pathToFileURL(process.argv[2]).href)
const ids=Array.from({length:100},(_,i)=>'p'+i)
const runs=[[],[]]
const measure=(index,seed)=>{
  const options={ids,count:100,mode:'FFA',seed}
  const start=performance.now()
  const result=(index?match:reference)(options)
  runs[index].push(performance.now()-start)
  return result.state
}
for(let seed=1;seed<=120;seed++){
  const a=measure(seed%2,seed),b=measure(1-seed%2,seed)
  assert.deepEqual(a,b)
}
for(const times of runs){
  times.sort((a,b)=>a-b)
  console.log('100-player spawn ms',{median:times[60],p95:times[114],max:times[119]})
}
let rounds=0,ticks=0
for(const mode of ['Royale','TDM','FFA'])for(let size=1;size<=5;size++)
 for(let skill=0;skill<3;skill++)for(let seed=1;seed<=4;seed++){
   const options={mode,size,skill,seed,count:10}
   const a=reference(options),b=match(options)
   do{
     a.step();b.step()
     assert.deepEqual(b.state,a.state)
     ticks++
   }while(a.state.winner===null&&a.state.t<2400)
   assert.notEqual(a.state.winner,null)
   rounds++
 }
console.log({rounds,ticks})
