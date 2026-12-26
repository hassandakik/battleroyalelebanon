// Original Lebanese Arabic captions. Only use a local Lebanese voice if the
// device has one. Never send speech text to a remote synthesis provider.
export function callouts(choice,caption,status,speech=globalThis.speechSynthesis,volume={value:65}){
 let previous,until=0,spoken=false
 const available=()=>speech?.getVoices().find(v=>v.localService&&/^ar[-_]LB$/i.test(v.lang))
 function hint(){
   status.textContent=choice.value==='voice'&&!available()?'No local Lebanese voice · captions only':''
 }
 function clear(){
   if(spoken)speech.cancel()
   caption.textContent='';previous=null;spoken=false;until=0
 }
 volume.oninput=()=>{if(!+volume.value&&spoken){speech.cancel();spoken=false}}
 choice.onchange=()=>{clear();hint()}
 speech?.addEventListener('voiceschanged',hint)
 function update(s,p){
   if(choice.value==='off')return
   const outside=s.mode==='Royale'&&!p.y&&Math.hypot(p.x,p.z)>s.radius
   const now={outside,reload:p.reload,gliding:p.chute,hp:p.hp}
   if(s.t>=until)caption.textContent=''
   const line=!p.hp?'':outside&&!previous?.outside?'إرجع عالدائرة!':
     p.chute&&!previous?.gliding?'وجّه المظلّة!':
     p.hp<=30&&previous?.hp>30?'دير بالك ع حالك!':
     p.reload&&!previous?.reload?'عم عبّي!':''
   previous=now
   if(!line||s.t<until&&!outside)return
   until=s.t+32;caption.textContent=line
   const voice=choice.value==='voice'&&available()
   if(!voice||!+volume.value)return
   try{
     if(spoken)speech.cancel()
     const msg=new SpeechSynthesisUtterance(line)
     msg.voice=voice;msg.lang=voice.lang;msg.volume=+volume.value/100
     speech.speak(msg);spoken=true
   }catch{status.textContent='Voice unavailable · captions only'}
 }
 return {update,clear}
}
