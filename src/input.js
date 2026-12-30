import {walk} from './drill.js'
import {stickVector,stickSprint} from './stick.js'
// Let browser and OS chords take precedence over in-game bindings.
export const shortcut=e=>e.altKey||e.ctrlKey||e.metaKey
export const plainEscape=e=>e.code==='Escape'&&!e.shiftKey&&!shortcut(e)
// Pointer presses already act immediately. Native clicks cover keyboard and assistive input.
export function activateButton(button,activate){
  button.onclick=e=>{if(!e.detail&&!shortcut(e))activate()}
  button.onkeydown=e=>{if(e.repeat&&e.key==='Enter')e.preventDefault()}
}
// A new screen orientation invalidates the old HUD and aim coordinates.
export const onRotate=reset=>globalThis.matchMedia?.('(orientation: portrait)').addEventListener?.('change',reset)
export function controls(canvas,active,sensitivity){
  const keys=new Set(),stick=document.querySelector('#stick'),knob=stick.firstElementChild
  let x=0,z=0,yaw=0,pitch=0,moveId,lookId,lastX,lastY,jump=false,keyJump=false
  let guide=false,sprint=false,mouseDrag=false
  const heading=()=>Math.round(yaw*1e4)/1e4
  function look(dx,dy){
    const k=.00055*sensitivity()
    yaw-=dx*k
    if(dy)guide=false
    pitch=Math.max(-1.45,Math.min(1.45,pitch-dy*k))
  }
  addEventListener('keydown',e=>{
    if(shortcut(e)){keys.clear();keyJump=false;return}
    if(!active())return
    if(e.code==='Space'){
      if(e.target?.closest?.('button:focus-visible'))return
      e.preventDefault()
    }
    if(e.repeat)return
    keys.add(e.code)
    if(e.code==='Space')keyJump=true
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  let freshLock=false
  // Mouse events report each button transition, even during a chord.
  canvas.onmousedown=e=>{
    if(e.button||e.sourceCapabilities?.firesTouchEvents||!active()||lookId!=null||document.pointerLockElement)return
    mouseDrag=true;lastX=e.clientX;lastY=e.clientY
  }
  addEventListener('mouseup',e=>{if(!e.button)mouseDrag=false})
  addEventListener('mousemove',e=>{
    // Ignore the synthetic cursor warp produced on pointer-lock entry.
    if(freshLock&&document.pointerLockElement===canvas){
      freshLock=false
      if(Math.hypot(e.movementX,e.movementY)>80)return
    }
    if(!active())return
    if(document.pointerLockElement===canvas)look(e.movementX,e.movementY)
    else if(mouseDrag&&!document.pointerLockElement&&(e.buttons&1)){
      look(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY
    }
  })
  function beginLook(e){
    if(e.button||e.pointerType==='mouse'||mouseDrag||!active()||lookId!=null||document.pointerLockElement)return
    lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY
    e.currentTarget.setPointerCapture(lookId)
  }
  canvas.onpointerdown=beginLook
  const trigger=document.querySelector('#trigger')
  trigger.onpointermove=canvas.onpointermove=e=>{
    if(lookId===e.pointerId&&!document.pointerLockElement){
      if(e.pointerType==='pen'&&!(e.buttons&1)){endLook(e);return}
      look(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY
    }
  }
  function endLook(e){if(e.pointerId===lookId)lookId=null}
  trigger.onpointercancel=canvas.onpointercancel=canvas.onlostpointercapture=endLook
  addEventListener('pointerup',endLook)
  addEventListener('pointercancel',e=>{if(e.pointerType==='mouse')mouseDrag=false})
  trigger.addEventListener('lostpointercapture',endLook)
  function drag(e){
    if(moveId!==e.pointerId)return
    const b=stick.getBoundingClientRect()
    const travel=b.width/3
    ;[x,z]=stickVector(e.clientX-b.x-b.width/2,e.clientY-b.y-b.height/2,travel)
    sprint=stickSprint(x,z,sprint)
    knob.style.transform='translate('+x*(travel-2)+'px,'+z*(travel-2)+'px)'
  }
  stick.onpointerdown=e=>{
    if(e.button||!active()||moveId!=null)return
    moveId=e.pointerId;stick.setPointerCapture(moveId);drag(e)
  }
  stick.onpointermove=drag
  stick.onpointercancel=e=>stick.onlostpointercapture(e)
  stick.onlostpointercapture=e=>{if(e&&e.pointerId!==moveId)return;x=z=0;sprint=false;moveId=null;knob.style.transform=''}
  addEventListener('pointerup',e=>stick.onlostpointercapture(e))
  const jumpButton=document.querySelector('#jump')
  const requestJump=()=>{if(active())jump=true}
  jumpButton.onpointerdown=e=>{if(!e.button)requestJump()}
  activateButton(jumpButton,requestJump)
  function clearPointers(){
    jump=mouseDrag=false;lookId=null;stick.onlostpointercapture()
  }
  onRotate(clearPointers)
  return {
    beginLook,yaw:heading,requestJump,
    face(angle){yaw=angle;pitch=-.19;guide=true},
    follow(angle){jump=keyJump=false;yaw+=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))*.12},
    prepareLock(){freshLock=true},
    clear(reset=false){
      keys.clear();keyJump=false;clearPointers()
      if(reset){yaw=pitch=0;guide=false}
    },
    orient(camera,descent){
      if(guide&&descent!==undefined)pitch=-.19-.64*descent
      camera.rotation.set(pitch,yaw,0,'YXZ')
    },
    // Rounded so a command survives transport exactly.
    sample(){
      const round=v=>Math.round(Math.max(-1,Math.min(1,v))*100)/100
      const a=round(x+keys.has('KeyD')-keys.has('KeyA')),b=round(z+keys.has('KeyS')-keys.has('KeyW'))
      const command={a,b,run:keys.has('ShiftLeft')||keys.has('ShiftRight')||sprint,yaw:heading(),jump:jump||keyJump}
      jump=keyJump=false
      return command
    },
    update(sim){walk(sim,this.sample())}
  }
}
