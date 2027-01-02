import {timeout} from './recovery.js'
import {login,profileUI,rememberProfile,wantsProfile} from './identity.js'
import {voice} from './voice.js'
import {unpack} from './wire.js'
import {placeOf} from './region.js'
import {address} from './atlas.js'
import {entry,enterKey,modeName} from './server-list.js'
const $=id=>document.getElementById(id)
const show=(id,text)=>{if($(id).textContent!==text)$(id).textContent=text}
function redirect(area,session){
 sessionStorage.setItem('brl.room.1',JSON.stringify(session))
 location.assign(address(area))
}
// mission carries district matches: {area,outgoing,receive,move}.
export function rooms(settings,command,receive,disconnected,signal,mission=null,connection=()=>{}){
 let key,id,code,roundId,seq=0,version='',roster=[],busy=false,last=0,round=null
 const pending=[],paintProfile=profileUI()
 // The profile as before, with the ranked standing the room server keeps.
 function profile(data){
   paintProfile(data)
   const ranked=data?.ranked
   $('rankLine').hidden=!ranked
   if(ranked)show('rankLine','Ranked · '+ranked.tier+(ranked.games?' · '+ranked.rating+' · '+ranked.games+' played':' · play a ranked match to be placed'))
 }
 let over,tick=0,loading=false,signed=false,connectionEpoch=0,closed=false
 const mic=voice(send,s=>show('voiceState',s))
 const prefs=()=>({text:$('chatOpt').checked,pings:$('pingOpt').checked,voice:$('voiceOpt').checked})
 const reset=()=>{
   mic.stop();delete $('roomError').dataset.offline;code=null;roundId=null;round=null;tick=0;loading=false;over=undefined;roster=[];version='';pending.length=0
   for(const field of ['voiceOpt','chatOpt','pingOpt'])$(field).checked=false
   $('log').replaceChildren();$('words').value='';$('chatBox').hidden=true
   $('members').hidden=true;$('listRow').hidden=$('rankNote').hidden=true;$('listRoom').checked=false;$('createOptions').hidden=false;$('backBattle').hidden=false;$('queueWait').hidden=true
   $('signal').hidden=true;show('reports','');show('roomError','')
 }
 async function post(data,attempt=0){
   let result
   try{
     const r=await fetch('/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:timeout(3000)})
     result=await r.json()
   }catch(error){
     // After changing districts the first poll has no local room code yet.
     // Normal polling cannot restart until it succeeds. Never replay actions.
     if(closed||code||data.op!=='poll'||attempt>=2||
       !['AbortError','TimeoutError','TypeError'].includes(error.name))throw error
     show('roomError','Reconnecting…')
     await new Promise(done=>setTimeout(done,300*(attempt+1)))
     if(closed||pending.length||data.key!==key)throw error
     return post(data,attempt+1)
   }
   if(result.error)throw Error(result.error)
   if(attempt&&!closed)show('roomError','')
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
       if(m.friend)button('Remove friend','unfriend');else button(m.ask?'Accept friend':'Add friend','friend')
       if(!m.muted)button('Mute','mute')
       button('Block','block')
     }
     button('Report','report')
     if(id===r.host)button('Remove','remove')
     $('roster').append(row)
   }
   show('reports',(r.reports||[]).map(m=>m.from+' reported '+m.id+' · '+m.reason).join(' / '))
 }
 function recovered(epoch){
   if(epoch===connectionEpoch&&$('roomError').dataset.offline){
     delete $('roomError').dataset.offline;connection(false);show('roomError','Reconnected')
   }
 }
 function interrupted(){
   if(!code||$('roomError').dataset.offline)return
   connectionEpoch++
   $('roomError').dataset.offline='yes'
   show('roomError','Connection interrupted · retrying')
   connection(true);silence()
 }
 // An offline event can arrive between polls, including during a long
 // render. Stop microphone capture immediately. Only a fresh room reply
 // can confirm recovery, never the browser's online hint by itself.
 addEventListener('offline',interrupted)
 addEventListener('online',()=>{if(code)pump()})
 async function messages(r){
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
 }
 async function handle(r,op,request){
   if(closed)return false
   // A reordered poll can still carry chat or voice messages delivered only
   // once. Keep them without restoring a stale lobby or simulation.
   if(mission&&r.code===code&&(r.tick<tick||r.round===roundId&&(r.loading||loading))){
     if(r.round===roundId)await messages(r)
     return true
   }
   if(op!=='poll')show('roomError','')
   if(!r.code){
     if(code){
       reset();disconnected()
       if(signed)profile(await request({op:'profile'}))
     }
     return
   }
   if(mission?r.mode!=='District'||r.area!==mission.area:r.mode==='District'){
     closed=true;clearInterval(timer);clearInterval(rapid)
     ;(mission?.move||redirect)(r.mode==='District'?r.area:-1,{key,id});return
   }
   code=r.code
   signed=!!r.signed
   if(r.creditError)show('roomError','Result could not be saved')
   if(r.roster)roster=r.roster
   $('members').hidden=false;$('createOptions').hidden=true;$('backBattle').hidden=true
   show('roomCode',(r.mode==='District'?placeOf(r.area).name+(r.plant?' · Sabotage 3D':r.bout?' · '+modeName(r)+' · '+r.minutes+' min':''):r.mode)+' · '+(r.ladder?'Ranked queue':r.public?'Public queue':'Invite '+code))
   // The room server decides whether a match counts and what it changed.
   $('rankNote').hidden=!r.ladder||!(r.rank||r.duty||r.loading)
   if(r.ladder)show('rankNote',r.rank?'Ranked result · squad placed '+r.rank.place+' of '+r.rank.squads+' · '+(r.rank.change<0?'−'+-r.rank.change:'+'+r.rank.change)+' · now '+r.rank.rating+' '+r.rank.tier:
     r.rated?'Ranked match · leaving counts as your squad going out':'This match is not ranked')
   $('queueWait').hidden=!r.waiting
   // Only the host of an invite room can put it in the server list.
   $('listRow').hidden=r.public||r.host!==id
   if(!pending.some(item=>item.op==='listing'))$('listRoom').checked=!!r.listed
   if(r.waiting)show('queueWait',r.waiting.need?'Waiting for '+r.waiting.need+' more player'+(r.waiting.need===1?'':'s'):r.waiting.busy?'Waiting for a free district server':r.waiting.seconds?'Starting in '+r.waiting.seconds+'s':'Preparing match…')
   const duel=r.game||r.duty
   over=duel?duel.winner:r.loading?null:undefined
   $('party').hidden=r.public||r.host!==id||!!duel||roster.length>r.size||r.mode==='FFA'
   $('launch').hidden=r.host!==id||over===null
   $('continue').hidden=over!==null||!!r.loading||!!r.duty?.place
   if(mission){
     tick=r.tick;loading=!!r.loading
     show('headline',loading?'Preparing the district…':$('headline').textContent==='Preparing the district…'?'Match continues':$('headline').textContent)
   }
   if(r.roster)draw(r)
   if(r.duty){
     roundId=r.round;mission.receive(r.duty,id,r.round)
   }
   await messages(r)
   if(closed)return
   if(r.game){
     const state=unpack(r.game)
     state.replay=r.clip||(roundId===r.round?round?.replay:null)
     const fresh=roundId!==r.round||!round||state.t<round.t||round.winner!==null&&state.winner===null
     roundId=r.round;round=state;receive(state,id,fresh)
   }
   return true
 }
 // District play needs 20 updates a second, also when a reply takes longer.
 let flying=0
 async function volley(){
   if(closed||!code||!key||over!==null||flying>=4)return
   flying++
   const epoch=connectionEpoch,room=code,match=roundId
   try{
     const request=data=>post({...data,key})
     const r=await request({op:'poll',round:roundId,duty:mission.outgoing(),roster:!$('panel').hidden&&++seq%10===0})
     // A leave or rematch can complete before an older poll returns.
     if(room!==code||match!==roundId&&r.round!==roundId)return
     await handle(r,'poll',request)
     if(epoch===connectionEpoch){last=performance.now();recovered(epoch)}
   }catch{
     if(!closed&&performance.now()-last>3000)interrupted()
   }finally{flying--}
 }
 async function pump(){
   if(closed||busy||!pending.length&&(!code||mission&&over===null&&performance.now()-last<1500))return
   busy=true
   const epoch=connectionEpoch
   const item=pending.shift()||{op:'poll',round:roundId,seenReplay:round?.replay?roundId:undefined,seq:++seq,input:command()||undefined,duty:mission?.outgoing(),roster:!$('panel').hidden||seq%10===0}
   try{
     if(!key){const hello=await post({op:'hello'});if(closed)return;key=hello.key;id=hello.id}
     const request=data=>post({...data,key})
     if(['identify','guest','equip','profile'].includes(item.op)){
       const data=item.op==='identify'?await login(request):await request(item)
       signed=!!data.self;rememberProfile(signed)
       profile(data);show('roomError','')
       return
     }
     if(!await handle(await request(item),item.op,request))return
     recovered(epoch)
     if(epoch===connectionEpoch)last=performance.now()
   }catch(error){
     if(closed)return
     if(!$('roomError').dataset.offline)show('roomError',error.message)
     if(code&&performance.now()-last>3000)interrupted()
     if(error.message==='Profile suspended'||error.message==='Session expired'||code&&performance.now()-last>30000){
       reset();key=null;signed=false;rememberProfile(false);profile(null);disconnected();show('roomError',error.message==='Profile suspended'?error.message:'Connection lost · rejoin the room')
     }
   }finally{busy=false;if(pending.length)pump()}
 }
 const timer=setInterval(pump,100),rapid=mission&&setInterval(volley,50)
 try{if(wantsProfile()&&!sessionStorage.getItem('brl.room.1'))send('identify')}catch{}
 // A room picked in the lobby's server list: enter it once, on this map only.
 try{
   const chosen=entry(sessionStorage.getItem(enterKey),mission?mission.area:-1)
   sessionStorage.removeItem(enterKey)
   if(chosen&&!sessionStorage.getItem('brl.room.1'))send(chosen.op,chosen.data)
 }catch{}
 $('signIn').onclick=()=>send('identify')
 $('signOut').onclick=()=>send('guest')
 $('passOutfit').onchange=()=>send('equip',{outfit:$('passOutfit').value})
 $('accounts').ontoggle=()=>{if(signed&&!code&&$('accounts').open)send('profile')}
 $('private').onclick=()=>send('create',settings())
 $('queue').onclick=()=>send('queue',settings())
 if(!mission)$('joinLive').onclick=()=>send('live',settings())
 if(mission)$('featuredQueue').onclick=()=>send('queue',{...settings(),featured:true})
 if(mission)$('rankedQueue').onclick=()=>send('queue',{...settings(),ladder:true})
 $('join').onclick=()=>send('join',{code:$('invite').value.trim(),party:true,transport:true,plant:true,bout:true})
 $('leaveRoom').onclick=()=>{mic.stop();send('leave')}
 $('party').onclick=()=>send('party')
 $('listRoom').onchange=()=>send('listing',{listed:$('listRoom').checked})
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
   clearInterval(timer);clearInterval(rapid)
   const leave=code&&key
   reset()
   if(leave)post({op:'leave',key}).catch(()=>{})
 }
 return {shutdown,connected:()=>!!code,offline:()=>!!$('roomError').dataset.offline,live:()=>over===null,ping:data=>send('pings',data),resume(s){key=s.key;id=s.id;send('poll')}}
}
