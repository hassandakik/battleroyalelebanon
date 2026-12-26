// No discovery servers, external relay, recording or automatic microphone access.
export function voice(send,status){
 const peers=new Map()
 let stream=null,generation=0
 function close(id){
   const item=peers.get(id)
   if(!item)return
   item.pc.close();item.audio.srcObject=null;peers.delete(id)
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
   peers.set(id,{pc,audio})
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
   return pc
 }
 async function update(me,roster,messages){
   if(!stream)return
   const valid=id=>id!==me&&roster.some(q=>q.id===id&&q.voice&&!q.muted&&!q.blocked)
   for(const id of peers.keys())if(!valid(id))close(id)
   for(const {from,kind,sdp,type} of messages){
     if(type!=='voice'||!valid(from)||!stream)continue
     try{
       if(kind==='offer'&&from<me){
         close(from)
         const pc=peer(from)
         await pc.setRemoteDescription({type:kind,sdp})
         await pc.setLocalDescription(await pc.createAnswer())
       }else if(kind==='answer'&&peers.has(from))await peers.get(from).pc.setRemoteDescription({type:kind,sdp})
     }catch{close(from);status('Could not connect to '+from)}
   }
   for(const {id} of roster){
     if(!stream||!valid(id)||id<me||peers.has(id))continue
     try{
       const pc=peer(id)
       await pc.setLocalDescription(await pc.createOffer())
     }catch{close(id);status('Local audio link failed')}
   }
 }
 return {start,stop,update,close}
}
