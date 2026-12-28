// No discovery servers, external relay, recording or automatic microphone access.
export function voice(send,status){
 const peers=new Map()
 let stream=null,generation=0
 function close(id){
   const item=peers.get(id)
   if(!item)return
   item.pc.close();item.audio.srcObject=null;peers.delete(id);item.drop()
 }
 function stop(){
   generation++
   for(const id of peers.keys())close(id)
   stream?.getTracks().forEach(track=>track.stop())
   stream=null;status('Microphone off')
 }
 async function start(){
   const ticket=++generation
   try{
     const next=await navigator.mediaDevices.getUserMedia({audio:true,video:false})
     if(ticket!==generation){next.getTracks().forEach(t=>t.stop());return false}
     stream=next;status('Microphone active · local room')
     return true
   }catch{status('Microphone unavailable or permission declined');return false}
 }
 function peer(id){
   const pc=new RTCPeerConnection({iceServers:[]}),audio=new Audio()
   // Work on a closed connection never settles. Let close() release it, or
   // the awaiting room loop would stop polling for good.
   let drop
   const gone=new Promise((_,reject)=>drop=reject)
   gone.catch(()=>{})
   peers.set(id,{pc,audio,drop,wait:work=>Promise.race([work,gone])})
   stream.getAudioTracks().forEach(t=>pc.addTrack(t,stream))
   pc.ontrack=e=>{
     audio.srcObject=e.streams[0]
     audio.play().catch(()=>status('Playback blocked · enable audio in browser'))
   }
   pc.onicecandidate=e=>{
     if(!e.candidate&&peers.get(id)?.pc===pc){
       const {type,sdp}=pc.localDescription
       send('voice',{id,kind:type,sdp})
     }
   }
 }
 async function update(me,roster,messages){
   if(!stream)return
   const valid=id=>id!==me&&roster.some(q=>q.id===id&&q.voice&&!q.muted&&!q.blocked)
   for(const id of peers.keys())if(!valid(id))close(id)
   for(const {from,kind,sdp,type} of messages){
     if(type!=='voice'||!valid(from)||!stream)continue
     let item
     try{
       if(kind==='offer'&&from<me){
         close(from);peer(from)
         item=peers.get(from)
         await item.wait(item.pc.setRemoteDescription({type:kind,sdp}))
         await item.wait(item.pc.setLocalDescription(await item.wait(item.pc.createAnswer())))
       }else if(kind==='answer'&&(item=peers.get(from)))await item.wait(item.pc.setRemoteDescription({type:kind,sdp}))
     }catch{if(!item||peers.get(from)===item){close(from);status('Could not connect to '+from)}}
   }
   for(const {id} of roster){
     if(!stream||!valid(id)||id<me||peers.has(id))continue
     let item
     try{
       peer(id)
       item=peers.get(id)
       await item.wait(item.pc.setLocalDescription(await item.wait(item.pc.createOffer())))
     }catch{if(!item||peers.get(id)===item){close(id);status('Local audio link failed')}}
   }
 }
 return {start,stop,update,close}
}
