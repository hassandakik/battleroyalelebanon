// Online rooms on a district page. The lobby markup is shared with the arena.
import {rooms} from './rooms.js'
import {link} from './link.js'
import {placeOf,connected} from './region.js'
import {address} from './atlas.js'
const $=id=>document.getElementById(id),saved='brl.room.1'
export const hosted=()=>document.querySelector('meta[name=rooms]')?.content==='on'||['localhost','127.0.0.1'].includes(location.hostname)&&location.protocol==='http:'
export function deploy(area,{begin,playing,stop,notify,pausedUpdate}){
 let live=null,round=null,ping=null
 document.body.classList.add('district')
 $('servers').hidden=false;$('localInfo').hidden=true
 function panel(title){
   $('panel').hidden=false;$('home').hidden=true;$('lobby').hidden=false
   $('headline').textContent=title;$('panel').scrollTop=0
   const on=net.connected()
   $('createOptions').hidden=on;$('members').hidden=!on;$('backBattle').hidden=on
   $('continue').hidden=!on||!net.live()
 }
 const title='District rooms · '+(area<connected?'':area>=200?'Lebanon · ':'South Lebanon · ')+placeOf(area).name
 const settings=()=>({mode:'District',size:Math.min(4,+$('squad').value),cap:16,area,skill:$('skill').selectedIndex})
 const net=rooms(settings,()=>null,()=>{},()=>{live=null;round=null;stop();panel(title)},m=>{ping={...m,until:performance.now()+6000};notify(m.from+' marked a spot')},{
   outgoing:()=>live?.outgoing(),
   receive(s,id,code){
     if(code!==round){
       round=code;ping=null;live=link(id,s)
       if(s.winner===null)$('lobby').hidden=true,$('home').hidden=false,begin(live)
     }else live?.receive(s)
     if(!playing())pausedUpdate()
   },
   // An invite can point at another town. Keep the session across the page load.
   move(to,session){
     sessionStorage.setItem(saved,JSON.stringify(session))
     location.assign(address(to))
   },area
 })
 $('online').onclick=()=>panel(title)
 $('backBattle').onclick=()=>{$('lobby').hidden=true;$('home').hidden=false;$('online').focus()}
 $('continue').onclick=()=>{$('lobby').hidden=true;$('home').hidden=false;if(live)begin(live,true)}
 const mark=()=>{if(playing()&&$('pingOpt').checked&&live?.state.players.find(p=>p.id===live.id)?.hp>0)net.ping()}
 addEventListener('keydown',e=>{if(e.code==='KeyP'&&!e.repeat)mark()})
 $('mark').onclick=()=>{$('mark').blur();mark()}
 $('online').hidden=false
 try{
   const session=JSON.parse(sessionStorage.getItem(saved))
   sessionStorage.removeItem(saved)
   if(session?.key){panel(title);net.resume(session)}
 }catch{}
 return {
   panel,shutdown:net.shutdown,connected:net.connected,
   ping:()=>ping&&ping.until>performance.now()?ping:null,
   draw(){$('mark').hidden=!(live&&$('pingOpt').checked)},
   finished(text){panel(text);$('continue').hidden=true},
   paused(){panel('Match continues')}
 }
}
