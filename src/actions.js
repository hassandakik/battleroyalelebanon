import {names} from './loadout.js'
import {range} from './range.js'
import {fleet} from './fleet.js'
import {streamer} from './stream.js'

const $=id=>document.getElementById(id)
const keys={KeyV:'view',KeyC:'crouch',KeyQ:'vault',KeyR:'reload',KeyF:'take',KeyB:'pack',
  KeyH:'heal',KeyG:'plate',KeyZ:'aim',KeyT:'ride',KeyN:'seat',KeyX:'recover'}
const write=(el,value)=>{if(el.textContent!==value)el.textContent=value}
export function actions(level,sim,input,camera,active,touch){
 let held=false,tap=false,brake=false,notice=0
 const notify=message=>{notice=54;write($('message'),message)}
 const combat=range(level.scene,sim,!!level.site,notify)
 const stream=level.streaming?streamer(level,sim):null
 stream?.(sim.position())
 const cars=level.site?fleet(level,sim,notify):null
 const driving=()=>cars?.current
 const enabled=()=>active()&&!combat.state.eliminated
 const act=key=>{
   if(!enabled())return
   if(key==='ride'&&cars){
     $('pack').hidden=true
     if(driving())cars.exit()
     else {cars.enter();if(driving())input.face(driving().yaw)}
     return
   }
   if(key==='recover'){cars?.recover();return}
   if(driving()){if(key==='seat')cars.change();return}
   if(key==='view'){
     const view=$('viewMode')
     view.value=view.value==='First person'?'Third person':'First person'
     view.dispatchEvent(new Event('change'))
   }
   if(key==='pack'){held=tap=false;$('pack').hidden=!$('pack').hidden}
   if(key==='take')combat.pickup()
   if(key==='vault'&&!sim.vault(input.yaw()))notify('Face a low obstacle at arm’s length')
   if(key==='crouch'&&!sim.crouch(!sim.crouched()))notify('No headroom')
   combat.state.action(key)
 }
 for(const b of document.querySelectorAll('[data-do]')){
   b.onclick=()=>{b.blur();act(b.dataset.do)}
 }
 const slots=[]
 for(const [item,name] of Object.entries(names)){
   const b=document.createElement('button')
   b.onclick=()=>{b.blur();if(enabled()&&!driving())combat.drop(item)}
   $('slots').append(b);slots.push({b,name,item})
 }
 addEventListener('keydown',e=>{
   if(!enabled()||e.repeat)return
   if(keys[e.code])act(keys[e.code])
   if(e.code==='KeyJ'){tap=true;held=true}
   if(e.code==='Space'&&driving())brake=true
   if(!$('pack').hidden&&/^Digit[1-5]$/.test(e.code))slots[+e.code.at(-1)-1].b.click()
 })
 addEventListener('keyup',e=>{if(e.code==='KeyJ')held=false;if(e.code==='Space')brake=false})
 const canvas=$('view').querySelector('canvas')
 canvas.addEventListener('pointerdown',e=>{
   if(!enabled()||e.pointerType!=='mouse')return
   if(e.button===0&&document.pointerLockElement===canvas){held=true;tap=true}
   if(e.button===2)act('aim')
 })
 addEventListener('pointerup',e=>{if(e.pointerType==='mouse')held=false})
 canvas.oncontextmenu=e=>e.preventDefault()
 $('trigger').onpointerdown=e=>{
   e.preventDefault()
   $('trigger').setPointerCapture(e.pointerId)
   if(driving())brake=true
   else {held=true;tap=true}
 }
 $('trigger').onlostpointercapture=()=>{held=brake=false}
 function clear(){held=tap=brake=false;$('pack').hidden=true}
 function reset(){
   clear();combat.reset();cars?.reset();notice=0
   $('message').textContent=''
   stream?.(sim.position())
 }
 return {
   combat,cars,clear,reset,driving,
   tick(lastStep=true){
     const v=driving()
     if(combat.state.eliminated)return
     if(v){
       const {a,b}=input.axes()
       cars.tick(-Math.max(-1,Math.min(1,b)),Math.max(-1,Math.min(1,a)),brake,combat.state)
       input.follow(v.yaw)
     }else input.update(sim)
     stream?.(sim.position())
     // A new press belongs to the current instant, never to earlier catch-up ticks.
     combat.tick(camera,(tap?lastStep:held)&&$('pack').hidden,!!v)
     if(lastStep)tap=false
     if(notice&&!--notice)write($('message'),'')
   },
   draw(show,third){
     const v=driving(),s=combat.state
     const fov=show&&s.aim&&!v?35:70
     if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
     $('playUI').hidden=!show
     combat.render(camera,third,show&&!v)
     if(!show)return
     if(v)cars.camera(camera)
     $('reticle').hidden=!!v
     $('reticle').classList.toggle('hit',combat.hit>0)
     $('actions').hidden=!touch()
     $('trigger').hidden=!touch()
     $('zoom').hidden=!touch()||!!v||!s.bag.optic||!$('pack').hidden
     if($('zoom').getAttribute('aria-pressed')!==String(s.aim)){
       $('zoom').setAttribute('aria-pressed',String(s.aim))
       $('bagZoom').setAttribute('aria-pressed',String(s.aim))
     }
     $('jump').hidden=!!v
     $('footActions').hidden=!!v
     $('wheelActions').hidden=!v
     $('ride').hidden=!cars
     $('quickRide').hidden=!cars||(!v&&!cars.nearby())
     write($('quickRide'),v?'Exit · T':'Ride · T')
     write($('trigger'),v?'Brake':'Fire')
     write($('health'),v?v.kind+'   '+Math.round(Math.abs(v.speed)*3.6)+' km/h   ·   '+v.hp+'%   ·   '+(v.seat?'Seat '+(v.seat+1):'Driver'):'HP '+s.hp+'   /   ARM '+s.armor+'   ·   '+combat.score+' down'+(sim.crouched()?' · Crouched':''))
     write($('rounds'),v?'N  Seat    X  Recover':s.reload?'Reloading…':s.heal?'Healing…':s.mag+' / '+s.bag.ammo+(s.bag.optic?'   2×':'')+(s.bag.grip?'   GRIP':''))
     const near=!v&&combat.nearby()
     if(!notice)write($('message'),near?'F · Collect supplies':sim.crouched()?'Crouched':'')
     if(!$('pack').hidden){
       slots.forEach(({b,name,item},i)=>{b.disabled=!s.bag[item];write(b,(i+1)+'   '+name+' × '+s.bag[item]+'  −')})
     }
   }
 }
}
