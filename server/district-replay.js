// Explicitly enabled by the local generated-traffic test harness only.
// Never include session keys, arbitrary packet properties or account data.
import {createHash} from 'node:crypto'
export const replayDigest=reports=>createHash('sha256').update(JSON.stringify(reports)).digest('hex')
export const replayLimits=Object.freeze({steps:1800,events:30000,commands:180000})
const numeric=n=>Number.isSafeInteger(n)?n:null
export function districtCapture(cfg,limits=replayLimits){
 const {ids,teams,size,area,seed,count=20,skill=1,transport=false,plant=false,bout='',minutes}=cfg
 if(!ids.every(id=>/^P[1-9][0-9]*$/.test(id)))throw Error('Replay capture requires generated player IDs')
 const config={ids,teams,size,area,seed,count,skill,...(transport?{transport}:{}),...(plant?{plant}:{}),...(bout?{bout,minutes}:{})}
 let events=[],eventCount=0,commandCount=0,steps=0,overflow=false
 const add=(event,commands=0)=>{
   if(overflow)return
   if(++eventCount>limits.events||(commandCount+=commands)>limits.commands){
     events=[];overflow=true;return
   }
   events.push(event)
 }
 return {
   start:reports=>({type:'start',version:1,config,digest:replayDigest(reports)}),
   receive(id,data){
     const index=ids.indexOf(id)
     if(index<0||overflow)return
     // Project only the fields the authoritative simulation consumes.
     const commands=data.commands.map(({n,a,b,y,f,k,d})=>({n,a,b,y,f,...(k?{k}:{}),...(d?{d}:{})}))
     add(['orders',index,{commands,view:numeric(data.view),loot:numeric(data.loot)}],commands.length)
   },
   release(id){const index=ids.indexOf(id);if(index>=0)add(['release',index])},
   // A late arrival in a match with respawns is not part of a recording: the capture ends there.
   admit(){events=[];overflow=true},
   step(t,reports){
     if(++steps>limits.steps)overflow=true
     if(overflow){events=[];return {type:'overflow'}}
     const record={type:'step',t,events,digest:replayDigest(reports)}
     events=[]
     return record
   }
 }
}
