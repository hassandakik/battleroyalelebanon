import {expand} from './south-stream.js'
import {restoreTokens} from './south-tokens.js'

const button=document.getElementById('start')
async function launch(){
 const node=document.getElementById('engine')
 const streams=node.textContent.split('.')
 const manifest=JSON.parse(node.dataset.parts)
 node.remove()
 if(streams.length!==3)throw Error()
 let last=0
 const parts=[]
 for(let i=0;i<3;i++){
   parts.push(await expand(streams[i],manifest[i],async({progress})=>{
     if(performance.now()-last<10)return
     button.textContent='Loading engine… '+Math.floor((i+progress)*100/3)+'%'
     if(globalThis.scheduler?.yield)await scheduler.yield()
     else await new Promise(resolve=>setTimeout(resolve,0))
     last=performance.now()
   }))
   streams[i]=''
 }
 const url=URL.createObjectURL(new Blob([restoreTokens(parts.pop())],{type:'text/javascript'}))
 try{
   const game=await import(url)
   await game.default(...parts)
 }finally{URL.revokeObjectURL(url)}
}
launch().catch(()=>{
 button.textContent='Reload'
 button.disabled=false
 button.onclick=()=>location.reload()
 document.getElementById('hint').textContent='South Lebanon engine unavailable. Retry or open rooftop training.'
 const course=document.getElementById('course')
 course.hidden=false
 course.onclick=()=>location.href='Lebanon-Training.html'
})
