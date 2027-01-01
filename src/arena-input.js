import {activateButton,bindMovementStick,controllerInput,onRotate,plainEscape,releaseChordCapture,shortcut} from './input.js'
import {stickVector} from './stick.js'
// A tap must survive until a simulation tick (or the next room poll).
// Only the pointer that began a hold may steer it or end it.
export function arenaInput(active,player,aim,pause){
 const $=id=>document.getElementById(id)
 const pad=$('movePad'),trigger=$('shoot'),hold=$('arenaUse'),canvas=$('view').querySelector('canvas')
 const controller=controllerInput(.25)
 const keys=new Set(),queued=new Set(),useKeys=new Set()
 const pressed=code=>keys.has(code)||queued.has(code)
 const clearKeys=()=>{keys.clear();queued.clear();useKeys.clear()}
 // Undefined means no queued shot. Null queues the Fire button's auto-aim.
 let dx=0,dz=0,mouse,fire,tapAim,deployed=false,open=false,reload=false,using=null
 const releaseStick=bindMovementStick(pad,active,e=>{
   const b=pad.getBoundingClientRect()
   const travel=b.width*.32
   ;[dx,dz]=stickVector(e.clientX-b.x-b.width/2,e.clientY-b.y-b.height/2,travel)
   pad.firstChild.style.transform='translate('+dx*travel+'px,'+dz*travel+'px)'
 },()=>{dx=dz=0;pad.firstChild.style.transform=''})
 function clearPointers(){
   releaseStick();fire=using=null;mouse=null
   tapAim=undefined;open=reload=false
 }
 onRotate(clearPointers)
 function clear(){clearKeys();clearPointers();controller.clear()}
 function release(e){
   if(fire==='mouse'?e.pointerType==='mouse':e.pointerId===fire){
     fire=null
     if(e.type!=='pointerup'){tapAim=undefined;open=false}
   }
   if(e.pointerId===using)using=null
 }
 // Plant and defuse need a continuous hold: E, the Use button or pad A.
 function pressUse(e){
   if(!active()||hold.hidden||e.button||using!=null)return
   using=e.pointerId;hold.setPointerCapture(using)
 }
 hold.onpointerdown=pressUse
 hold.onpointermove=e=>{
   if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return
   if(!(e.buttons&1)){
     if(e.pointerId===using)using=null
     releaseChordCapture(e)
   }else if(e.button===0)pressUse(e)
 }
 hold.onblur=()=>useKeys.clear()
 hold.oncontextmenu=e=>e.preventDefault()
 // A standard-layout controller: left stick moves, right stick aims, the
 // right trigger fires, X reloads and A opens the chute or holds Use.
 for(const type of ['pointerup','pointercancel','lostpointercapture'])addEventListener(type,release)
 // Pointerup follows the last mouse button, not necessarily the trigger.
 addEventListener('mouseup',e=>{if(e.button===0&&fire==='mouse')fire=null})
 function target(e){
   mouse={x:e.clientX/innerWidth*2-1,y:1-e.clientY/innerHeight*2}
 }
 function triggerAction(p){
   mouse=null
   if(p.y)open=true
   else tapAim=null
 }
 activateButton(trigger,()=>{
   const p=player()
   if(active()&&p?.hp)triggerAction(p)
 })
 function press(e){
   const p=player()
   if(!active()||e.button!==0||fire!=null||!p?.hp)return
   fire=e.pointerType==='mouse'||e.type==='mousedown'?'mouse':e.pointerId
   if(e.type!=='mousedown')e.currentTarget.setPointerCapture(e.pointerId)
   deployed=e.currentTarget===trigger&&!!p.y
   if(e.currentTarget===trigger)triggerAction(p)
   else{target(e);tapAim=mouse}
 }
 for(const control of [canvas,trigger]){
   control.addEventListener('pointerdown',press)
   // Primary presses during any mouse chord have no pointerdown.
   control.addEventListener('mousedown',e=>{
     if((e.buttons&~1)&&!e.sourceCapabilities?.firesTouchEvents)press(e)
   })
   // End capture at primary release so another control can receive the next press.
   control.addEventListener('pointermove',e=>{
     const pen=e.pointerType==='pen'
     if(!pen&&e.pointerType!=='mouse')return
     if(!(e.buttons&1)){
       if((pen?e.pointerId:'mouse')===fire)fire=null
       releaseChordCapture(e)
     }else if(pen&&e.button===0)press(e)
   })
   control.oncontextmenu=e=>{if(active())e.preventDefault()}
 }
 canvas.addEventListener('pointermove',e=>{
   if(active()&&(e.pointerId===fire||(fire==null||fire==='mouse')&&e.pointerType==='mouse'))target(e)
 })
 $('arenaReload').onclick=()=>{if(active())reload=true}
 addEventListener('keydown',e=>{
   if(!e.repeat&&plainEscape(e))return pause()
   if(!active())return
   if(shortcut(e))return clearKeys()
   if(e.target===hold&&!hold.hidden&&(e.code==='Space'||e.code==='Enter')){
     e.preventDefault()
     if(!e.repeat)useKeys.add(e.code)
     return
   }
   if(e.code==='Space'){
     if(e.target?.closest?.('button:focus-visible'))return
     e.preventDefault()
   }
   if(e.repeat)return
   if(e.code==='Space'||e.code==='KeyJ'||e.code==='KeyR')queued.add(e.code)
   keys.add(e.code)
 })
 addEventListener('keyup',e=>{keys.delete(e.code);useKeys.delete(e.code)})
 function command(){
   const p=player()
   const playing=!!p&&active()
   const g=controller.read(playing)
   if(!playing)return {dx:0,dz:0,yaw:p?.yaw||0}
   const axis=i=>Math.abs(g?.axes[i])>.25?g.axes[i]:0,down=i=>!!g?.buttons[i]?.pressed
   const rx=axis(2),rz=axis(3)
   const autoAim=pressed('KeyJ')||down(7)&&!rx&&!rz
   const tapped=tapAim!==undefined
   const pointer=tapped&&fire==null?tapAim:mouse
   const action={dx:dx+keys.has('KeyD')-keys.has('KeyA')+axis(0),dz:dz+keys.has('KeyS')-keys.has('KeyW')+axis(1),
     fire:fire!=null&&!deployed||tapped||autoAim||down(7),open:open||pressed('Space')||down(0),reload:reload||pressed('KeyR')||down(2),
     use:!hold.hidden&&(using!=null||useKeys.size>0)||keys.has('KeyE')||down(0),
     yaw:rx||rz?Math.atan2(rx,rz):aim(p,autoAim?null:pointer)}
   queued.clear();tapAim=undefined;open=reload=false
   return action
 }
 return {clear,command}
}
