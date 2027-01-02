// The lobby's online extras. A page sent by a room server asks for this file
// after its first screen; the hosted static site never does, so nothing
// here can run there.
import {listed,listRow,rowText,enterKey} from './server-list.js'
import {areaScope} from './lobby-routes.js'
import {login} from './identity.js'
const $=id=>document.getElementById(id)
function make(tag,props={},...children){
 const node=Object.assign(document.createElement(tag),props)
 node.append(...children)
 return node
}
// request is the lobby's own session; reset drops it once it has expired.
export default function install(request,reset){
 async function ask(data){
   try{return await request(data)}catch(error){
     if(error.message!=='Session expired')throw error
     reset()
     return request(data)
   }
 }
 document.head.append(make('style',{textContent:'#serverList button,#rankCard .section-heading button{width:auto;margin:0;flex:none}#listRows{list-style:none;padding:0;margin:0;font-size:14px}'+
   '#listRows li{display:flex;align-items:center;justify-content:space-between;gap:12px;border-top:1px solid var(--line);padding:9px 0}#listRows span{min-width:0;overflow-wrap:anywhere}'}))
 const rows=make('ul',{id:'listRows'}),status=make('p',{id:'listStatus',className:'hint'}),refresh=make('button',{id:'listRefresh',type:'button',textContent:'Refresh'})
 status.setAttribute('role','status');rows.setAttribute('aria-label','Rooms you can join')
 const card=make('section',{id:'serverList',className:'card'},make('div',{className:'section-heading'},make('h2',{textContent:'Server list'}),refresh),status,rows)
 document.querySelector('.deployment').after(card)
 const place=area=>[...$('area').options].find(o=>o.value===String(area??-1))?.textContent||'Lebanon'
 const pick=(id,value)=>{$(id).value=String(value);$(id).dispatchEvent(new Event('change'))}
 // Set the lobby's own choices to the room's, leave a one-time note for the
 // game page and go through the lobby's normal way in.
 let chosen=false
 function enter(row){
   const note=listRow(row)
   if(!note)return
   pick('area',note.mode==='District'?note.area:-1)
   if(note.mode==='District')$('botSkill').selectedIndex=note.skill
   else pick('gameMode',note.mode)
   if(note.size<=4)pick('team',note.size)
   try{sessionStorage.setItem(enterKey,JSON.stringify(note))}catch{status.textContent='Joining from the list needs session storage.';return}
   chosen=true
   if(note.kind==='room'){$('inviteCode').value=note.code;$('enterCode').click()}
   else $('matchmaking').click()
   chosen=false
 }
 // Any other way out of the lobby must not carry an old choice along.
 for(const id of ['offline','matchmaking','enterCode','exploreMap','training'])$(id).addEventListener('click',()=>{
   if(!chosen)try{sessionStorage.removeItem(enterKey)}catch{}
 },true)
 let loading=false,people=0
 function paint(list){
   rows.replaceChildren(...list.map(row=>{
     const join=make('button',{type:'button',textContent:row.open?'Join':row.state==='lobby'?'Full':'In progress',disabled:!row.open})
     const text=rowText(row,place(row.area))
     join.setAttribute('aria-label',(row.open?'Join ':'Cannot join ')+text)
     join.onclick=()=>enter(row)
     return make('li',{},make('span',{textContent:text}),join)
   }))
 }
 async function load(manual){
   if(loading)return
   loading=true;refresh.disabled=true
   try{
     const reply=await ask({op:'list'}),list=(Array.isArray(reply.rooms)?reply.rooms:[]).map(listed).filter(Boolean).slice(0,30)
     paint(list)
     status.textContent=list.length?list.length+(reply.more?' of the busiest rooms':list.length===1?' room':' rooms')+' · queues and rooms whose host listed them':
       'No open rooms right now. Choose Online rooms to start one.'
   }catch(error){
     if(manual||rows.children.length)status.textContent=error.message==='Slow down'?'Wait a second before refreshing again.':'The server list is unavailable.'
   }finally{loading=false;refresh.disabled=false}
 }
 refresh.onclick=()=>load(true)
 // Ask only while someone is in a room: an idle lobby holds no session.
 async function watch(){
   if(document.hidden)return
   try{
     const reply=await fetch('/lobby-status',{cache:'no-store'})
     const state=reply.ok?await reply.json():null
     people=Number.isInteger(state?.players)?state.players:0
     offerGoogle(state?.google)
   }catch{people=0}
   if(people)load(false)
   else{paint([]);status.textContent='Nobody is in a room right now. Choose Online rooms to start one.'}
 }
 status.textContent='Checking rooms…'
 watch();setInterval(watch,15000)
 document.addEventListener('visibilitychange',watch)

 // Ranked play: the standing the room server keeps for the signed-in profile,
 // the way into the ranked queue and this season's leaderboard.
 const rankName=make('h3',{id:'rankName'}),rankDetail=make('p',{id:'rankDetail'}),rankFind=make('button',{id:'rankFind',type:'button',className:'primary',textContent:'Find ranked match',disabled:true})
 const rankNote=make('p',{id:'rankNote',className:'hint'}),rankTop=make('ol',{id:'rankTop'}),rankSelf=make('p',{id:'rankSelf',className:'hint'})
 const board=make('details',{id:'rankBoard'},make('summary',{textContent:'Season leaderboard'}),rankTop,rankSelf)
 rankNote.setAttribute('role','status')
 const rules=make('p',{className:'hint',textContent:'Battle royale on a district, South or All Lebanon map with Regular bots. A match counts when three squads each hold a signed-in profile. Your squad’s finishing place, with a small share for up to five eliminations, is compared with what its average rating promised against the other squads; every bot counts as 900. Leaving a running match counts as your squad going out, and a match the server could not finish changes nothing.'})
 document.querySelector('aside .card').after(make('section',{id:'rankCard',className:'card'},make('h2',{textContent:'Ranked play'}),rankName,rankDetail,rankFind,rankNote,board,rules))
 const signedNumber=n=>n<0?'−'+-n:'+'+n,date=time=>new Date(time).toISOString().slice(0,10)
 let signed=false
 function standing(data){
   const r=data?.ranked
   signed=!!(data?.self&&r)
   rankFind.disabled=!signed
   rankName.textContent=!signed?'Sign in to play ranked':r.games?r.tier+' · '+r.rating:'Unplaced · starts at '+r.rating
   rankDetail.textContent=!signed?'Ranked results belong to a device profile. Guests play unranked.':
     (r.games?r.games+(r.games===1?' ranked match':' ranked matches')+' · last match '+signedNumber(r.last)+' · season best '+r.peak:'Play a ranked match to be placed')+' · Season '+(r.season+1)+' ends '+date(r.ends)+' UTC'
   if(board.open)leaders()
   linked=!!data?.social?.google
   paintGoogle()
 }
 rankFind.onclick=()=>{
   const area=+$('area').value
   if(areaScope(area)==='arena'||!areaScope(area)){rankNote.textContent='Choose a District, South or All Lebanon map first: ranked play is battle royale only.';return}
   rankNote.textContent=''
   enter({kind:'queue',mode:'District',size:+$('team').value,cap:16,area,skill:1,transport:true,ladder:true})
 }
 let boardAt=0
 async function leaders(){
   if(performance.now()<boardAt)return
   boardAt=performance.now()+5000
   try{
     const reply=await ask({op:'leaderboard'}),top=Array.isArray(reply.top)?reply.top.slice(0,20):[]
     rankTop.replaceChildren(...top.map(row=>make('li',{textContent:String(row.name)+' · '+(row.rating|0)+' · '+String(row.tier)+' · '+(row.games|0)+((row.games|0)===1?' match':' matches')})))
     const me=reply.self
     rankSelf.textContent=(top.length?'':'Nobody has finished a ranked match this season. ')+(me?me.place?'Your place: '+(me.place|0)+' · '+String(me.name):'You are not placed yet.':'Sign in to see your own place.')
   }catch{rankSelf.textContent='The leaderboard is unavailable.'}
 }
 board.ontoggle=()=>{if(board.open)leaders()}

 // Google sign-in. Nothing below appears unless this room server names a
 // client ID, and Google's own script is asked for only after the person
 // presses the button: until then the page contacts no one but this server.
 let clientId=null,linked=false,script=null,alive=0
 const googleStart=make('button',{id:'googleStart',type:'button'}),googleSlot=make('div',{id:'googleSlot'}),googleUnlink=make('button',{id:'googleUnlink',type:'button',textContent:'Unlink Google account'})
 const googleNote=make('p',{id:'googleNote',className:'hint'}),googleHint=make('p',{id:'googleHint',className:'hint'})
 const googleBox=make('div',{id:'googleBox',className:'item',hidden:true},make('h3',{textContent:'Google sign-in'}),googleHint,googleStart,googleSlot,googleUnlink,googleNote)
 googleNote.setAttribute('role','status')
 function offerGoogle(id){
   if(clientId||typeof id!=='string'||!/^[\w-]{6,120}\.apps\.googleusercontent\.com$/.test(id))return
   clientId=id
   $('deviceLink').before(googleBox)
   paintGoogle()
 }
 function paintGoogle(){
   googleBox.hidden=!clientId
   googleStart.hidden=signed&&linked;googleUnlink.hidden=!(signed&&linked)
   googleStart.textContent=signed?'Link a Google account':'Sign in with Google'
   googleHint.textContent=signed?linked?'A Google account is linked. Sign in with it on a new device to bring this profile there.':
     'Linking lets you bring this profile to another device. The server keeps a one-way code made from your Google account number, and no email address, name or picture.':
     'Brings back a profile you linked to Google, and links this device to it. Pressing the button contacts Google.'
 }
 const library=()=>script??=new Promise((done,fail)=>{
   const tag=make('script',{src:'https://accounts.google.com/gsi/client',async:true})
   tag.onload=()=>globalThis.google?.accounts?.id?done():fail(Error())
   tag.onerror=()=>{script=null;tag.remove();fail(Error())}
   document.head.append(tag)
 })
 function rest(){clearInterval(alive);alive=0;googleSlot.replaceChildren()}
 googleStart.onclick=async()=>{
   googleStart.disabled=true;googleNote.textContent='Contacting Google…'
   try{
     await library()
     const challenge=await ask({op:'googleChallenge'}),linking=signed
     globalThis.google.accounts.id.initialize({client_id:clientId,nonce:challenge.google,auto_select:false,callback:reply=>finish(reply?.credential,challenge,linking)})
     rest()
     globalThis.google.accounts.id.renderButton(googleSlot,{type:'standard',theme:'filled_black',size:'large',text:linking?'continue_with':'signin_with'})
     googleNote.textContent='Continue with the Google button below. This request lasts five minutes.'
     // A guest's session would lapse while the Google window is open.
     const until=performance.now()+300000
     alive=setInterval(()=>{if(performance.now()>until){rest();googleNote.textContent='The request ran out. Start again.'}else ask({op:'poll'}).catch(()=>{})},10000)
   }catch(error){googleNote.textContent=error.message==='Slow down'?'Wait a second and try again.':error.message==='Google sign-in is not configured'?error.message:'Google sign-in could not start.'}
   finally{googleStart.disabled=false}
 }
 async function finish(credential,challenge,linking){
   if(typeof credential!=='string')return
   rest()
   try{
     if(linking){
       standing(await ask({op:'googleLink',credential}))
       googleNote.textContent='Google account linked.'
     }else{
       // This device's own key signs the same challenge and is linked to the
       // profile, so from here on it signs in like any trusted device.
       await login(data=>data.op==='challenge'?Promise.resolve({nonce:challenge.nonce}):ask({op:'googleRestore',credential,pub:data.pub,proof:data.proof}))
       googleNote.textContent='Profile restored on this device.'
       $('signIn').click()
       // The lobby ignores the press while its own refresh is under way.
       setTimeout(()=>{if(!$('signIn').hidden)$('signIn').click()},1500)
     }
   }catch(error){googleNote.textContent=error.message}
 }
 googleUnlink.onclick=async()=>{
   googleUnlink.disabled=true
   try{standing(await ask({op:'googleUnlink'}));googleNote.textContent='Google account unlinked.'}
   catch(error){googleNote.textContent=error.message==='Slow down'?'Wait a few seconds and try again.':error.message}
   finally{googleUnlink.disabled=false}
 }
 standing(null)
 return standing
}
