import test from 'node:test'
import assert from 'node:assert/strict'
import {field} from '../src/field.js'
function oracle(shut,span){
 const seen=new Set(),groups=[]
 for(let k=0;k<span*span;k++){
   if(shut[k]||seen.has(k))continue
   const q=[k],list=[]
   seen.add(k)
   while(q.length){
     const a=q.pop(),x=a%span,z=Math.floor(a/span)
     list.push(a)
     for(const [i,j] of [[x+1,z],[x-1,z],[x,z+1],[x,z-1]]){
       if(i<0||i>=span||j<0||j>=span)continue
       const n=i+j*span
       if(!shut[n]&&!seen.has(n)){seen.add(n);q.push(n)}
     }
   }
   groups.push(list.sort((a,b)=>a-b))
 }
 return groups.reduce((a,b)=>b.length>a.length?b:a,[])
}
test('bounded flood queue and lane checks match independent connected-component oracle',()=>{
 let seed=71
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(const span of [4,8,12,24,40]){
   const half=span*1.5
   for(let n=0;n<30;n++){
     const blocked=Array.from({length:span*span},(_,k)=>n===0?+(k%span===span/2||k%span===span/2-1):+(random()<.12+n*.014))
     const inside=(x,z)=>!blocked[Math.floor((x+half)/3)+Math.floor((z+half)/3)*span]
     const g=field(()=>0,[],100,{half,size:3,home:false,inside}),open=oracle(blocked,span),valid=new Set(open)
     assert.deepEqual(g.open,open)
     const lanes=open.filter(k=>{
       const x=k%span,z=Math.floor(k/span)
       for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)
         if(x+i<0||z+j<0||x+i>=span||z+j>=span||!valid.has(k+i+j*span))return false
       return true
     })
     assert.deepEqual(g.lanes,lanes)
   }
 }
})
