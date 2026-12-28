import {randomBytes} from 'node:crypto'
import {match,objectiveMode} from '../src/round.js'
const code=()=>randomBytes(5).toString('hex')
function check(ok,error='Invalid action'){if(!ok)throw Error(error)}
const say=s=>String(s||'').replace(/[\p{C}]/gu,'').trim().slice(0,140)
// district supplies the online district matches: {known,start}.
export function hub(accounts,district=null,now=Date.now){
 const rooms=new Map(),sessions=new Map(),reports=[]
 let tick=0,serial=0,arrivals=0
 const featured=()=>district?.featured?.(now())
 function leave(p){
   const r=p.room
   if(!r)return
   if(r.game){
     const q=r.game.state.players.find(x=>x.id===p.id)
     if(r.game.release)r.game.release(p.id)
     else if(q)q.bot=true
   }
   r.members.delete(p.id)
   if(r.members.size<r.size*2)r.ready=null
   p.room=null;p.voice=p.pings=p.text=false;p.messages=[];p.input={}
   if(!r.members.size){r.game?.close?.();rooms.delete(r.code)}
   else if(r.host===p.id)r.host=r.members.keys().next().value
 }
 const allowed=(p,q)=>!p.block.has(q.id)&&!q.block.has(p.id)&&!accounts?.blocked(p.account,q.account)
 const eligible=(p,r)=>!r.bans.has(p.id)&&!r.excluded.has(p.account)&&[...r.members.values()].every(q=>allowed(p,q))
 function join(p,r){
   check(r&&!r.game&&r.members.size<r.cap,'Room unavailable')
   check(eligible(p,r),'Room restricted')
   leave(p);r.members.set(p.id,p);p.room=r;p.team=null
 }
 function start(r){
   const people=[...r.members.values()]
   const ids=people.map(p=>p.id)
   const count=r.mode==='District'?district.count(r.area):Math.max(ids.length,r.mode==='FFA'?2:r.size*2)
   const teams=people.map((p,i)=>r.mode==='TDM'?i%2:Math.floor(i/r.size))
   if(r.mode==='TDM'||objectiveMode(r.mode)){
     // Keep invited parties together when assigning the two teams.
     people.sort((a,b)=>Number(b.party)-Number(a.party))
     ids.splice(0,ids.length,...people.map(p=>p.id))
     teams.splice(0,teams.length,...people.map((_,i)=>i<Math.ceil(count/2)?0:1))
     for(let i=people.length;i<count;i++)teams.push(i<Math.ceil(count/2)?0:1)
   }
   const game=r.mode==='District'?district.start({ids,teams,count,size:r.size,area:r.area,skill:r.skill,transport:r.transport,seed:++serial}):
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
     if(accounts.suspended(p.account)){leave(p);sessions.delete(data.key);throw Error('Profile suspended')}
     p.checkedAt=tick+20
   }
   const r=p.room,q=r?.members.get(id)
   if(tick>=(p.window??0)){p.window=tick+20;p.actions=0;p.signals=0}
   check(++p.actions<=40,'Slow down')
   if(op==='voice')check(++p.signals<=12,'Slow down')
   p.seen=tick
   if(['challenge','identify','profile','guest','equip'].includes(op)){
     check(accounts&&!r,'Leave the room first')
     if(op==='guest'){p.account=null;p.nonce=null;return {id:p.id}}
     if(op==='challenge'){
       check(tick>=(p.loginAt??0),'Slow down')
       p.loginAt=tick+20
       p.nonce='BRL device login v1 '+randomBytes(32).toString('hex')
       p.expires=tick+400
       return {nonce:p.nonce}
     }
     if(op==='identify'){
       const nonce=p.nonce
       p.nonce=null
       check(nonce&&tick<p.expires,'Challenge expired')
       p.account=accounts.identify(data.pub,data.proof,nonce);p.checkedAt=tick+20
     }
     check(p.account,'Sign in first')
     if(op==='equip')accounts.equip(p.account,data.outfit)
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
       join(p,room);p.party=!!data.party
     }else{
       const {mode,size,cap}=data,live=mode==='District'
       check(data.featured===undefined||data.featured===true&&live&&op==='queue'&&district?.featured,'Invalid featured queue')
       const area=live?(data.featured?featured().area:data.area):undefined,skill=live?data.skill??1:undefined
       check(['Royale','FFA','TDM'].includes(mode)||objectiveMode(mode)||live&&district&&size<=4&&cap<=16&&district.known(area)&&[0,1,2].includes(skill))
       check(Number.isInteger(size)&&size>=1&&size<=5)
       check([8,10,16,32,50,100].includes(cap)&&cap>=size*2)
       const open=op==='queue',transport=live&&data.transport===true
       let room=open&&[...rooms.values()].find(x=>x.public&&!x.game&&x.mode===mode&&x.area===area&&x.skill===skill&&!!x.transport===transport&&x.size===size&&x.cap===cap&&x.members.size<cap&&!x.bans.has(p.id)&&!x.excluded.has(p.account)&&[...x.members.values()].every(m=>allowed(p,m)))
       if(!room){
         room={code:code(),mode,size,cap,area,skill,transport,host:p.id,public:open,members:new Map(),bans:new Set(),excluded:new Set()}
         rooms.set(room.code,room)
       }
       join(p,room);p.party=!open
     }
   }else if(op==='party'){
     check(r&&r.host===p.id&&!r.game&&!r.public&&r.members.size<=r.size&&r.mode!=='FFA','Party must fit a single squad')
     r.public=true
     for(const m of r.members.values())m.party=true
   }else if(op==='leave')leave(p)
   else if(op==='start'){
     check(r&&p.id===r.host&&(!r.game||r.game.state.winner!==null),'Only the host can start a new match')
     start(r)
   }else if(op==='poll'){
     const c=data.input
     if(data.duty&&r?.game?.receive&&data.round===r.round)r.game.receive(p.id,data.duty)
     if(r?.game&&c&&data.round===r.round&&Number.isSafeInteger(data.seq)&&data.seq>p.seq){
       check([c.dx,c.dz,c.yaw].every(Number.isFinite))
       check(['fire','open','reload'].every(k=>c[k]===undefined||typeof c[k]==='boolean'))
       p.seq=data.seq;p.last=tick
       p.input={dx:c.dx,dz:c.dz,yaw:c.yaw,fire:c.fire===true,open:c.open===true,reload:c.reload===true}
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
       check(r.host===p.id);r.bans.add(id);if(q.account)r.excluded.add(q.account);leave(q)
     }else check(false)
   }
   const room=p.room
   if(!room)return {id:p.id}
   // Spread background refresh over the second instead of sending every
   // recipient an entire roster on the same four ticks.
   const compact=op==='poll'&&room.game&&tick<p.refresh&&!data.roster&&!p.voice
   if(!compact)p.refresh=tick+20-(tick+Number(p.id.slice(1)))%20
   return {id:p.id,signed:!!p.account,round:room.round,code:room.code,host:room.host,public:room.public,mode:room.mode,size:room.size,area:room.area,
     roster:compact?undefined:[...room.members.values()].map(m=>({id:m.id,
       ...(p.account&&m.account&&p!==m?accounts.friendship(p.account,m.account):{friend:p.friends.has(m.id),ask:p.asks.has(m.id)}),
       muted:p.mute.has(m.id),blocked:p.block.has(m.id),voice:m.voice&&allowed(p,m)&&!p.mute.has(m.id)&&!m.mute.has(p.id)})),
     waiting:room.public&&!room.game?{
       need:Math.max(0,room.size*2-room.members.size),
       ...(room.mode==='District'&&room.members.size>=room.size*2&&district.available?.()===false?{busy:true}:{}),
       seconds:room.members.size<room.size*2?0:Math.max(0,Math.ceil(((room.ready??tick+80)-tick)/20))
     }:undefined,
     loading:room.game?.report&&!room.game.report(p.id)&&room.game.state.winner===null||undefined,
     reports:compact?undefined:room.host===p.id?reports.filter(m=>m.room===room.code):[],
     creditError:room.creditError||undefined,ranked:!!room.ranked,
     clip:data.seenReplay!==room.round?room.game?.replay?.():undefined,
     messages:p.messages.splice(0),game:room.game?.report?undefined:room.game?.state,duty:room.game?.report?.(p.id,data.round===room.round?data.duty?.loot:undefined),ack:p.seq,tick}
 }
 function advance(){
   tick++
   if(tick%20===0)arrivals=0
   if(accounts&&tick%72000===0){
     try{accounts.prune()}catch{console.warn('Report expiry deferred')}
   }
   for(const [key,p] of sessions){
     if(p.account&&p.room&&tick>=p.checkedAt){
       let suspended=true
       try{suspended=accounts.suspended(p.account)}catch{}
       if(suspended){leave(p);sessions.delete(key);continue}
       p.checkedAt=tick+20
     }
     if(tick-p.seen===61){p.voice=false;p.messages=p.messages.filter(m=>m.type!=='voice')}
     if(tick-p.seen>600){leave(p);sessions.delete(key)}
   }
   for(const r of rooms.values()){
     if(!r.game){
       if(r.public&&r.members.size>=r.size*2){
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
       r.ranked=null
       for(const member of r.members.values())leave(member)
       continue
     }
     const inputs={}
     for(const p of r.members.values())if(tick-p.last<=5)inputs[p.id]=p.input
     r.game.step(inputs)
     if(r.ranked&&r.game.state.winner!==null){
       try{accounts.finish(r)}catch{r.creditError=true;r.ranked=null}
     }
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
