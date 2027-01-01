const modes=['Royale','TDM','FFA','District','Control','Circuit','Relay','Sabotage']
export function blank(){
 return {xp:0,history:[],modes:Object.fromEntries(modes.map(mode=>[mode,{rounds:0,wins:0,kills:0,best:0}]))}
}
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<1e12
export function readRecord(data){
 if(!valid(data?.xp)||!Array.isArray(data.history)||data.history.length>5)return blank()
 // Records saved before district matches existed have no entry for them.
 if(data.modes)for(const mode of ['District','Control','Circuit','Relay','Sabotage']){
   if(!data.modes[mode])data={...data,modes:{...data.modes,[mode]:blank().modes[mode]}}
 }
 for(const mode of modes){
   const s=data.modes?.[mode]
   if(!s||![s.rounds,s.kills,s.best,s.wins].every(valid)||s.wins>s.rounds||s.best>s.kills)return blank()
 }
 for(const row of data.history){
   if(!modes.includes(row?.mode)||!valid(row.kills)||!valid(row.xp)||!['Win','Draw','Loss'].includes(row.result))return blank()
 }
 return data
}
export function credit(data,state){
 const p=state?.players?.find(q=>q.id==='You')
 if(!p||!valid(p.kills)||!modes.includes(state.mode)||!Number.isInteger(state.winner))return data
 const next=structuredClone(readRecord(data)),s=next.modes[state.mode]
 const win=state.winner===p.team,result=win?'Win':state.winner<0?'Draw':'Loss'
 const xp=20+10*p.kills+(win?40:0)
 s.rounds++;s.kills+=p.kills;s.best=Math.max(s.best,p.kills)
 if(win)s.wins++
 if(valid(state.place)&&state.place)s.place=Math.min(s.place||state.place,state.place)
 next.xp+=xp
 next.history.unshift({result,mode:state.mode,xp,kills:p.kills})
 next.history.length=Math.min(next.history.length,5)
 return next
}
// A single read/write transaction keeps two local tabs from losing results.
// No room input or competitive ranking uses this browser-owned record.
function database(){
 return new Promise((resolve,reject)=>{
   const req=indexedDB.open('brl-practice',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('records')
   req.onblocked=()=>reject(Error('Practice storage unavailable'))
   req.onerror=()=>reject(req.error)
   req.onsuccess=()=>resolve(req.result)
 })
}
export function journal(open=database){
 let data=blank(),temporary=false,queue=Promise.resolve(),conn
 const awarded=new WeakSet()
 function update(change){
   queue=queue.then(async()=>{
     if(!temporary)try{
       conn??=await open()
       await new Promise((resolve,reject)=>{
         const tx=conn.transaction('records',change?'readwrite':'readonly')
         const store=tx.objectStore('records'),req=store.get('local')
         let next
         tx.oncomplete=()=>{data=next;resolve()}
         tx.onabort=()=>reject(tx.error)
         req.onsuccess=()=>{
           next=readRecord(req.result)
           if(change){next=change(next);store.put(next,'local')}
         }
       })
       return data
     }catch{temporary=true}
     if(change)data=change(data)
     return data
   })
   return queue
 }
 return {
   read:()=>update(),reset:()=>update(blank),get temporary(){return temporary},
   finish(state){
     if(!state||state.winner===null||awarded.has(state))return queue
     awarded.add(state)
     return update(record=>credit(record,state))
   }
 }
}
export function practice(){
 const book=journal(),el=id=>document.getElementById(id)
 let confirmation=false
 function display(data){
   const mode=el('format').value,s=data.modes[mode]
   el('level').textContent='Level '+(1+Math.floor(data.xp/200))
   el('experience').textContent=data.xp%200+' / 200 XP'
   el('practiceBar').value=data.xp%200
   el('practiceStats').textContent=mode+' · '+s.rounds+' played · '+s.wins+' won · Best '+s.best
   el('storageNotice').textContent=book.temporary?'Session only · saving unavailable':'Local practice · this browser only'
   el('recent').replaceChildren(...data.history.map(r=>{
     const item=document.createElement('div')
     item.textContent=r.mode+' · '+r.result+' · '+r.kills+(r.kills===1?' kill':' kills')+' · +'+r.xp+' XP'
     return item
   }))
   el('erasePractice').hidden=!data.history.length
 }
 function disarm(){confirmation=false;el('erasePractice').textContent='Reset practice record'}
 function refresh(){disarm();book.read().then(display)}
 el('erasePractice').onclick=()=>{
   if(!confirmation){confirmation=true;el('erasePractice').textContent='Confirm reset of all practice modes';return}
   disarm();book.reset().then(display)
 }
 el('practiceDetails').ontoggle=disarm
 el('format').addEventListener('change',refresh)
 return {refresh,finish:state=>book.finish(state).then(display)}
}
