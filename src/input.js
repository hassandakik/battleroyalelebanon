import {walk} from './drill.js'
export function controls(canvas,active,sensitivity){
  const keys=new Set(),stick=document.querySelector('#stick'),knob=stick.firstElementChild
  let x=0,z=0,yaw=0,pitch=0,moveId,lookId,lastX,lastY,jump=false
  let guide=false
  const heading=()=>Math.round(yaw*1e4)/1e4
  function look(dx,dy){
    const k=.00055*sensitivity()
    yaw-=dx*k
    if(dy)guide=false
    pitch=Math.max(-1.45,Math.min(1.45,pitch-dy*k))
  }
  addEventListener('keydown',e=>{
    if(!active()||e.target?.closest?.('button:focus-visible'))return
    keys.add(e.code)
    if(e.code==='Space'){e.preventDefault();if(!e.repeat)jump=true}
  })
  addEventListener('keyup',e=>keys.delete(e.code))
  let freshLock=false
  addEventListener('mousemove',e=>{
    // Ignore the synthetic cursor warp produced on pointer-lock entry.
    if(freshLock&&document.pointerLockElement===canvas){
      freshLock=false
      if(Math.hypot(e.movementX,e.movementY)>80)return
    }
    if(active()&&document.pointerLockElement===canvas)look(e.movementX,e.movementY)
  })
  canvas.onpointerdown=e=>{
    if(!active()||lookId!=null||document.pointerLockElement)return
    lookId=e.pointerId;lastX=e.clientX;lastY=e.clientY
    canvas.setPointerCapture(lookId)
  }
  canvas.onpointermove=e=>{
    if(lookId===e.pointerId&&!document.pointerLockElement){
      look(e.clientX-lastX,e.clientY-lastY);lastX=e.clientX;lastY=e.clientY
    }
  }
  canvas.onlostpointercapture=e=>{if(e.pointerId===lookId)lookId=null}
  function drag(e){
    if(moveId!==e.pointerId)return
    const b=stick.getBoundingClientRect()
    x=e.clientX-b.x-60;z=e.clientY-b.y-60
    const norm=Math.max(40,Math.hypot(x,z))
    if(Math.hypot(x,z)<5)x=z=0
    x/=norm;z/=norm
    knob.style.transform='translate('+x*38+'px,'+z*38+'px)'
  }
  stick.onpointerdown=e=>{
    if(moveId!=null)return
    moveId=e.pointerId;stick.setPointerCapture(moveId);drag(e)
  }
  stick.onpointermove=drag
  stick.onpointercancel=e=>stick.onlostpointercapture(e)
  canvas.onpointercancel=canvas.onlostpointercapture
  stick.onlostpointercapture=e=>{if(e&&e.pointerId!==moveId)return;x=z=0;moveId=null;knob.style.transform=''}
  document.querySelector('#jump').onpointerdown=()=>{jump=true}
  return {
    yaw:heading,
    face(angle){yaw=angle;pitch=-.19;guide=true},
    follow(angle){jump=false;yaw+=Math.atan2(Math.sin(angle-yaw),Math.cos(angle-yaw))*.12},
    prepareLock(){freshLock=true},
    clear(reset=false){
      keys.clear();jump=false;lookId=null;stick.onlostpointercapture()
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
      const command={a,b,run:keys.has('ShiftLeft')||keys.has('ShiftRight')||Math.hypot(x,z)>.94,yaw:heading(),jump}
      jump=false
      return command
    },
    update(sim){walk(sim,this.sample())}
  }
}
