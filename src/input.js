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
export function releaseChordCapture(e){
  const control=e.currentTarget
  if(control.hasPointerCapture(e.pointerId))control.releasePointerCapture(e.pointerId)
}
export function bindJumpButton(button,activate){
  button.onpointerdown=e=>{if(!e.button)activate()}
  // The primary press can arrive as a move during a mouse or pen chord.
  button.onpointermove=e=>{
    if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return
    if(!(e.buttons&1))releaseChordCapture(e)
    else if(e.button===0)activate()
  }
  button.oncontextmenu=e=>e.preventDefault()
  // The press has already acted. Without this the finger's click goes to
  // whatever takes the button's place: leaving the transport on a phone held
  // sideways opened the bag, whose button appears where Jump was.
  button.ontouchend=e=>{if(e.cancelable)e.preventDefault()}
  activateButton(button,activate)
}
export function bindMovementStick(pad,active,move,center){
  let pointer=null
  function release(e){
    if(e&&e.pointerId!==pointer)return
    pointer=null;center()
  }
  function press(e){
    if(e.button||!active()||pointer!=null)return
    pointer=e.pointerId;pad.setPointerCapture(pointer);move(e)
  }
  pad.onpointerdown=press
  // While another button is held, primary transitions arrive as pointermove.
  pad.onpointermove=e=>{
    const chord=e.pointerType==='mouse'||e.pointerType==='pen'
    if(chord&&!(e.buttons&1)){
      release(e);releaseChordCapture(e)
    }
    else if(pointer===e.pointerId)move(e)
    else if(chord&&e.button===0)press(e)
  }
  pad.onpointercancel=pad.onlostpointercapture=release
  pad.oncontextmenu=e=>{if(active())e.preventDefault()}
  addEventListener('pointerup',release)
  return release
}
// The first connected controller with the standard layout, or null.
export function gamepad(){
  // Embedded pages can deny gamepad access through Permissions Policy.
  try{
    for(const p of globalThis.navigator?.getGamepads?.()||[])if(p?.connected&&p.mapping==='standard')return p
  }catch{}
  return null
}
// After a suspension or device change, wait for a neutral sample before taking control.
export function controllerInput(zone){
  let index,id,ready=false
  const clear=()=>{ready=false}
  addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index===index)clear()})
  function read(active){
    const pad=active?gamepad():null
    if(!pad){clear();return null}
    if(pad.index!==index||pad.id!==id){index=pad.index;id=pad.id;clear()}
    if(!ready&&(pad.axes.some(v=>Math.abs(v)>zone)||pad.buttons.some(b=>b.pressed)))return null
    ready=true
    return pad
  }
  return {read,clear}
}
export const deadzone=v=>Math.abs(v)<.18?0:Math.max(-1,Math.min(1,(v-Math.sign(v)*.18)/.82))
export function controls(canvas,active,sensitivity,inverted=()=>false){
  const controller=controllerInput(.18)
  const keys=new Set(),stick=document.querySelector('#stick'),knob=stick.firstElementChild
  let x=0,z=0,yaw=0,pitch=0,lookId,lastX,lastY,jump=false,keyJump=false,quiet=false
  let guide=false,sprint=false,mouseDrag=false,padJump=false
  const heading=()=>Math.round(yaw*1e4)/1e4
  function look(dx,dy){
    const k=.00055*sensitivity()
    yaw-=dx*k
    if(dy)guide=false
    pitch=Math.max(-1.45,Math.min(1.45,pitch-(inverted()?-dy:dy)*k))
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
    // L switches between a normal walk and a quiet one at half speed.
    if(e.code==='KeyL')quiet=!quiet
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
    const pen=e.pointerType==='pen'
    if(pen&&!(e.buttons&1)){
      endLook(e)
      if(e.currentTarget===canvas)releaseChordCapture(e)
      return
    }
    if(lookId===e.pointerId&&!document.pointerLockElement){
      look(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY
    }
    // Recontact during a barrel hold is a move event. Fire owns its own press.
    else if(pen&&e.button===0&&e.currentTarget===canvas)beginLook(e)
  }
  function endLook(e){if(e.pointerId===lookId)lookId=null}
  trigger.onpointercancel=canvas.onpointercancel=canvas.onlostpointercapture=endLook
  addEventListener('pointerup',endLook)
  addEventListener('pointercancel',e=>{if(e.pointerType==='mouse')mouseDrag=false})
  trigger.addEventListener('lostpointercapture',endLook)
  const releaseStick=bindMovementStick(stick,active,e=>{
    const b=stick.getBoundingClientRect()
    const travel=b.width/3
    ;[x,z]=stickVector(e.clientX-b.x-b.width/2,e.clientY-b.y-b.height/2,travel)
    sprint=stickSprint(x,z,sprint)
    knob.style.transform='translate('+x*(travel-2)+'px,'+z*(travel-2)+'px)'
  },()=>{x=z=0;sprint=false;knob.style.transform=''})
  const jumpButton=document.querySelector('#jump')
  const requestJump=()=>{if(active())jump=true}
  bindJumpButton(jumpButton,requestJump)
  function clearPointers(){
    jump=mouseDrag=false;lookId=null;releaseStick()
  }
  onRotate(clearPointers)
  return {
    beginLook,yaw:heading,requestJump,readController:controller.read,
    face(angle){yaw=angle;pitch=-.19;guide=true},
    follow(angle){jump=keyJump=false;yaw+=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))*.12},
    prepareLock(){freshLock=true},
    clear(reset=false){
      keys.clear();keyJump=padJump=false;clearPointers();controller.clear()
      if(reset){yaw=pitch=0;guide=false}
    },
    // A small correction to where the player looks, for aim help.
    nudge(turn,lift){yaw+=turn;pitch=Math.max(-1.45,Math.min(1.45,pitch+lift))},
    orient(camera,descent){
      if(guide&&descent!==undefined)pitch=-.19-.64*descent
      camera.rotation.set(pitch,yaw,0,'YXZ')
    },
    // Rounded so a command survives transport exactly.
    sample(pad=controller.read(active())){
      const round=v=>Math.round(Math.max(-1,Math.min(1,v))*100)/100
      // Left stick moves, right stick looks, A jumps, a full push or L3 runs.
      let px=0,pz=0,padRun=false
      if(pad){
        px=deadzone(pad.axes[0]||0);pz=deadzone(pad.axes[1]||0)
        const rx=deadzone(pad.axes[2]||0),ry=deadzone(pad.axes[3]||0)
        if(rx||ry)look(rx*Math.abs(rx)*46,ry*Math.abs(ry)*30)
        padRun=!!pad.buttons[10]?.pressed||Math.hypot(px,pz)>.95
        const held=!!pad.buttons[0]?.pressed
        if(held&&!padJump)jump=true
        padJump=held
      }else padJump=false
      const run=keys.has('ShiftLeft')||keys.has('ShiftRight')||sprint||padRun,soft=quiet&&!run?.5:1
      const a=round(x+px+(keys.has('KeyD')-keys.has('KeyA'))*soft),b=round(z+pz+(keys.has('KeyS')-keys.has('KeyW'))*soft)
      const command={a,b,run,yaw:heading(),jump:jump||keyJump}
      jump=keyJump=false
      return command
    },
    update(sim){walk(sim,this.sample())},
    quiet:()=>quiet
  }
}
