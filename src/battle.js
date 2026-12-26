import {callouts} from './callouts.js'
import {effects} from './effects.js'
import {practice} from './practice.js'
import {arena} from './arena.js'
import {match,walls} from './round.js'
import {rooms} from './rooms.js'
const $=id=>document.getElementById(id)
function text(id,s){if($(id).textContent!==s)$(id).textContent=s}
export function battle(scene,camera,render,restore,touch){
 const view=arena(scene,camera),record=practice()
 let session,state,id,net,raf,previous,acc=0,seed=961,ping,frameTime=0,prior
 const coach=callouts($('coach'),$('caption'),$('coachStatus'),undefined,$('cueVolume'))
 const audio=effects($('battleVolume'),$('volumeReadout'))
 const keys=new Set()
 let dx=0,dz=0,mouse,held=false,tap=false,open=false
 const me=()=>state?.players.find(p=>p.id===id)
 const settings=()=>({size:$('format').value==='FFA'?1:+$('squad').value,mode:$('format').value,skill:$('skill').selectedIndex,cap:10})
 function clear(){
   keys.clear();held=tap=open=false;dx=dz=0;mouse=null
   $('movePad').firstChild.style.transform=''
 }
 function command(){
   const p=me()
   if(!p||!raf)return {dx:0,dz:0,yaw:p?.yaw||0}
   const action={dx:dx+keys.has('KeyD')-keys.has('KeyA'),dz:dz+keys.has('KeyS')-keys.has('KeyW'),
     fire:held||tap||keys.has('KeyJ'),open:open||keys.has('Space'),reload:keys.has('KeyR'),yaw:view.aim(p,keys.has('KeyJ')?null:mouse,state)}
   tap=open=false
   return action
 }
 function panel(title){
   coach.clear();audio.pause();cancelAnimationFrame(raf);raf=0;clear()
   $('panel').hidden=false;$('combatHUD').hidden=true
   $('home').hidden=true;$('lobby').hidden=false
   text('headline',title)
   $('panel').scrollTop=0
   const paused=session&&state.winner===null
   $('createOptions').hidden=!!paused||!!net?.connected()
   $('continue').hidden=!paused&&!net?.live()
   $('members').hidden=!net?.connected()
   $('solo').textContent=state?.winner!=null?'Rematch →':'Drop with bots →'
   $('resumeSolo').hidden=!paused
   $('backBattle').hidden=!!net?.connected()
 }
 function quit(){
   view.hide();session=state=null;ping=null
   $('lobby').hidden=true;$('home').hidden=false
   restore()
 }
 function pause(){if(raf)panel(session?'Paused':'Room · match continues')}
 function radar(){
   const g=$('zoneMap').getContext('2d')
   g.clearRect(0,0,140,164)
   g.save();g.translate(70,82);g.scale(3.6,3.6)
   g.fillStyle='#78909e'
   for(const [x,z,w,d] of walls)g.fillRect(x-w,z-d,w*2,d*2)
   if(state.mode==='Royale'){
     g.strokeStyle='#56ddff';g.lineWidth=.55;g.beginPath();g.arc(0,0,state.radius,0,Math.PI*2);g.stroke()
   }
   for(const p of state.players)if(p.hp){
     g.fillStyle=p===me()?'white':p.team===me().team?'#39ffd1':'#ff7653'
     g.beginPath();g.arc(p.x,p.z,p===me()?1.25:.72,0,Math.PI*2);g.fill()
   }
   g.restore()
 }
 function draw(now){
   const dt=Math.min(.25,(now-previous)/1000)
   previous=now
   if(session){
     acc+=dt
     while(acc>=.05){session.step({[id]:command()});acc-=.05}
   }
   const p=me()
   if(!p)return panel('Player unavailable')
   const alive=state.players.filter(q=>q.hp).length,royale=state.mode==='Royale'
   if(ping&&ping.until<now)ping=null
   // Interpolate remote motion for one network interval. Scores and hits always
   // come directly from the latest authoritative frame.
   const fraction=Math.min(1,(now-frameTime)/100)
   let scene=state
   if(!session&&prior&&fraction>=0&&fraction<1){
     const players=state.players.map((q,i)=>{
       const a=prior.players[i]
       if(!a||!a.hp||!q.hp||a.id!==q.id||Math.hypot(q.x-a.x,q.z-a.z)>2)return q
       const lerp=k=>a[k]+fraction*(q[k]-a[k])
       return {...q,x:lerp('x'),z:lerp('z'),y:lerp('y')}
     })
     scene={...state,players}
   }
   view.draw(scene,scene.players.find(q=>q.id===id),dt,ping)
   const weather=render(dt)
   audio.update(state,p,weather.rain);coach.update(state,p);radar()
   const zone=state.t<120?'Closing in '+Math.ceil((120-state.t)/20)+'s':'Ring '+Math.ceil(state.radius)+' m'
   const action=p.y?(p.chute?'Gliding':'Free fall')+' · '+Math.ceil(p.y)+' m':royale?(p.hp&&Math.hypot(p.x,p.z)>state.radius?'Outside · move in':zone):'First to 12 · '+Math.ceil((2400-state.t)/20)+'s'
   text('roundStatus',(royale?alive+' alive':'Score '+state.scores[p.team])+' · '+p.kills+(p.kills===1?' kill':' kills')+'\n'+action)
   text('ammo',!p.hp?royale?'Spectating':'Respawning':p.hp+' HP  /  '+(p.reload?'Reloading':p.ammo+' rounds'))
   text('shoot',p.y?'Chute':'Fire')
   $('micLive').hidden=!$('voiceOpt').checked
   $('combatHUD').classList.toggle('danger',!!(p.hp&&royale&&Math.hypot(p.x,p.z)>state.radius))
   $('ammo').classList.toggle('hit',!!(p.shot?.hit&&state.t-p.shot.t<=4))
   const event=state.events[0]
   text('feed',$('roomError').dataset.offline?'Reconnecting…':ping?ping.from+' pinged':event&&state.t-event.t<55?event.by+' → '+event.id:'')
   if(state.winner!==null)return finish()
   raf=requestAnimationFrame(draw)
 }
 function finish(){
   const p=me()
   const title=state.winner<0?'Draw':p.team===state.winner?'Victory':'Defeat'
   if(session)record.finish(state)
   panel(title+' · '+p.kills+(p.kills===1?' kill':' kills'))
 }
 function play(){
   if(raf)return
   clear();audio.start(state.t);previous=performance.now();acc=0
   $('panel').hidden=true;$('combatHUD').hidden=false
   $('movePad').hidden=!touch()
   raf=requestAnimationFrame(draw)
 }
 $('battle').onclick=()=>{record.refresh();panel('Last squad standing')}
 $('backBattle').onclick=quit
 $('resumeSolo').onclick=$('continue').onclick=play
 $('roundPause').onclick=pause
 $('micLive').onclick=()=>{
   $('voiceOpt').checked=false
   $('voiceOpt').dispatchEvent(new Event('change'))
   $('micLive').hidden=true
 }
 $('format').onchange=()=>{
   $('squad').disabled=$('format').value==='FFA'
   text('solo',$('format').value==='Royale'?'Drop with bots →':'Play with bots →')
 }
 $('solo').onclick=()=>{
   const cfg=settings(),count=cfg.mode==='Royale'?Math.floor(10/cfg.size)*cfg.size:10
   id='You';session=match({...cfg,count,ids:[id],seed:seed++})
   state=session.state;play()
 }
 const local=['localhost','127.0.0.1'].includes(location.hostname)&&location.protocol==='http:'
 $('servers').hidden=!local;$('localInfo').hidden=local
 if(local)net=rooms(settings,command,(s,who,fresh)=>{
   prior=fresh?null:state;frameTime=performance.now()
   id=who;session=null;state=s
   if(fresh){ping=null;play()}
   else if(!raf&&s.winner!==null&&prior?.winner===null)finish()
 },()=>{session=state=null;view.hide();panel('Last squad standing');restore()},m=>{ping={...m,until:performance.now()+4000}})
 addEventListener('keydown',e=>{
   if(!raf)return
   if(e.code==='Escape')return pause()
   if(e.code==='Space'){e.preventDefault();open=true}
   if(e.code==='KeyJ'&&!e.repeat)tap=true
   keys.add(e.code)
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 addEventListener('blur',clear)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 const pad=$('movePad'),trigger=$('shoot'),canvas=$('view').querySelector('canvas')
 let finger
 function move(e){
   if(finger!==e.pointerId)return
   const b=pad.getBoundingClientRect()
   dx=e.clientX-b.x-b.width/2;dz=e.clientY-b.y-b.height/2
   const length=Math.max(37,Math.hypot(dx,dz))
   dx/=length;dz/=length
   pad.firstChild.style.transform='translate('+dx*32+'px,'+dz*32+'px)'
 }
 pad.onpointerdown=e=>{finger=e.pointerId;pad.setPointerCapture(finger);move(e)}
 pad.onpointermove=move
 pad.onlostpointercapture=()=>{dx=dz=0;finger=null;pad.firstChild.style.transform=''}
 trigger.onpointerdown=e=>{
   trigger.setPointerCapture(e.pointerId);mouse=null
   if(me().y)open=true
   else held=tap=true
 }
 trigger.onlostpointercapture=()=>{held=false}
 canvas.addEventListener('pointermove',e=>{
   if(raf&&e.pointerType==='mouse')mouse={x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2}
 })
 canvas.addEventListener('pointerdown',e=>{if(raf&&e.button===0)held=tap=true})
 addEventListener('pointerup',e=>{if(e.pointerType==='mouse')held=false})
 return {active:()=>!!raf}
}
