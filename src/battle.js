import {arenaMotion} from './arena-motion.js'
import {arenaInput} from './arena-input.js'
import {callouts} from './callouts.js'
import {effects} from './effects.js'
import {practice} from './practice.js'
import {arena} from './arena.js'
import {mapPainter} from './radar.js'
import {match,liveMode,sabotage,usable} from './round.js'
import {rooms} from './rooms.js'
import {hosted} from './deploy.js'
import {frameWindow} from './performance.js'
const $=id=>document.getElementById(id)
function text(id,s){if($(id).textContent!==s)$(id).textContent=s}
export function battle(scene,camera,render,restore,touch,fail){
 const view=arena(scene,camera),record=practice()
 const frameRate=frameWindow(),reloadButton=$('arenaReload'),useButton=$('arenaUse'),micButton=$('micLive'),voiceOpt=$('voiceOpt')
 let session,state,id,net,raf,previous,acc=0,seed=961,ping,frameTime=0,prior,replayFrame=0
 const coach=callouts($('coach'),$('caption'),$('coachStatus'),undefined,$('cueVolume'))
 const audio=effects($('battleVolume'),$('volumeReadout'))
 const me=()=>state?.players.find(p=>p.id===id)
 const settings=()=>({size:$('format').value==='FFA'?1:+$('squad').value,mode:$('format').value,skill:$('skill').selectedIndex,cap:10})
 const {clear,command}=arenaInput(()=>!!raf&&(session||!net?.offline()),me,(p,mouse)=>view.aim(p,mouse,state),pause)
 function panel(title,focus='headline'){
   coach.clear();audio.pause();cancelAnimationFrame(raf);cancelAnimationFrame(replayFrame);raf=replayFrame=0;clear()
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
   $('watchReplay').hidden=state?.winner==null||!state.replay
   $(focus).focus({preventScroll:true})
 }
 function quit(){
   $('zoneMap').hidden=$('ammo').hidden=$('shoot').hidden=false
   view.hide();session=state=null;ping=null
   $('lobby').hidden=true;$('home').hidden=false
   restore()
   $('battle').focus()
 }
 function pause(){
   if(replayFrame)finish(false)
   else if(raf){
     panel(session?'Paused':'Room · match continues',session?'resumeSolo':'continue')
   }
 }
 const radar=mapPainter($('zoneMap')),motion=arenaMotion()
 function draw(now){
   try{frame(now)}catch(error){fail(error)}
 }
 // Sabotage: side, round wins and round, then what to do right now. Both
 // lines stay within 27 characters so they clear the map on a narrow phone.
 function showSabotage(p){
   const s=state.sabotage,c=s.charge,attacking=p.team===s.attackers,site='AB'[c.site]
   const ready=!s.pause&&state.winner===null&&usable(s,p),stem=c.planted?'Defus':'Plant',label=c.planted?'Defuse':stem
   const percent=Math.floor(s.progress*100/(c.planted?sabotage.defuse:sabotage.plant))+'%'
   const order=s.by===p.id?stem+'ing '+percent:
     s.by?s.by+' '+stem.toLowerCase()+'ing '+percent:
     ready?(touch()?'Hold '+label:'Hold E to '+label.toLowerCase()):
     c.planted?(attacking?'Guard site ':'Defuse at ')+site:
     attacking?(c.carrier===p.id?'Plant at A or B':c.carrier?c.carrier+' has the charge':'Recover the charge'):
     c.carrier?'Defend A and B':'Charge dropped'
   const action=s.pause||state.winner!==null?(s.last.team===p.team?'Round won · ':'Round lost · ')+
     {defused:'charge defused',detonated:'detonation',eliminated:'elimination',time:'time ran out'}[s.last.how]:
     order+' · '+(c.planted&&!s.by?'Fuse ':'')+Math.ceil(s.clock/20)+'s'
   text('roundStatus',(attacking?'Attack ':'Defend ')+state.scores[p.team]+' – '+state.scores[1-p.team]+' · Round '+s.round+'\n'+action)
   const hidden=!ready||!touch()
   if(hidden&&document.activeElement===useButton)$('roundStatus').focus({preventScroll:true})
   if(useButton.hidden!==hidden)useButton.hidden=hidden
   if(!hidden)text('arenaUse',label)
 }
 function showRound(p,royale){
   if(state.sabotage)return showSabotage(p)
   if(!useButton.hidden)useButton.hidden=true
   let alive=0
   if(royale)for(const q of state.players)if(q.hp)alive++
   const zone=state.t<120?'Closing in '+Math.ceil((120-state.t)/20)+'s':'Ring '+Math.ceil(state.radius)+' m'
   const objective=state.objective
   const goal=objective?(objective.contested?'Contested':objective.team===p.team?'Securing':objective.team===null?'Move to the marked zone':'Enemy controls the zone')+(state.mode==='Relay'?' · Capture '+Math.floor((objective.progress||0)*100/80)+'%':'')+' · First to 30':'First to 12'
   const action=p.y?(p.chute?'Gliding':'Free fall')+' · '+Math.ceil(p.y)+' m':royale?(p.hp&&Math.hypot(p.x,p.z)>state.radius?'Outside · move in':zone):goal+' · '+Math.ceil((2400-state.t)/20)+'s'
   const score=objective?state.scores[p.team]+' – '+state.scores[1-p.team]:'Score '+state.scores[p.team]
   text('roundStatus',(royale?alive+' alive':score)+' · '+p.kills+(p.kills===1?' kill':' kills')+'\n'+action)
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
   if(ping&&ping.until<now)ping=null
   const scene=session?motion.sample(state,p,acc/.05):
     motion.sample(state,p,(now-frameTime)/100,prior?.players??null)
   view.draw(scene,scene.players.find(q=>q.id===id),dt,ping)
   const weather=render(dt,frameRate.sample(now))
   audio.update(state,p,weather.rain);coach.update(state,p);radar(state,p,ping)
   showRound(p,royale)
   text('ammo',!p.hp?royale||state.sabotage?'Spectating':'Respawning':p.hp+' HP  /  '+(p.reload?'Reloading':p.ammo+' rounds'))
   // Reassigning these reflected attributes sends mutations even when set.
   const reloadHidden=!!p.y||!p.hp||!touch(),reloadDisabled=!!p.reload||p.ammo===24
   if(reloadButton.hidden!==reloadHidden)reloadButton.hidden=reloadHidden
   if(reloadButton.disabled!==reloadDisabled)reloadButton.disabled=reloadDisabled
   const bar=p.reload?100*(1-p.reload/34):100*p.ammo/24
   const ammo=$('ammo')
   const value=Math.round(bar)+'%'
   if(ammo.style.getPropertyValue('--fill')!==value)ammo.style.setProperty('--fill',value)
   ammo.classList.toggle('loading',!!p.reload)
   ammo.classList.toggle('low',p.ammo<=6&&!p.reload)
   text('shoot',p.y?'Chute':'Fire')
   const micHidden=!voiceOpt.checked
   if(micButton.hidden!==micHidden)micButton.hidden=micHidden
   $('combatHUD').classList.toggle('danger',!!(p.hp&&royale&&Math.hypot(p.x,p.z)>state.radius))
   $('ammo').classList.toggle('hit',!!(p.shot?.hit&&state.t-p.shot.t<=4))
   const event=state.events[0]
   text('feed',$('roomError').dataset.offline?'Reconnecting…':ping?ping.from+' pinged':event&&state.t-event.t<55?event.note||event.by+' → '+event.id:'')
   if(state.winner!==null)return finish()
   raf=requestAnimationFrame(draw)
 }
 function finish(award=true){
   const p=me()
   const title=state.winner<0?'Draw':p.team===state.winner?'Victory':'Defeat'
   if(award&&session){state.replay=session.replay();record.finish(state)}
   panel(title+(state.sabotage?' '+state.scores[p.team]+' – '+state.scores[1-p.team]:'')+' · '+p.kills+(p.kills===1?' kill':' kills'),!award&&state.replay?'watchReplay':'headline')
 }
 $('watchReplay').onclick=()=>{
   const clip=state?.replay
   if(!clip?.frames?.length||raf||replayFrame)return
   const frames=clip.frames,first=frames[0].t,last=frames.at(-1).t
   let start,index=0,previous
   $('panel').hidden=true;$('combatHUD').hidden=false
   $('movePad').hidden=$('arenaReload').hidden=$('arenaUse').hidden=$('micLive').hidden=$('signal').hidden=true
   $('zoneMap').hidden=$('ammo').hidden=$('shoot').hidden=true
   text('roundStatus','Final elimination')
   text('feed',clip.by+' → '+clip.victim)
   $('roundStatus').focus({preventScroll:true})
   function replay(now){
     try{
       start??=now;previous??=now
       const target=first+(now-start)/70
       while(index+1<frames.length&&frames[index+1].t<=target)index++
       const frame=frames[index],p=frame.players.find(q=>q.id===clip.by)
       view.draw({mode:'Replay',radius:0,...frame},p,Math.min(.05,(now-previous)/1000))
       render(0)
       previous=now
       if(target>last+13){finish(false);return}
       replayFrame=requestAnimationFrame(replay)
     }catch(error){fail(error)}
   }
   replayFrame=requestAnimationFrame(replay)
 }
 function play(){
   if(raf||replayFrame)return
   if(document.hidden){panel(session?'Paused':'Room · match continues');return}
   $('zoneMap').hidden=$('ammo').hidden=$('shoot').hidden=false
   motion.reset();prior=null
   clear();audio.start(state.t);previous=performance.now();acc=0;frameRate.reset(previous)
   $('panel').hidden=true;$('combatHUD').hidden=false
   $('signal').hidden=!$('pingOpt').checked
   $('movePad').hidden=!touch()
   const p=me()
   if(p)showRound(p,state.mode==='Royale')
   $('roundStatus').focus({preventScroll:true})
   raf=requestAnimationFrame(draw)
 }
 // A still of the drop behind the menu. Drawing canopies, rifles, rings and a
 // tracer here compiles their shaders before the player's first seconds.
 function backdrop(){
   const {state}=match({count:10,ids:['You'],seed}),list=state.players
   for(const [i,p] of list.entries()){p.chute=i%2<1;p.y=p.chute?9:0}
   list[1].shot={x:0,z:0,t:0}
   try{view.draw(state,list[0],0);render(0)}catch(error){fail(error)}
 }
 $('battle').onclick=()=>{record.refresh();panel('Last squad standing');backdrop()}
 $('backBattle').onclick=quit
 $('resumeSolo').onclick=$('continue').onclick=play
 $('roundPause').onclick=pause
 $('micLive').onclick=()=>{
   $('voiceOpt').checked=false
   $('voiceOpt').dispatchEvent(new Event('change'))
   $('micLive').hidden=true
 }
 $('format').onchange=()=>{
   const mode=$('format').value
   $('squad').disabled=mode==='FFA'
   $('joinLive').hidden=!(local&&liveMode(mode))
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
 },()=>{session=state=null;view.hide();panel('Last squad standing');restore()},m=>{ping={...m,until:performance.now()+4000}},null,clear)
 // Arrived here from an invite opened on a district page.
 if(local)try{
   const s=JSON.parse(sessionStorage.getItem('brl.room.1'))
   sessionStorage.removeItem('brl.room.1')
   if(s?.key){record.refresh();panel('Last squad standing');net.resume(s)}
 }catch{}
 function shutdown(){
   cancelAnimationFrame(raf);cancelAnimationFrame(replayFrame);raf=replayFrame=0
   net?.shutdown()
   audio.pause();coach.clear();clear()
   $('combatHUD').hidden=$('lobby').hidden=true
 }
 function redraw(){
   if(!view.visible())return false
   // Keep the camera and frozen arena pose after a backing-store resize.
   render(0)
   return true
 }
 function pointerChanged(){
   if(!raf)return
   clear()
   $('movePad').hidden=!touch()
 }
 return {active:()=>!!(raf||replayFrame),pause,redraw,pointerChanged,shutdown}
}
