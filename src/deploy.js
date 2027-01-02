import {shortcut} from './input.js'
import {timeout} from './recovery.js'
// Online rooms on a district page. The lobby markup is shared with the arena.
import {rooms} from './rooms.js'
import {link} from './link.js'
import {placeOf,connected,national,known} from './region.js'
import {address} from './atlas.js'
import {mode as roundsMode,title as roundsTitle} from './sabotage3d.js'
import {order,heard} from './marker.js'
import {modes as bouts} from './skirmish.js'
const $=id=>document.getElementById(id),saved='brl.room.1'
export const hosted=()=>document.querySelector('meta[name=rooms]')?.content==='on'
export function deploy(area,{begin,playing,stop,notify,pausedUpdate,release}){
 let live=null,round=null,ping=null,schedule=null,retry=0,checking=false,closed=false
 // The squad marker as the room last told it, and a count of its changes.
 let squad={at:null,n:0},waiting=null,sentAt=-1e9,timer=0
 const caption=$('featuredStatus'),button=$('featuredQueue')
 $('featured').hidden=false
 async function updateFeatured(){
   if(closed||$('panel').hidden||$('lobby').hidden||$('createOptions').hidden)return
   const now=performance.now(),seconds=schedule?Math.ceil((schedule.until-now)/1000):0
   button.disabled=seconds<=0
   caption.textContent=seconds>0?placeOf(schedule.area).name+' · '+Math.floor(seconds/60)+'m '+seconds%60+'s · Next: '+placeOf(schedule.next).name:checking||now>=retry?'Checking featured deployment…':'Featured deployment unavailable'
   if(checking||now<retry)return
   checking=true
   try{
     const response=await fetch('/featured',{signal:timeout(3000)})
     if(!response.ok)throw Error('Unavailable')
     const {area,next,remaining}=await response.json()
     if(closed)return
     if(![area,next].every(i=>i>=national&&known(i))||!Number.isFinite(remaining)||remaining<=0||remaining>1200000)throw Error('Invalid schedule')
     const time=performance.now()
     schedule={area,next,until:time+remaining}
     retry=Math.min(time+60000,schedule.until)
     updateFeatured()
   }catch{
     if(closed)return
     schedule=null;retry=performance.now()+10000
     caption.textContent='Featured deployment unavailable'
     button.disabled=true
   }finally{checking=false}
 }
 const featuredTimer=setInterval(updateFeatured,1000)
 document.body.classList.add('district')
 $('servers').hidden=false;$('localInfo').hidden=true
 const plant=()=>area<connected&&$('royaleMode').value===roundsMode
 // Free for all or Team deathmatch, when one of them is chosen in the Battle list.
 const bout=()=>area<connected&&bouts[$('royaleMode').value]?$('royaleMode').value:''
 function panel(title,focus='headline'){
   $('panel').hidden=false;$('home').hidden=true;$('lobby').hidden=false
   $('headline').textContent=title.startsWith('District rooms')&&(plant()||bout())?(plant()?roundsTitle:bouts[bout()].title)+' rooms · '+placeOf(area).name:title;$('panel').scrollTop=0
   $('squad').disabled=plant()||!!bout()
   // Ranked play is battle royale only.
   $('rankedQueue').hidden=plant()||!!bout()
   const on=net.connected()
   $('createOptions').hidden=on;$('members').hidden=!on;$('backBattle').hidden=on
   $('continue').hidden=!on||!net.live()
   $(focus==='continue'&&$('continue').hidden?'headline':focus).focus({preventScroll:true})
   if(!on)retry=0
   updateFeatured()
 }
 const title='District rooms · '+(area<connected?'':area>=200?'Lebanon · ':'South Lebanon · ')+placeOf(area).name
 // A room for Sabotage 3D holds ten people on two teams and fills with bots.
 // So does one for Free for all or Team deathmatch, for as many minutes as the host chose.
 const settings=()=>plant()?{mode:'District',size:1,cap:10,area,plant:true,skill:$('skill').selectedIndex}:
   bout()?{mode:'District',size:1,cap:10,area,bout:bout(),minutes:+$('royaleClock').value,skill:$('skill').selectedIndex}:
   {mode:'District',size:Math.min(4,+$('squad').value),cap:16,area,transport:true,skill:$('skill').selectedIndex}
 const net=rooms(settings,()=>null,()=>{},()=>{live=null;round=null;stop();panel(title)},m=>{
   // A ping may carry the squad marker: set on the map, or taken away.
   const news=heard(m)
   if(news.ping){ping={...m,until:performance.now()+6000};notify(m.from+' marked a spot');return}
   squad={at:news.marker,n:squad.n+1}
   if(m.from!==live?.id)notify(m.from+(news.marker?' set the squad marker':' removed the squad marker'))
 },{
   outgoing:()=>live?.outgoing(),
   receive(s,id,code){
     if(code!==round){
       round=code;ping=null;squad={at:null,n:squad.n+1};live=link(id,s)
       if(s.winner===null)$('lobby').hidden=true,$('home').hidden=false,begin(live)
     }else live?.receive(s)
     if(!playing())pausedUpdate()
   },
   // An invite can point at another town. Keep the session across the page load.
   move(to,session){
     sessionStorage.setItem(saved,JSON.stringify(session))
     location.assign(address(to))
   },area
 },offline=>{live?.connection(offline);release()})
 $('online').onclick=()=>panel(title)
 $('backBattle').onclick=()=>{$('lobby').hidden=true;$('home').hidden=false;$('online').focus()}
 $('continue').onclick=()=>{$('lobby').hidden=true;$('home').hidden=false;if(live)begin(live,true)}
 const mark=()=>{if(playing()&&$('pingOpt').checked&&live?.state.players.find(p=>p.id===live.id)?.hp>0)net.ping()}
 addEventListener('keydown',e=>{if(e.code==='KeyP'&&!e.repeat&&!shortcut(e))mark()})
 $('mark').onclick=()=>{$('mark').blur();mark()}
 $('online').hidden=false
 try{
   const session=JSON.parse(sessionStorage.getItem(saved))
   sessionStorage.removeItem(saved)
   if(session?.key){panel(title);net.resume(session)}
 }catch{}
 return {
   panel,shutdown(){closed=true;clearInterval(featuredTimer);net.shutdown()},connected:net.connected,
   ping:()=>ping&&ping.until>performance.now()?ping:null,
   // The squad marker in a room travels with the pings, to squad mates who
   // have them on. False when this browser keeps them off: the marker then
   // stays on this screen only.
   mark(point){
     if(!live||!$('pingOpt').checked)return false
     // The room takes one ping a second from each person: a marker moved
     // sooner than that is sent when it may be, and only the last one.
     waiting=order(point)
     const wait=sentAt+1000-performance.now()
     if(!timer)timer=setTimeout(()=>{
       timer=0
       if(live&&waiting){sentAt=performance.now();net.ping(waiting)}
       waiting=null
     },Math.max(0,wait))
     return true
   },
   squad:()=>squad,
   draw(){$('mark').hidden=!(live&&$('pingOpt').checked)},
   finished(text){panel(text);$('continue').hidden=true},
   paused(){panel('Match continues','continue')}
 }
}
