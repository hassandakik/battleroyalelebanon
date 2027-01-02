import {timeout} from './recovery.js'
// No renderer, map geometry, WASM, or game engine in the first-screen bundle.
import {login,profileUI,rememberProfile,wantsProfile} from './identity.js'
import {journal} from './practice.js'
import {lobbyStatus,launchAddress,roomCode,areaScope,deployment} from './lobby-routes.js'
import {preset} from './quality.js'

const $=id=>document.getElementById(id),paintProfile=profileUI()
let extras
function meter(parent,label,value,max){
 const bar=document.createElement('progress')
 bar.max=max;bar.value=Math.min(value,max);bar.setAttribute('aria-label',label)
 parent.append(bar)
}
function profile(data){
 paintProfile(data)
 extras?.then(paint=>paint?.(data))
 $('linkSource').hidden=!data?.self;$('linkTarget').hidden=!!data?.self
 if(!data?.pass){clearLink();$('friendContacts').replaceChildren();$('friendInvites').replaceChildren();$('friendPresence').checked=false;return}
 const pass=data.pass
 for(const [i,m] of pass.missions.entries()){
   const item=$('missions').children[i]
   item.classList.toggle('complete',m.progress>=m.goal)
   if(m.progress>=m.goal)item.textContent=m.label+' · Complete'
   meter(item,m.label,m.progress,m.goal)
 }
 $('outfitUnlocks').replaceChildren(...pass.outfits.map(o=>{
   const row=document.createElement('div')
   row.className='cosmetic'+(o.owned?' complete':'')
   const name=document.createElement('strong')
   name.textContent=o.name+(o.owned?' · Unlocked':'')
   row.append(name)
   if(!o.owned){
     const detail=document.createElement('div')
     detail.textContent=Math.min(pass.xp,o.xp)+' / '+o.xp+' pass XP'+(o.wins?' · '+Math.min(pass.wins,o.wins)+' / '+o.wins+' wins':'')
     row.append(detail)
     meter(row,o.name+' pass XP',pass.xp,o.xp)
     if(o.wins)meter(row,o.name+' ranked wins',pass.wins,o.wins)
   }
   return row
 }))
 if(data.social)paintSocial(data.social)

}
const places='Downtown|Hamra|Achrafieh|Karantina|Dora|Bourj Hammoud|Jounieh|Byblos|Tripoli|Sidon|Tyre|Zahle|Baalbek|Bekaa · Chtaura|Mount Lebanon · Bsharri|Faraya|Beirut airport approach|Nabatieh|Jezzine|Marjayoun|Khiam|Bint Jbeil|Tibnine|Naqoura|Hasbaya|Qana|Sarafand'.split('|')
const south=[9,10,17,18,19,20,21,22,23,24,25,26]
for(const [name,ids,offset] of [['Districts',places.map((_,i)=>i),0],['South Lebanon · connected',south,100],['Lebanon · connected',places.map((_,i)=>i),200]]){
 const group=document.createElement('optgroup');group.label=name
 ids.forEach((i,n)=>group.append(new Option(places[i],offset+n)))
 $('area').append(group)
}
const game=$('training').getAttribute('href')
// Existing shared area URLs remain valid without loading the wrong map.
const oldArea=new URLSearchParams(location.search).get('area')
if(oldArea!==null&&/^\d+$/.test(oldArea)&&[...$('area').options].some(o=>o.value===oldArea)){
 const previous=new URL(game,location.href)
 previous.search=location.search;previous.hash=location.hash
 location.replace(previous)
}
const modeOptions=$('gameMode').innerHTML,deployKey='brl.deploy.1'
let savedDeploy=deployment()
try{savedDeploy=deployment(JSON.parse(localStorage.getItem(deployKey))||{})}catch{}
let arena=savedDeploy.arena
$('area').value=String(savedDeploy.area)
$('team').value=String(savedDeploy.size)
$('botSkill').selectedIndex=savedDeploy.skill
const scopeButtons=[...document.querySelectorAll('[data-scope]')],lastArea={arena:-1,district:0,south:100,national:200}
const briefs={Royale:'Loot, survive the closing ring and fight for the last position.',TDM:'Respawn and score eliminations with your team.',FFA:'Every player for themselves. Respawn and score eliminations.',Control:'Capture and hold objectives to earn team points.',Circuit:'Rotate between objectives and contest their control.',Relay:'Hold each active station for four uninterrupted seconds. Each capture earns five points and activates the next station.',Sabotage:'Attackers carry a charge to site A or B and plant it. Defenders stop them or defuse it. No respawns, sides swap after three rounds, first to four wins.',District:'Board the transport, choose your drop and survive the closing ring.'}
function selection(){
 const area=+$('area').value,scope=areaScope(area),district=area>=0,mode=$('gameMode')
 lastArea[scope]=area
 if(district&&mode.value!=='District'){arena=mode.value||arena;mode.innerHTML='<option value="District">District battle</option>'}
 else if(!district&&mode.value==='District'){mode.innerHTML=modeOptions;mode.value=arena}
 else if(!district)mode.value=arena
 mode.disabled=district
 $('team').disabled=mode.value==='FFA'
 const place=$('area').selectedOptions[0].textContent
 $('missionName').textContent=place+' · '+mode.selectedOptions[0].textContent
 $('missionBrief').textContent=briefs[mode.value]
 for(const b of scopeButtons)b.setAttribute('aria-pressed',String(b.dataset.scope===scope))
 try{localStorage.setItem(deployKey,JSON.stringify({area,arena,size:+$('team').value,skill:$('botSkill').selectedIndex}))}catch{}
}
$('area').onchange=selection
// Static hosting can take seconds to send the game. Download it into the HTTP
// cache once the lobby is ready, without running it, and add map data only
// for the chosen battlefield. The room server page has no separate files.
const engine=document.body.dataset.engine,warmed=new Map()
// Entries are "path bytes", so a compressed reply still has real progress.
function warm(entry){
 const link=navigator.connection
 if(!entry||warmed.has(entry)||link?.saveData||/2g/.test(link?.effectiveType))return
 const [file,size]=entry.split(' '),job={got:0,size:+size,done:false}
 warmed.set(entry,job)
 pull(file,job).then(()=>job.done=true,()=>warmed.delete(entry))
}
// The host can stop sending for good halfway. Ask again after six silent
// seconds here, where progress shows, not on the game page, which cannot.
async function pull(file,job,tries=4){
 const abort=new AbortController(),stalled={}
 let timer
 const soon=work=>Promise.race([work,new Promise((_,no)=>{clearTimeout(timer);timer=setTimeout(no,6000,stalled)})])
 try{
   const r=await soon(fetch(file,{priority:'low',signal:abort.signal}))
   if(!r.ok)throw 0
   const reader=r.body.getReader()
   for(let sum=0;;){
     const {done,value}=await soon(reader.read())
     if(done)return
     sum+=value.length;job.got=Math.max(job.got,sum)
   }
 }catch(error){
   abort.abort()
   if(error!==stalled||tries<2)throw error
   return pull(file,job,tries-1)
 }finally{clearTimeout(timer)}
}
const needs=()=>engine?[engine,document.body.dataset[areaScope(+$('area').value)]].filter(Boolean):[]
const prepare=()=>needs().forEach(warm)
// Leaving the page cancels a download, so let one in progress finish first.
// One that failed is dropped, and the game page asks for the file itself.
let leaving=false
function launch(url,entries=needs()){
 if(leaving)return
 leaving=true
 const button=$('offline'),label=button.textContent
 entries.forEach(warm)
 function step(){
   const jobs=entries.map(e=>warmed.get(e)).filter(Boolean)
   if(jobs.every(j=>j.done)){leaving=false;button.textContent=label;location.assign(url);return}
   const sum=key=>jobs.reduce((n,j)=>n+j[key],0)
   button.textContent='Loading '+Math.min(99,Math.floor(100*sum('got')/sum('size')))+'%'
   setTimeout(step,80)
 }
 step()
}
if(engine)addEventListener('load',()=>setTimeout(()=>{prepare();$('area').addEventListener('change',prepare);for(const b of scopeButtons)b.addEventListener('click',prepare)},300))
$('gameMode').onchange=()=>{arena=$('gameMode').value;selection()}
$('team').onchange=$('botSkill').onchange=selection
for(const b of scopeButtons)b.onclick=()=>{$('area').value=String(lastArea[b.dataset.scope]);selection()}
$('gameMode').value=arena;selection()
const pref='brl.preferences.1'
function readPrefs(){try{return JSON.parse(localStorage.getItem(pref))||{}}catch{return {}}}
const graphics=$('graphics'),saved=readPrefs().quality
if([...graphics.options].some(o=>o.value===saved))graphics.value=saved
graphics.options[0].textContent='Auto ('+preset(navigator)+')'
graphics.onchange=()=>{try{localStorage.setItem(pref,JSON.stringify({...readPrefs(),quality:graphics.value}))}catch{}}
let live=false,key=null,signed=false,busy=false,checking=false,codeTimer
function buttons(){
 for(const id of ['matchmaking','enterCode'])$(id).disabled=!live
 $('inviteRow').hidden=!live
 $('signIn').disabled=!live||busy
 $('signOut').disabled=busy
 $('passOutfit').disabled=!live||busy
 for(const id of ['linkStart','linkCancel','linkClaim','revokeLinks','friendPresence'])$(id).disabled=!live||busy
 for(const b of document.querySelectorAll('#friendContacts button,#friendInvites button'))b.disabled=!live||busy
}
async function post(data){
 const r=await fetch('/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:timeout(3000)})
 const result=await r.json()
 if(!r.ok||result.error)throw Error(result.error||'Room server unavailable')
 return result
}
// One greeting at a time: two requests that both found no session used to
// open two, and a sign-in begun on the first was finished on the second.
let hello
async function request(data){
 if(!key)await(hello||=post({op:'hello'}).then(r=>key=r.key).finally(()=>hello=0))
 return post({...data,key})
}
async function account(op){
 if(!live||busy)return
 busy=true;buttons()
 try{
   let data=op==='identify'?await login(request):await request(op==='equip'?{op,outfit:$('passOutfit').value}:{op})
   signed=!!data.self;rememberProfile(signed)
   if(signed&&op!=='social')data=await request({op:'social'})
   profile(data)
   $('profileMessage').textContent=''
 }catch(error){
   if(['Session expired','Device link revoked'].includes(error.message))key=null
   if(op==='identify'||error.message==='Session expired'||error.message==='Profile suspended'||error.message==='Device link revoked'){
     signed=false;rememberProfile(false);profile(null)
   }
   $('profileMessage').textContent=error.message
 }finally{busy=false;buttons()}
}
$('signIn').onclick=()=>account('identify')
$('signOut').onclick=()=>{
 if(live)return account('guest')
 signed=false;key=null;rememberProfile(false);profile(null);buttons()
}
$('passOutfit').onchange=()=>account('equip')
function clearLink(){
 clearTimeout(codeTimer);$('linkCreated').hidden=true;$('linkOutput').value=''
}
async function socialAction(op,data={}){
 if(!live||busy)return
 busy=true;buttons()
 try{
   const result=op==='linkClaim'?await login(d=>request(d.op==='identify'?{...d,op,token:data.token}:d)):await request({op,...data})
   if(op==='linkStart'){
     clearLink();$('linkOutput').value=result.token;$('linkCreated').hidden=false
     $('linkOutput').focus();$('linkOutput').select()
     codeTimer=setTimeout(clearLink,result.seconds*1000)
   }else if(op==='linkCancel')clearLink()
   else if(op==='revokeLinks'){clearLink();profile(result)}
   else if(op==='acceptInvite'){
     $('area').value=String(result.area);selection()
     if(result.area<0){arena=result.mode;selection()}
     $('team').value=String(Math.min(4,result.size));$('botSkill').selectedIndex=result.skill;selection()
     $('inviteCode').value=result.code;proceed('online',true)
   }else{
     if(op==='linkClaim'){
       signed=true;rememberProfile(true);profile(await request({op:'social'}));$('deviceLink').open=false
     }else profile(result)
   }
   $('profileMessage').textContent=op==='friendInvite'?'Invitation sent.':op==='linkClaim'?'Device linked.':''
 }catch(error){
   $('profileMessage').textContent=error.message
   if(['Session expired','Profile suspended','Device link revoked'].includes(error.message)){key=null;signed=false;rememberProfile(false);profile(null)}
 }finally{if(op==='linkClaim')$('linkInput').value='';busy=false;buttons()}
}
$('linkStart').onclick=()=>socialAction('linkStart')
$('linkCancel').onclick=()=>socialAction('linkCancel')
$('revokeLinks').onclick=()=>{if(confirm('Remove every linked device? This original device keeps its profile.'))socialAction('revokeLinks')}
$('linkClaim').onclick=()=>{
 const token=$('linkInput').value.trim().toLowerCase()
 if(!/^[a-f0-9]{32}$/.test(token)){$('profileMessage').textContent='Enter the 32-character link code.';return}
 socialAction('linkClaim',{token})
}
$('friendPresence').onchange=()=>socialAction('social',{visible:$('friendPresence').checked})
function paintSocial(data){
 $('friendPresence').checked=data.visible
 $('linkedCount').textContent=data.devices.count+' of 4 linked devices'+(data.devices.primary?'':' · use the original device to remove links')
 $('revokeLinks').hidden=!data.devices.primary||!data.devices.count
 $('inviteHint').textContent=data.canInvite?'Invite mutual friends to your private waiting room.':'Create a private room in another tab to invite friends here.'
 const row=(label,actions)=>{
   const div=document.createElement('div');div.textContent=label
   for(const [title,fn] of actions){const b=document.createElement('button');b.textContent=title;b.onclick=fn;div.append(b)}
   return div
 }
 $('friendContacts').replaceChildren(...data.contacts.map(f=>row('Cedar '+f.id+' · '+(f.online?'Online':'Not sharing presence'),
   data.canInvite&&f.online?[['Invite',()=>socialAction('friendInvite',{account:f.id})]]:[])))
 $('friendInvites').replaceChildren(...data.invitations.map(i=>row('Private room invitation from Cedar '+i.from,[
   ['Accept',()=>socialAction('acceptInvite',{invite:i.id})],['Decline',()=>socialAction('declineInvite',{invite:i.id})]])))
}

let first=true
async function refresh(){
 if(checking||document.hidden)return
 checking=true
 try{
   const res=await fetch('/lobby-status',{cache:'no-store',signal:timeout(2500)})
   if(!res.ok)throw Error()
   const status=lobbyStatus(await res.json())
   if(!status)throw Error()
   live=true;$('presence').dataset.live='yes'
   // The server list, ranked standing and other online extras: a separate
   // file that only a page sent by a room server ever asks for.
   if(!extras&&document.querySelector('[name=rooms]').content==='on')extras=import(new URL('lobby-online.js',location.href).href).then(m=>m.default(request,()=>key=null),()=>{})
   $('presence').textContent=status.players+' players in rooms · '+status.waiting+' waiting · '+status.active+' live matches'
   $('availability').textContent='Choose Online rooms to find a match or create a private room.'
   if(first&&wantsProfile())await account('identify')
   else if(signed&&!busy)await account('social')
   first=false
 }catch{
   live=false;clearLink();delete $('presence').dataset.live
   $('presence').textContent='Solo and squads with bots'
   $('availability').textContent='Online rooms are not open on this site yet. Every map is ready to play with bots.'
 }finally{checking=false;buttons()}
}
if(location.protocol==='file:'){$('presence').textContent='Offline play';$('availability').textContent='Start the room server to play online.'}
else{refresh();setInterval(refresh,10000);addEventListener('online',refresh);addEventListener('pageshow',refresh);document.addEventListener('visibilitychange',refresh)}
function proceed(menu,invite=false){
 const code=invite?roomCode($('inviteCode').value):''
 if(invite&&!code){$('error').textContent='Enter a 10-character room code.';return}
 try{
   sessionStorage.removeItem('brl.invite.1')
   if(code)sessionStorage.setItem('brl.invite.1',code)
 }catch{if(code){$('error').textContent='Room invites need session storage.';return}}
 graphics.onchange()
 // Re-authentication on the destination uses the existing device key;
 // never put a session key, private key, or profile ID in the URL.
 const url=launchAddress(location.href,game,{area:+$('area').value,mode:$('gameMode').value,size:$('gameMode').value==='FFA'?1:+$('team').value,skill:$('botSkill').selectedIndex,menu})
 launch(url)
}
// Installing as an app: hold the browser's offer, then load the rest after the
// first screen. Only the static site has the files for it beside the page;
// a page opened from disk or sent by the room server does not.
addEventListener('beforeinstallprompt',e=>{e.preventDefault();$('install').offer=e})
if(engine&&location.protocol!=='file:')import(new URL('install.js',location.href).href).catch(()=>{})
$('offline').onclick=()=>proceed('bots')
$('matchmaking').onclick=()=>proceed('online')
$('enterCode').onclick=()=>proceed('online',true)
$('exploreMap').onclick=()=>proceed('explore')
$('training').onclick=e=>{
 graphics.onchange()
 if(!engine||e.metaKey||e.ctrlKey||e.shiftKey)return
 e.preventDefault();launch(new URL(game,location.href),[engine])
}
journal().read().then(data=>{
 $('practiceLevel').textContent='Level '+(1+Math.floor(data.xp/200))
 const totals=Object.values(data.modes).reduce((a,s)=>[a[0]+s.rounds,a[1]+s.wins,a[2]+s.kills],[0,0,0])
 $('practiceTotals').textContent=totals[0]+' rounds · '+totals[1]+' wins · '+totals[2]+' eliminations · '+data.xp+' XP'
})
