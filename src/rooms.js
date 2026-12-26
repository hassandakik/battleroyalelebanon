import {login,profileUI} from './identity.js'
import {voice} from './voice.js'
import {unpack} from './wire.js'
const $=id=>document.getElementById(id)
const show=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
export function rooms(settings,command,receive,disconnected,signal){
 let key,id,code,roundId,seq=0,version='',roster=[],busy=false,last=0,round=null
 const pending=[],profile=profileUI()
 let signed=false,connectionEpoch=0,closed=false
 const mic=voice(send,s=>show('voiceState',s))
 const prefs=()=>({text:$('chatOpt').checked,pings:$('pingOpt').checked,voice:$('voiceOpt').checked})
 const reset=()=>{
   mic.stop();delete $('roomError').dataset.offline;code=null;roundId=null;round=null;roster=[];version='';pending.length=0
   for(const field of ['voiceOpt','chatOpt','pingOpt'])$(field).checked=false
   $('log').replaceChildren();$('words').value='';$('chatBox').hidden=true
   $('members').hidden=true;$('createOptions').hidden=false;$('backBattle').hidden=false
   $('signal').hidden=true;show('reports','');show('roomError','')
 }
 async function post(data){
   const r=await fetch('/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(3000)})
   const result=await r.json()
   if(result.error)throw Error(result.error)
   return result
 }
 function send(op,data={}){
   if(closed)return
   if(pending.length<40)pending.push({op,...data})
   pump()
 }
 function draw(r){
   // Audio negotiation updates voice flags while a roster button can be
   // under the pointer. Keep existing controls mounted in that case.
   const next=JSON.stringify([r.host,roster.map(({voice,...row})=>row),r.reports])
   if(next===version)return
   version=next
   $('roster').replaceChildren()
   show('who','You are '+id+' · Host '+r.host+' · '+roster.length+' connected')
   for(const m of roster){
     if(m.id===id)continue
     const row=document.createElement('div')
     row.textContent=m.id+(m.blocked?' · blocked':m.friend?' · friend':'')
     function button(title,op){
       const b=document.createElement('button')
       b.textContent=title
       b.onclick=()=>{
         if(op==='mute'||op==='block'){mic.close(m.id);$('log').replaceChildren()}
         send(op,{id:m.id,body:op==='report'?$('reportReason').value:undefined})
       }
       row.append(b)
     }
     if(!m.blocked){
       if(!m.friend)button(m.ask?'Accept friend':'Add friend','friend')
       if(!m.muted)button('Mute','mute')
       button('Block','block')
     }
     button('Report','report')
     if(id===r.host)button('Remove','remove')
     $('roster').append(row)
   }
   show('reports',(r.reports||[]).map(m=>m.from+' reported '+m.id+' · '+m.reason).join(' / '))
 }
 function interrupted(){
   if(!code||$('roomError').dataset.offline)return
   connectionEpoch++
   $('roomError').dataset.offline='yes'
   show('roomError','Connection interrupted · retrying')
   silence()
 }
 // An offline event can arrive between polls, including during a long
 // render. Stop microphone capture immediately. Only a fresh room reply
 // can confirm recovery, never the browser's online hint by itself.
 addEventListener('offline',interrupted)
 addEventListener('online',()=>{if(code)pump()})
 async function pump(){
   if(closed||busy||!pending.length&&!code)return
   busy=true
   const epoch=connectionEpoch
   const item=pending.shift()||{op:'poll',round:roundId,seq:++seq,input:command(),roster:!$('panel').hidden||seq%10===0}
   try{
     if(!key){const hello=await post({op:'hello'});if(closed)return;key=hello.key;id=hello.id}
     const request=data=>post({...data,key})
     if(item.op==='identify'||item.op==='guest'){
       const data=item.op==='identify'?await login(request):await request(item)
       signed=!!data.self
       profile(data);show('roomError','')
       return
     }
     const r=await request(item)
     if(closed)return
     if(item.op!=='poll')show('roomError','')
     if(!r.code){
       if(code){
         reset();disconnected()
         if(signed)profile(await request({op:'profile'}))
       }
       return
     }
     code=r.code
     if(r.creditError)show('roomError','Result could not be saved')
     if(r.roster)roster=r.roster
     $('members').hidden=false;$('createOptions').hidden=true;$('backBattle').hidden=true
     show('roomCode',r.mode+' · '+(r.public?'Public queue':'Invite '+code))
     $('party').hidden=r.public||r.host!==id||!!r.game||roster.length>r.size||r.mode==='FFA'
     $('launch').hidden=r.host!==id||r.game?.winner===null
     $('continue').hidden=r.game?.winner!==null
     if(r.roster)draw(r)
     await mic.update(id,roster,r.messages)
     if(closed)return
     for(const m of r.messages){
       if(m.type==='text'&&prefs().text){
         const line=document.createElement('div')
         line.textContent=m.from+' · '+m.body
         $('log').append(line)
         if($('log').children.length>25)$('log').firstChild.remove()
         $('log').scrollTop=$('log').scrollHeight
       }
       if(m.type==='pings'&&prefs().pings)signal(m)
     }
     if(r.game){
       const state=unpack(r.game)
       const fresh=roundId!==r.round||!round||state.t<round.t||round.winner!==null&&state.winner===null
       roundId=r.round;round=state;receive(state,id,fresh)
     }
     if(epoch===connectionEpoch&&$('roomError').dataset.offline){
       delete $('roomError').dataset.offline;show('roomError','Reconnected')
     }
     if(epoch===connectionEpoch)last=performance.now()
   }catch(error){
     if(closed)return
     if(!$('roomError').dataset.offline)show('roomError',error.message)
     if(code&&performance.now()-last>3000)interrupted()
     if(error.message==='Profile suspended'||error.message==='Session expired'||code&&performance.now()-last>30000){
       reset();key=null;signed=false;profile(null);disconnected();show('roomError',error.message==='Profile suspended'?error.message:'Connection lost · rejoin the room')
     }
   }finally{busy=false;if(pending.length)pump()}
 }
 const timer=setInterval(pump,100)
 $('signIn').onclick=()=>send('identify')
 $('signOut').onclick=()=>send('guest')
 $('private').onclick=()=>send('create',settings())
 $('queue').onclick=()=>send('queue',settings())
 $('join').onclick=()=>send('join',{code:$('invite').value.trim(),party:true})
 $('leaveRoom').onclick=()=>{mic.stop();send('leave')}
 $('party').onclick=()=>send('party')
 $('launch').onclick=()=>send('start')
 $('send').onsubmit=e=>{e.preventDefault();send('text',{body:$('words').value});$('words').value=''}
 $('signal').onclick=()=>send('pings')
 $('voiceOpt').onchange=async()=>{
   if($('voiceOpt').checked){
     if(!await mic.start())$('voiceOpt').checked=false
   }else mic.stop()
   send('prefs',prefs())
 }
 $('pingOpt').onchange=()=>{$('signal').hidden=!prefs().pings;send('prefs',prefs())}
 $('chatOpt').onchange=()=>{
   $('chatBox').hidden=!prefs().text
   if(!prefs().text)$('log').replaceChildren()
   send('prefs',prefs())
 }
 function silence(){
   mic.stop();$('voiceOpt').checked=false
   if(code)send('prefs',prefs())
 }
 addEventListener('pagehide',silence)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()})
 function shutdown(){
   if(closed)return
   closed=true
   clearInterval(timer)
   const leave=code&&key
   reset()
   if(leave)post({op:'leave',key}).catch(()=>{})
 }
 return {shutdown,connected:()=>!!code,live:()=>round?.winner===null}
}
