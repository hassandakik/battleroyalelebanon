// A tap must survive until a simulation tick (or the next room poll).
// Only the pointer that began a hold may steer it or end it.
export function arenaInput(active,player,aim,pause){
 const $=id=>document.getElementById(id)
 const pad=$('movePad'),trigger=$('shoot'),canvas=$('view').querySelector('canvas')
 const keys=new Set()
 let dx=0,dz=0,mouse,stick,fire,deployed=false,tap=false,open=false,reload=false
 function center(){
   dx=dz=0;stick=null;pad.firstChild.style.transform=''
 }
 function clear(){
   keys.clear();center();fire=null;mouse=null
   tap=open=reload=false
 }
 function move(e){
   if(stick!==e.pointerId)return
   const b=pad.getBoundingClientRect()
   dx=e.clientX-b.x-b.width/2;dz=e.clientY-b.y-b.height/2
   const travel=b.width*.32,length=Math.hypot(dx,dz)
   if(length<5)dx=dz=0
   const norm=Math.max(travel,length)
   dx/=norm;dz/=norm
   pad.firstChild.style.transform='translate('+dx*travel+'px,'+dz*travel+'px)'
 }
 pad.onpointerdown=e=>{
   if(!active()||stick!=null)return
   stick=e.pointerId;pad.setPointerCapture(stick);move(e)
 }
 pad.onpointermove=move
 function release(e){
   if(e.pointerId===stick)center()
   if(e.pointerId===fire){
     fire=null
     if(e.type==='pointercancel')tap=open=false
   }
 }
 for(const type of ['pointerup','pointercancel','lostpointercapture'])addEventListener(type,release)
 function target(e){
   mouse={x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2}
 }
 canvas.addEventListener('pointermove',e=>{
   if(active()&&(e.pointerId===fire||fire==null&&e.pointerType==='mouse'))target(e)
 })
 function press(e){
   if(!active()||e.button!==0||fire!=null||!player()?.hp)return
   fire=e.pointerId
   e.currentTarget.setPointerCapture(fire)
   deployed=e.currentTarget===trigger&&!!player().y
   if(e.currentTarget===trigger){
     mouse=null
     if(player().y){open=true;return}
   }else target(e)
   tap=true
 }
 canvas.addEventListener('pointerdown',press)
 trigger.onpointerdown=press
 $('arenaReload').onclick=()=>{if(active())reload=true}
 addEventListener('keydown',e=>{
   if(!active())return
   if(e.code==='Escape')return pause()
   if(e.code==='Space'){e.preventDefault();open=true}
   if(e.code==='KeyJ'&&!e.repeat)tap=true
   if(e.code==='KeyR'&&!e.repeat)reload=true
   keys.add(e.code)
 })
 addEventListener('keyup',e=>keys.delete(e.code))
 addEventListener('blur',clear)
 addEventListener('pagehide',pause)
 document.addEventListener('freeze',pause)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 function command(){
   const p=player()
   if(!p||!active())return {dx:0,dz:0,yaw:p?.yaw||0}
   const action={dx:dx+keys.has('KeyD')-keys.has('KeyA'),dz:dz+keys.has('KeyS')-keys.has('KeyW'),
     fire:fire!=null&&!deployed||tap||keys.has('KeyJ'),open:open||keys.has('Space'),reload:reload||keys.has('KeyR'),
     yaw:aim(p,keys.has('KeyJ')?null:mouse)}
   tap=open=reload=false
   return action
 }
 return {clear,command}
}
