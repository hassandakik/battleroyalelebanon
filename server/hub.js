import {randomBytes,createHash} from 'node:crypto'
import {match,objectiveMode} from '../src/round.js'
import {RATED_MIN_SQUADS,LADDER_SKILL} from './rating.js'
import {ordered} from '../src/marker.js'
import {known as timed,rules as boutRules} from '../src/skirmish.js'
const code=()=>randomBytes(5).toString('hex')
function check(ok,error='Invalid action'){if(!ok)throw Error(error)}
const say=s=>String(s||'').replace(/[\p{C}]/gu,'').trim().slice(0,140)
// The server list never holds more rows than this, whatever the room count.
export const LIST_MAX=30
// district supplies the online district matches: {known,start}.
// google checks Google ID tokens (server/google.js); null leaves that sign-in off.
export function hub(accounts,district=null,now=Date.now,google=null){
 const rooms=new Map(),sessions=new Map(),reports=[],links=new Map(),invites=new Map()
 let tick=0,serial=0,arrivals=0,board={until:0,rows:[]},leaders={until:0,top:[]}
 const featured=()=>district?.featured?.(now())
 // A ranked queue waits for every squad a rated match needs.
 const quorum=r=>r.size*(r.ladder?RATED_MIN_SQUADS:2)
 // Ranked results. They are read from the match this server is running and
 // from nowhere else: a squad still standing takes the place it has been
 // given, or counts as the next one out.
 function grade(r,id){
   const e=r.rated.people.get(id),s=r.game.state
   if(!e||e.done)return
   e.done=true
   const out=accounts.rated(r.rated,e,{place:s.places?.[e.team]??s.teams??r.rated.squads,kills:e.kills??s.players.find(q=>q.id===id)?.kills??0})
   if(out)r.results.set(e.account,out)
 }
 function conclude(r){
   try{for(const id of r.rated.people.keys())grade(r,id)}catch{r.creditError=true}
   r.rated=null
 }
 // Someone leaves a rated match that is still running. Their squad plays on
 // for them while a squad mate stays; otherwise everyone in it is settled now.
 function depart(r,p){
   const s=r.game.state,e=r.rated.people.get(p.id)
   if(s.failed)return
   if(s.winner!==null)return conclude(r)
   if(!e||e.done)return
   e.left=true;e.kills=s.players.find(q=>q.id===p.id)?.kills??0
   const squad=[...r.rated.people].filter(([,x])=>x.team===e.team)
   if(squad.some(([,x])=>!x.left))return
   try{for(const [id] of squad)grade(r,id)}catch{r.creditError=true}
 }
 function leave(p){
   const r=p.room
   if(!r)return
   if(r.rated&&r.game)depart(r,p)
   if(r.game){
     const q=r.game.state.players.find(x=>x.id===p.id)
     if(r.game.release)r.game.release(p.id)
     else if(q)q.bot=true
   }
   r.members.delete(p.id)
   if(r.members.size<quorum(r))r.ready=null
   p.room=null;p.voice=p.pings=p.text=false;p.messages=[];p.input={}
   if(!r.members.size){r.game?.close?.();rooms.delete(r.code)}
   else if(r.host===p.id)r.host=r.members.keys().next().value
 }
 const allowed=(p,q)=>!p.block.has(q.id)&&!q.block.has(p.id)&&!accounts?.blocked(p.account,q.account)
 const eligible=(p,r)=>!r.bans.has(p.id)&&!r.excluded.has(p.account)&&[...r.members.values()].every(q=>allowed(p,q))
 // Only verified, mutually accepted friends can see opt-in presence.
 const mutual=(a,b)=>!!(a&&b&&a!==b&&!accounts.blocked(a,b)&&accounts.friendship(a,b).friend)
 const active=p=>tick-p.seen<=600
 const visible=id=>[...sessions.values()].some(p=>p.account===id&&p.visible&&active(p))&&!accounts.suspended(id)
 function privateRoom(id){
   return [...rooms.values()].find(r=>!r.public&&!r.game&&r.members.size<r.cap&&
     r.members.get(r.host)?.account===id&&active(r.members.get(r.host)))
 }
 function invitationValid(i){
   const room=rooms.get(i.code)
   return tick<i.until&&mutual(i.from,i.to)&&!accounts.suspended(i.from)&&!accounts.suspended(i.to)&&room&&privateRoom(i.from)===room&&
     !room.excluded.has(i.to)&&[...room.members.values()].every(m=>!accounts.blocked(i.to,m.account))
 }
 function social(p){
   const data=accounts.profile(p.account)
   return {...data,social:{...(google?{google:accounts.googleLinked(p.account)}:{}),visible:!!p.visible,canInvite:!!privateRoom(p.account),devices:accounts.linkStatus(p.account,p.pub),contacts:data.friends.filter(f=>f.accepted).map(f=>({id:f.id,online:visible(f.id)})),
     invitations:[...invites.values()].filter(i=>i.to===p.account&&invitationValid(i)).map(({id,from})=>({id,from}))}}
 }
 const hash=token=>createHash('sha256').update(token).digest('hex')
 function cancelLink(p){for(const [digest,row] of links)if(row.issuer===p)links.delete(digest)}
 // What a stranger may see: open queues and rooms whose host asked to be
 // listed. Invite rooms never appear, and no row names a person or a session.
 function list(p){
   check(tick>=(p.listAt??0),'Slow down');p.listAt=tick+20
   if(tick>=board.until){
     const rows=[]
     for(const r of rooms.values()){
       if(!r.public&&!r.listed)continue
       const running=!!r.game&&r.game.state.winner===null
       const kind=r.public?r.game&&r.mode!=='District'?'live':'queue':'room'
       rows.push({r,open:r.game?(r.public||!!r.bout)&&!r.ranked&&!!r.game.seat?.()&&r.members.size<r.cap:r.members.size<r.cap,row:{kind,...(r.public?{}:{code:r.code}),mode:r.mode,size:r.size,cap:r.cap,
         ...(r.mode==='District'?{area:r.area,skill:r.skill,transport:!!r.transport,...(r.plant?{plant:true}:{}),...(r.bout?{bout:r.bout,minutes:r.minutes}:{}),...(r.ladder?{ladder:true}:{})}:{}),
         people:r.members.size,state:running?'running':r.game?'over':'lobby',age:Math.floor((tick-r.created)/20)}})
     }
     rows.sort((a,b)=>b.open-a.open||b.row.people-a.row.people||a.row.age-b.row.age)
     board={until:tick+10,rows}
   }
   const seen=board.rows.filter(({r})=>rooms.get(r.code)===r&&eligible(p,r))
   return {rooms:seen.slice(0,LIST_MAX).map(({row,open})=>({...row,open})),more:seen.length>LIST_MAX}
 }
 // A running Free for all or Team deathmatch still has a bot's place to give.
 const late=r=>!!r.bout&&!!r.game&&r.game.state.winner===null&&!!r.game.seat?.()
 function join(p,r){
   check(r&&(!r.game||late(r))&&r.members.size<r.cap,'Room unavailable')
   check(eligible(p,r),'Room restricted')
   leave(p);r.members.set(p.id,p);p.room=r;p.team=null
   // The match seats the newcomer. A district thread names their side with its next report.
   if(r.game){p.input={};p.last=-100;p.team=r.game.admit(p.id)??null}
 }
 function start(r){
   if(r.rated&&r.game)conclude(r)
   const people=[...r.members.values()]
   const ids=people.map(p=>p.id)
   const count=r.plant||r.bout?10:r.mode==='District'?district.count(r.area):Math.max(ids.length,r.mode==='FFA'?2:r.size*2)
   // Sabotage 3D and Team deathmatch: the first five people play together, the next five against them.
   // In a Free for all everybody is alone.
   const teams=people.map((p,i)=>r.bout==='FFA3D'?i:r.plant||r.bout?+(i>=5):r.mode==='TDM'?i%2:Math.floor(i/r.size))
   if(r.mode==='TDM'||r.mode==='Sabotage'||objectiveMode(r.mode)){
     // Keep invited parties together when assigning the two teams.
     people.sort((a,b)=>Number(b.party)-Number(a.party))
     ids.splice(0,ids.length,...people.map(p=>p.id))
     teams.splice(0,teams.length,...people.map((_,i)=>i<Math.ceil(count/2)?0:1))
     for(let i=people.length;i<count;i++)teams.push(i<Math.ceil(count/2)?0:1)
   }
   const game=r.mode==='District'?district.start({ids,teams,count,size:r.size,area:r.area,skill:r.skill,transport:r.transport,...(r.plant?{plant:true}:{}),...(r.bout?{bout:r.bout,minutes:r.minutes}:{}),seed:++serial}):
     match({ids,teams,count,mode:r.mode,size:r.size,seed:++serial})
   r.game?.close?.()
   r.round=code()
   r.creditError=false
   r.game=game
   for(const [i,p] of people.entries()){p.input={};p.last=-100;p.team=r.game.state.players[i].team}
   if(r.mode!=='District')for(const [i,p] of people.entries()){
     if(p.account)game.state.players[i].outfit=accounts.outfit(p.account)
   }
   r.ranked=accounts?.start(r)
   r.results=new Map()
   // A ledger that cannot be read leaves the match unrated rather than unstarted.
   try{r.rated=r.ladder&&accounts?accounts.rate(r,count):null}catch{r.rated=null;r.creditError=true}
 }
 // source identifies the visitor's network when a trusted proxy reports it.
 // Without a bound one visitor could hold every session on a public host.
 function request(data,source=null){
   check(data&&typeof data==='object'&&!Array.isArray(data))
   const {op,id}=data
   if(op==='hello'){
     if(source!==null){
       let held=0
       for(const p of sessions.values())if(p.source===source)held++
       check(held<16,'Too many sessions from this network')
     }
     check(sessions.size<256&&++arrivals<=128,'Server full')
     const key=randomBytes(24).toString('hex')
     const p={id:'P'+(++serial),source,seen:tick,input:{},seq:0,block:new Set(),mute:new Set(),friends:new Set(),asks:new Set(),messages:[],text:false,voice:false,pings:false}
     sessions.set(key,p);return {key,id:p.id}
   }
   const p=sessions.get(data.key)
   check(p,'Session expired')
   if(p.account&&tick>=(p.checkedAt??0)){
     if(accounts.suspended(p.account)||!accounts.credential(p.account,p.pub)){const message=accounts.suspended(p.account)?'Profile suspended':'Device link revoked';cancelLink(p);leave(p);sessions.delete(data.key);throw Error(message)}
     p.checkedAt=tick+20
   }
   const r=p.room,q=r?.members.get(id)
   if(tick>=(p.window??0)){p.window=tick+20;p.actions=0;p.signals=0}
   check(++p.actions<=40,'Slow down')
   if(op==='voice')check(++p.signals<=12,'Slow down')
   p.seen=tick
   if(op==='list')return list(p)
   if(op==='leaderboard'){
     check(accounts,'Ranked play is unavailable')
     check(tick>=(p.leadersAt??0),'Slow down');p.leadersAt=tick+40
     // The top rows are read at most once in five seconds for everyone.
     if(tick>=leaders.until)leaders={until:tick+100,top:null}
     const reply=accounts.leaderboard(p.account,leaders.top)
     leaders.top=reply.top
     return reply
   }
   if(['challenge','identify','profile','guest','equip','linkStart','linkCancel','linkClaim','revokeLinks','social','friendInvite','acceptInvite','declineInvite','googleChallenge','googleLink','googleRestore','googleUnlink'].includes(op)){
     check(accounts&&!r,'Leave the room first')
     if(op.startsWith('google')){
       // Off unless the operator configured it; this refusal contacts nobody.
       check(google,'Google sign-in is not configured')
       if(op==='googleChallenge'){
         check(tick>=(p.googleAt??0),'Slow down')
         p.googleAt=tick+20
         // One value for Google to sign into its token, and a sentence around
         // it for this device's key to sign. Single use, five minutes.
         const value=randomBytes(32).toString('hex')
         p.google={value,nonce:'BRL google login v1 '+value,until:tick+6000}
         return {nonce:p.google.nonce,google:value,clientId:google.clientId}
       }
       if(op==='googleUnlink'){
         check(p.account,'Sign in first')
         check(tick>=(p.linkAt??0),'Slow down');p.linkAt=tick+100
         accounts.googleUnlink(p.account)
         return social(p)
       }
       const pending=p.google
       p.google=null
       check(pending&&tick<pending.until,'Challenge expired')
       const {sub}=google.verify(data.credential,pending.value)
       if(op==='googleLink'){
         check(p.account,'Sign in first')
         accounts.googleLink(p.account,sub)
         return social(p)
       }
       // A new device: the Google identity names the profile, and this
       // device's own key is linked to it like any other trusted device.
       check(!p.account,'Switch to guest before restoring a profile')
       const owner=accounts.googleOwner(sub)
       check(owner,'No profile is linked to this Google account')
       p.account=accounts.attach(owner,data.pub,data.proof,pending.nonce)
       p.pub=data.pub;p.checkedAt=tick+20
       return social(p)
     }
     if(op==='guest'){cancelLink(p);p.visible=false;p.account=null;p.pub=null;p.nonce=null;p.google=null;return {id:p.id}}
     if(op==='challenge'){
       check(tick>=(p.loginAt??0),'Slow down')
       p.loginAt=tick+20
       p.nonce='BRL device login v1 '+randomBytes(32).toString('hex')
       p.expires=tick+400
       return {nonce:p.nonce}
     }
     if(op==='identify'||op==='linkClaim'){
       const nonce=p.nonce
       p.nonce=null
       check(nonce&&tick<p.expires,'Challenge expired')
       if(op==='linkClaim'){
         check(!p.account,'Switch to guest before linking')
         check(typeof data.token==='string'&&/^[0-9a-f]{32}$/.test(data.token),'Invalid or expired link code')
         const digest=hash(data.token),row=links.get(digest)
         check(row&&tick<row.until&&row.issuer.account===row.owner,'Invalid or expired link code')
         p.account=accounts.attach(row.owner,data.pub,data.proof,nonce)
         links.delete(digest)
       }else{
         const id=accounts.identify(data.pub,data.proof,nonce)
         if(p.account!==id){cancelLink(p);p.visible=false}
         p.account=id
       }
       p.pub=data.pub;p.checkedAt=tick+20
     }
     check(p.account,'Sign in first')
     if(op==='equip')accounts.equip(p.account,data.outfit)
     if(op==='linkStart'){
       check(tick>=(p.linkAt??0),'Slow down')
       p.linkAt=tick+100
       for(const [digest,row] of links)if(row.owner===p.account)links.delete(digest)
       const token=randomBytes(16).toString('hex')
       links.set(hash(token),{owner:p.account,issuer:p,until:tick+6000})
       return {token,seconds:300}
     }
     if(op==='linkCancel'){cancelLink(p);return {}}
     if(op==='revokeLinks'){
       accounts.revokeLinks(p.account,p.pub)
       for(const [digest,row] of links)if(row.owner===p.account)links.delete(digest)
       for(const [key,other] of sessions)if(other.account===p.account&&!accounts.credential(other.account,other.pub)){
         cancelLink(other);leave(other);sessions.delete(key)
       }
       return social(p)
     }
     if(op==='social'){
       if(typeof data.visible==='boolean')p.visible=data.visible
       return social(p)
     }
     if(op==='friendInvite'){
       check(tick>=(p.inviteAt??0),'Slow down');p.inviteAt=tick+100
       const to=data.account,room=privateRoom(p.account)
       check(Number.isSafeInteger(to)&&mutual(p.account,to)&&visible(to)&&room,'Friend or private room unavailable')
       const row={id:code(),from:p.account,to,code:room.code,until:tick+2400}
       check(invitationValid(row),'Friend or private room unavailable')
       for(const [id,i] of invites)if(!invitationValid(i)||i.from===row.from&&i.to===to)invites.delete(id)
       check(invites.size<256&&[...invites.values()].filter(i=>i.from===p.account).length<10,'Too many outstanding invitations')
       invites.set(row.id,row)
       return social(p)
     }
     if(op==='acceptInvite'||op==='declineInvite'){
       const i=invites.get(data.invite)
       check(i&&i.to===p.account,'Invitation unavailable')
       invites.delete(i.id)
       if(op==='declineInvite')return social(p)
       check(invitationValid(i),'Invitation unavailable')
       check(![...sessions.values()].some(m=>m.account===p.account&&m.room),'Profile already playing')
       const r=rooms.get(i.code)
       return {code:r.code,area:r.area??-1,mode:r.mode,size:r.size,skill:r.skill??1}
     }
     return accounts.profile(p.account)
   }
   if(op==='create'||op==='queue'||op==='join'||op==='live'){
     check(!r,'Leave first')
     check(!p.account||![...sessions.values()].some(m=>m!==p&&m.room&&m.account===p.account),'Profile already playing')
     if(op==='live'){
       const {mode,size,cap}=data
       let room,slot
       for(const candidate of rooms.values()){
         if(!candidate.public||candidate.ranked||candidate.mode!==mode||candidate.size!==size||candidate.cap!==cap||
           candidate.members.size>=cap||!eligible(p,candidate))continue
         slot=candidate.game?.seat?.()
         if(slot){room=candidate;break}
       }
       check(room,'No live arena seat available')
       const outfit=p.account?accounts.outfit(p.account):undefined
       p.team=room.game.admit(slot,p.id,outfit)
       room.members.set(p.id,p);p.room=room;p.party=false;p.input={};p.last=-100
     }else if(op==='join'){
       const room=rooms.get(data.code)
       check(room&&!room.public,'Unknown invite')
       check(!room.transport||data.transport===true,'Update the game to join this flight')
       check(!room.plant||data.plant===true,'Update the game to join this room')
       check(!room.bout||data.bout===true,'Update the game to join this room')
       join(p,room);p.party=!!data.party
     }else{
       const {mode,size,cap}=data,live=mode==='District',ladder=data.ladder===true
       check(data.featured===undefined||data.featured===true&&live&&op==='queue'&&district?.featured,'Invalid featured queue')
       // Ranked: a public battle royale queue for signed-in profiles, nothing else.
       check(data.ladder===undefined||ladder&&live&&op==='queue'&&accounts&&data.plant===undefined&&data.bout===undefined&&data.featured===undefined,'Invalid ranked queue')
       check(!ladder||p.account,'Sign in with your device profile to play ranked')
       check(!ladder||cap>=size*RATED_MIN_SQUADS,'Invalid ranked queue')
       const area=live?(data.featured?featured().area:data.area):undefined,skill=live?ladder?LADDER_SKILL:data.skill??1:undefined
       check(['Royale','FFA','TDM','Sabotage'].includes(mode)||objectiveMode(mode)||live&&district&&size<=4&&cap<=16&&district.known(area)&&[0,1,2].includes(skill))
       check(Number.isInteger(size)&&size>=1&&size<=5)
       check([8,10,16,32,50,100].includes(cap)&&cap>=size*2)
       const open=op==='queue',transport=live&&data.transport===true,plant=live&&data.plant===true
       // A Sabotage 3D room: one of the 27 districts, ten places, no aircraft.
       check(data.plant===undefined||plant&&size===1&&cap===10&&area<100&&!transport&&!data.featured,'Invalid Sabotage 3D room')
       // Free for all or Team deathmatch on the clock: ten places on one of the 27 districts, no aircraft, never ranked.
       const bout=data.bout,minutes=bout===undefined?undefined:data.minutes
       check(bout===undefined||live&&timed(bout)&&boutRules.minutes.includes(minutes)&&size===1&&cap===10&&area<100&&!transport&&!plant&&!data.featured,'Invalid deathmatch room')
       let room=open&&[...rooms.values()].find(x=>x.public&&(!x.game||late(x))&&x.mode===mode&&x.area===area&&x.skill===skill&&!!x.ladder===ladder&&!!x.transport===transport&&!!x.plant===plant&&x.bout===bout&&x.minutes===minutes&&x.size===size&&x.cap===cap&&x.members.size<cap&&!x.bans.has(p.id)&&!x.excluded.has(p.account)&&[...x.members.values()].every(m=>allowed(p,m)))
       if(!room){
         room={code:code(),mode,size,cap,area,skill,transport,...(plant?{plant}:{}),...(bout?{bout,minutes}:{}),...(ladder?{ladder}:{}),host:p.id,public:open,created:tick,members:new Map(),bans:new Set(),excluded:new Set()}
         rooms.set(room.code,room)
       }
       join(p,room);p.party=!open
     }
   }else if(op==='party'){
     check(r&&r.host===p.id&&!r.game&&!r.public&&r.members.size<=r.size&&r.mode!=='FFA','Party must fit a single squad')
     r.public=true
     for(const m of r.members.values())m.party=true
   }else if(op==='listing'){
     // Only the host of an invite room decides whether strangers may find it.
     check(r&&r.host===p.id&&!r.public&&typeof data.listed==='boolean','Only the host of a private room can list it')
     check(tick>=(p.listingAt??0),'Slow down');p.listingAt=tick+20
     r.listed=data.listed
   }else if(op==='leave')leave(p)
   else if(op==='start'){
     check(r&&p.id===r.host&&(!r.game||r.game.state.winner!==null),'Only the host can start a new match')
     check(!r.ladder||r.members.size>=quorum(r),'A ranked match needs '+RATED_MIN_SQUADS+' squads')
     start(r)
   }else if(op==='poll'){
     const c=data.input
     // A late arrival's side, once the match has named it.
     if(r?.game&&p.team==null)p.team=r.game.state.players.find(x=>x.id===p.id)?.team??null
     if(data.duty&&r?.game?.receive&&data.round===r.round)r.game.receive(p.id,data.duty)
     if(r?.game&&c&&data.round===r.round&&Number.isSafeInteger(data.seq)&&data.seq>p.seq){
       check([c.dx,c.dz,c.yaw].every(Number.isFinite))
       check(['fire','open','reload','use'].every(k=>c[k]===undefined||typeof c[k]==='boolean'))
       p.seq=data.seq;p.last=tick
       p.input={dx:c.dx,dz:c.dz,yaw:c.yaw,fire:c.fire===true,open:c.open===true,reload:c.reload===true,use:c.use===true}
     }
   }else if(op==='prefs'){
     check(r,'Join a room first')
     p.text=data.text===true;p.voice=data.voice===true;p.pings=data.pings===true
     p.messages=p.messages.filter(m=>p[m.type])
   }else if(op==='text'||op==='pings'||op==='voice'){
     check(r&&p[op],'Enable the channel first')
     check(tick>=(p[op+'At']??0),'Slow down')
     p[op+'At']=tick+(op==='voice'?0:16)
     const msg={type:op,from:p.id}
     if(op==='voice'){
       check(r.members.size<=10&&q&&q!==p&&q.voice&&allowed(p,q)&&!p.mute.has(id)&&!q.mute.has(p.id)&&['offer','answer'].includes(data.kind)&&typeof data.sdp==='string'&&data.sdp.length<12000)
       Object.assign(msg,{kind:data.kind,sdp:data.sdp})
     }else if(op==='pings'){
       const me=r.game?.state.players.find(x=>x.id===p.id&&x.hp)
       check(me,'Join a live round first');msg.x=me.x;msg.z=me.z
       // Appended: the squad marker set on the map, or its removal. A plain
       // ping still reads as before.
       const squad=ordered(data)
       check(squad!==false,'Invalid marker');Object.assign(msg,squad)
     }else{msg.body=say(data.body);check(msg.body)}
     for(const m of r.members.values()){
       if(!m[op]||!allowed(p,m)||m.mute.has(p.id)||op==='voice'&&m!==q)continue
       if(op==='pings'&&m.team!==p.team)continue
       m.messages.push(msg);if(m.messages.length>30)m.messages.shift()
     }
   }else{
     check(r&&q&&q!==p)
     if(op==='friend'){
       check(allowed(p,q))
       if(p.account&&q.account)accounts.friend(p.account,q.account)
       else if(p.asks.delete(id)){p.friends.add(id);q.friends.add(p.id)}
       else q.asks.add(p.id)
     }else if(op==='unfriend'){
       if(p.account&&q.account)accounts.unfriend(p.account,q.account)
       p.friends.delete(id);q.friends.delete(p.id);p.asks.delete(id);q.asks.delete(p.id)
     }else if(op==='mute'||op==='block'){
       p[op].add(id);p.messages=p.messages.filter(m=>m.from!==id)
       if(op==='block'){
         if(p.account&&q.account)accounts.block(p.account,q.account)
         p.friends.delete(id);q.friends.delete(p.id);p.asks.delete(id);q.asks.delete(p.id)
         q.messages=q.messages.filter(m=>m.from!==p.id)
       }
     }else if(op==='report'){
       check(!reports.some(m=>m.id===id&&m.from===p.id&&m.room===r.code))
       const reason=['Harassment','Spam','Unfair play'].includes(data.body)?data.body:'Player conduct'
       if(p.account&&q.account)accounts.flag(p.account,q.account,r.code,reason)
       reports.push({room:r.code,from:p.id,id,reason})
       if(reports.length>200)reports.shift()
     }else if(op==='remove'){
       // Removing someone from a rated match would hand them a loss.
       check(r.host===p.id&&!(r.rated&&r.game?.state.winner===null),'Nobody can be removed from a running ranked match')
       r.bans.add(id);if(q.account)r.excluded.add(q.account);leave(q)
     }else check(false)
   }
   const room=p.room
   if(!room)return {id:p.id}
   // Spread background refresh over the second instead of sending every
   // recipient an entire roster on the same four ticks.
   const compact=op==='poll'&&room.game&&tick<p.refresh&&!data.roster&&!p.voice
   if(!compact)p.refresh=tick+20-(tick+Number(p.id.slice(1)))%20
   const duty=room.game?.report?.(p.id,data.round===room.round?data.duty?.loot:undefined)
   return {id:p.id,signed:!!p.account,round:room.round,code:room.code,host:room.host,public:room.public,mode:room.mode,size:room.size,area:room.area,...(room.plant?{plant:true}:{}),...(room.bout?{bout:room.bout,minutes:room.minutes}:{}),...(room.listed&&!room.public?{listed:true}:{}),
     ...(room.ladder?{ladder:true,rated:!!room.rated,rank:room.results?.get(p.account)}:{}),
     roster:compact?undefined:[...room.members.values()].map(m=>({id:m.id,
       ...(p.account&&m.account&&p!==m?accounts.friendship(p.account,m.account):{friend:p.friends.has(m.id),ask:p.asks.has(m.id)}),
       muted:p.mute.has(m.id),blocked:p.block.has(m.id),voice:m.voice&&allowed(p,m)&&!p.mute.has(m.id)&&!m.mute.has(p.id)})),
     waiting:room.public&&!room.game?{
       need:Math.max(0,quorum(room)-room.members.size),
       ...(room.mode==='District'&&room.members.size>=quorum(room)&&district.available?.()===false?{busy:true}:{}),
       seconds:room.members.size<quorum(room)?0:Math.max(0,Math.ceil(((room.ready??tick+80)-tick)/20))
     }:undefined,
     loading:room.game?.report&&!duty&&room.game.state.winner===null||undefined,
     reports:compact?undefined:room.host===p.id?reports.filter(m=>m.room===room.code):[],
     creditError:room.creditError||undefined,ranked:!!room.ranked,
     clip:data.seenReplay!==room.round?room.game?.replay?.():undefined,
     messages:p.messages.splice(0),game:room.game?.report?undefined:room.game?.state,duty,ack:p.seq,tick}
 }
 function advance(){
   tick++
   if(tick%20===0){
     arrivals=0
     for(const [digest,row] of links)if(row.until<=tick||row.issuer.account!==row.owner||!active(row.issuer))links.delete(digest)
     for(const [id,i] of invites)if(i.until<=tick)invites.delete(id)
   }
   if(accounts&&tick%72000===0){
     try{accounts.prune()}catch{console.warn('Report expiry deferred')}
   }
   for(const [key,p] of sessions){
     if(p.account&&p.room&&tick>=p.checkedAt){
       let suspended=true
       try{suspended=accounts.suspended(p.account)||!accounts.credential(p.account,p.pub)}catch{}
       if(suspended){leave(p);sessions.delete(key);continue}
       p.checkedAt=tick+20
     }
     if(tick-p.seen===61){p.voice=false;p.messages=p.messages.filter(m=>m.type!=='voice')}
     if(tick-p.seen>600){cancelLink(p);leave(p);sessions.delete(key)}
   }
   for(const r of rooms.values()){
     if(!r.game){
       if(r.public&&r.members.size>=quorum(r)){
         r.ready??=tick+80
         if(tick>=r.ready){
           if(r.mode==='District'){
             // Capacity can be exhausted between public queue launches.
             // Stay queued and retry without unwinding the server clock.
             if(district.available?.()===false)r.ready=tick+20
             else try{start(r)}catch(error){
               r.ready=tick+20
               console.warn('Queued district startup deferred:',error.message)
             }
           }else start(r)
         }
       }else r.ready=null
       continue
     }
     // A dead worker cannot advance its last snapshot. Close only the
     // affected room and preserve authenticated sessions for a new match.
     if(r.game.state.failed){
       // A crashed match changes no rating.
       r.ranked=null;r.rated=null
       for(const member of r.members.values())leave(member)
       continue
     }
     const inputs={}
     for(const p of r.members.values())if(tick-p.last<=5)inputs[p.id]=p.input
     r.game.step(inputs)
     if(r.ranked&&r.game.state.winner!==null){
       try{accounts.finish(r)}catch{r.creditError=true;r.ranked=null}
     }
     if(r.rated&&r.game.state.winner!==null)conclude(r)
   }
 }
 function presence(){
   let players=0,waiting=0,active=0
   for(const r of rooms.values()){
     players+=r.members.size
     if(r.public&&!r.game)waiting+=r.members.size
     if(r.game?.state.winner===null)active++
   }
   return {version:1,players,waiting,active}
 }
 return {request,advance,rooms,featured,presence}
}
