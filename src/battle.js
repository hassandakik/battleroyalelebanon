import {arenaMotion} from './arena-motion.js'
import {arenaInput} from './arena-input.js'
import {callouts} from './callouts.js'
import {effects} from './effects.js'
import {practice} from './practice.js'
import {arena} from './arena.js'
import {mapPainter} from './radar.js'
import {match} from './round.js'
import {rooms} from './rooms.js'
import {hosted} from './deploy.js'
const $=id=>document.getElementById(id)
function text(id,s){if($(id).textContent!==s)$(id).textContent=s}
export function battle(scene,camera,render,restore,touch,fail){
 const view=arena(scene,camera),record=practice()
 let session,state,id,net,raf,previous,acc=0,seed=961,ping,frameTime=0,prior
 const coach=callouts($('coach'),$('caption'),$('coachStatus'),undefined,$('cueVolume'))
 const audio=effects($('battleVolume'),$('volumeReadout'))
 const me=()=>state?.players.find(p=>p.id===id)
 const settings=()=>({size:$('format').value==='FFA'?1:+$('squad').value,mode:$('format').value,skill:$('skill').selectedIndex,cap:10})
 const {clear,command}=arenaInput(()=>!!raf,me,(p,mouse)=>view.aim(p,mouse,state),pause)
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
 const radar=mapPainter($('zoneMap')),motion=arenaMotion()
 function draw(now){
   try{frame(now)}catch(error){fail(error)}
 }
 function frame(now){
   const dt=Math.max(0,Math.min(.25,(now-previous)/1000))
   previous=now
   if(session){
     acc+=dt
     while(acc>=.05){
       if(acc<.10)motion.remember(state)
       session.step({[id]:command()});acc-=.05
     }
   }
   const p=me()
   if(!p)return panel('Player unavailable')
   const royale=state.mode==='Royale'
   let alive=0
   if(royale)for(const q of state.players)if(q.hp)alive++
   if(ping&&ping.until<now)ping=null
   const scene=session?motion.sample(state,p,acc/.05):
     motion.sample(state,p,(now-frameTime)/100,prior?.players??null)
   view.draw(scene,scene.players.find(q=>q.id===id),dt,ping)
   const weather=render(dt)
   audio.update(state,p,weather.rain);coach.update(state,p);radar(state,p,ping)
   const zone=state.t<120?'Closing in '+Math.ceil((120-state.t)/20)+'s':'Ring '+Math.ceil(state.radius)+' m'
   const action=p.y?(p.chute?'Gliding':'Free fall')+' · '+Math.ceil(p.y)+' m':royale?(p.hp&&Math.hypot(p.x,p.z)>state.radius?'Outside · move in':zone):'First to 12 · '+Math.ceil((2400-state.t)/20)+'s'
   text('roundStatus',(royale?alive+' alive':'Score '+state.scores[p.team])+' · '+p.kills+(p.kills===1?' kill':' kills')+'\n'+action)
   text('ammo',!p.hp?royale?'Spectating':'Respawning':p.hp+' HP  /  '+(p.reload?'Reloading':p.ammo+' rounds'))
   $('arenaReload').hidden=!!p.y||!p.hp||!touch()
   $('arenaReload').disabled=!!p.reload||p.ammo===24
   const bar=p.reload?100*(1-p.reload/34):100*p.ammo/24
   const ammo=$('ammo')
   const value=Math.round(bar)+'%'
   if(ammo.style.getPropertyValue('--fill')!==value)ammo.style.setProperty('--fill',value)
   ammo.classList.toggle('loading',!!p.reload)
   ammo.classList.toggle('low',p.ammo<=6&&!p.reload)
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
   motion.reset();prior=null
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
   ping=null;id='You';session=match({...cfg,count,ids:[id],seed:seed++})
   state=session.state;play()
 }
 const local=hosted()
 $('servers').hidden=!local;$('localInfo').hidden=local
 if(local)net=rooms(settings,command,(s,who,fresh)=>{
   prior=fresh?null:state;frameTime=performance.now()
   id=who;session=null;state=s
   if(fresh){ping=null;play()}
   else if(!raf&&s.winner!==null&&prior?.winner===null)finish()
 },()=>{session=state=null;view.hide();panel('Last squad standing');restore()},m=>{ping={...m,until:performance.now()+4000}})
 // Arrived here from an invite opened on a district page.
 if(local)try{
   const s=JSON.parse(sessionStorage.getItem('brl.room.1'))
   sessionStorage.removeItem('brl.room.1')
   if(s?.key){record.refresh();panel('Last squad standing');net.resume(s)}
 }catch{}
 function shutdown(){
   cancelAnimationFrame(raf);raf=0
   net?.shutdown()
   audio.pause();coach.clear();clear()
   $('combatHUD').hidden=$('lobby').hidden=true
 }
 return {active:()=>!!raf,shutdown}
}
