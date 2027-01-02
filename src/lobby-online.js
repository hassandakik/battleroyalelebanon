// The lobby's online extras. A page sent by a room server asks for this file
// after its first screen; the hosted static site never does, so nothing
// here can run there.
import {listed,listRow,rowText,enterKey} from './server-list.js'
import {areaScope} from './lobby-routes.js'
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
 standing(null)
 return standing
}
