import {drawSight,normalFov,opticFov} from './sight.js'
import {lockMouse} from './recovery.js'
import {names} from './loadout.js'
import {range} from './range.js'
import {fleet} from './fleet.js'
import {streamer} from './stream.js'
import {theatre} from './theatre.js'
import {walk} from './drill.js'
import {load} from './link.js'
import {activateButton,bindJumpButton,onRotate,plainEscape,releaseChordCapture,shortcut} from './input.js'

const $=id=>document.getElementById(id)
const keys={KeyV:'view',KeyC:'crouch',KeyQ:'vault',KeyR:'reload',KeyF:'take',KeyB:'pack',
  KeyH:'heal',KeyG:'plate',KeyZ:'aim',KeyT:'ride',KeyN:'seat',KeyX:'recover'}
const write=(el,value)=>{if(el.textContent!==value)el.textContent=value}
// Reflect visibility only when it changes. Reassigning a present hidden
// attribute each frame still sends mutation records to the browser.
const hide=(el,hidden)=>{if(el.hidden!==hidden)el.hidden=hidden}
export function actions(level,sim,input,camera,active,touch,quality){
 let tap=false,keyTap=false,brakeTap=false,pointerBrakeTap=false,notice=0,triggerId=null
 const fire=new Set(),brakes=new Set()
 function releaseBrakeKeys(){
   brakes.delete('Enter');brakes.delete('Space');brakeTap=false
 }
 function release(){
   fire.clear();brakes.clear();triggerId=null;tap=keyTap=brakeTap=pointerBrakeTap=false
 }
 const notify=message=>{notice=54;write($('message'),message)}
 const combat=range(level.scene,sim,!!level.site,notify)
 const bearings=combat.targets.map(()=>{
   const arrow=document.createElement('div')
   arrow.className='bearing';arrow.hidden=true
   arrow.setAttribute('aria-hidden','true')
   $('playUI').append(arrow)
   return arrow
 })
 let cars=null,drawn
 const viewer=level.viewer?level.viewer(sim,(dx,dz)=>{cars?.shift(dx,dz);combat.shift(dx,dz)}):level.streaming?streamer(level,sim):null
 const stream=viewer&&(p=>viewer(p,drawn=quality()))
 stream?.(sim.position())
 cars=level.site?fleet(level,sim,notify):null
 const driving=()=>cars?.current
 let fight=null
 const enabled=()=>active()&&!document.hidden&&!combat.state.eliminated
 const pack=$('pack'),done=$('packDone'),trigger=$('trigger'),canvas=$('view').querySelector('canvas')
 let restoreLock=false,unlockPending=false
 function setPack(open,resume=true){
   if(pack.open===open)return
   release();input.clear()
   if(open){
     restoreLock=document.pointerLockElement===canvas
     pack.hidden=false;pack.showModal()
     if(restoreLock){
       unlockPending=true
       document.exitPointerLock()
     }
   }else{
     pack.close();pack.hidden=true
     if(restoreLock&&resume&&!touch()){input.prepareLock();lockMouse(canvas)}
     restoreLock=false
   }
 }
 function closeInventory(){
   if(!pack.open)return false
   setPack(false)
   return true
 }
 // Pointer lock changes are queued, even when B is pressed twice quickly.
 function inventoryUnlock(){
   const pending=unlockPending
   unlockPending=false
   return pending||pack.open
 }
 pack.oncancel=e=>{e.preventDefault();closeInventory()}
 const act=key=>{
   if(!enabled())return
   if(pack.open&&!['pack','heal','plate','aim','view','ride'].includes(key))return
   if(fight?.boarded||fight?.falling&&!['pack','view'].includes(key))return
   // The room server performs the same action on its own copy.
   if(fight?.link&&['ride','recover','seat','vault','crouch','reload','heal','plate'].includes(key)&&(!driving()||['ride','recover','seat'].includes(key)))fight.link.act(key)
   if(key==='ride'&&cars){
     release();setPack(false)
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
   if(key==='pack')return setPack(!pack.open)
   if(key==='take')combat.pickup()
   if(key==='vault'&&!sim.vault(input.yaw()))notify('Face a low obstacle at arm’s length')
   if(key==='crouch'&&!sim.crouch(!sim.crouched()))notify('No headroom')
   combat.state.action(key)
 }
 for(const b of document.querySelectorAll('[data-do]')){
   b.onclick=()=>{
     if(!pack.contains(b)){
       // The modal restores the opener's focus. Touch activation does
       // not necessarily focus the button before its click.
       if(b.dataset.do==='pack')b.focus({preventScroll:true})
       else b.blur()
     }
     act(b.dataset.do)
   }
 }
 const slots=[]
 const heal=pack.querySelector('[data-do="heal"]'),plate=pack.querySelector('[data-do="plate"]')
 function available(button,usable){
   if(button.disabled===!usable)return
   if(!usable&&document.activeElement===button)done.focus()
   button.disabled=!usable
 }
 for(const [item,name] of Object.entries(names)){
   const b=document.createElement('button')
   b.onclick=()=>{if(enabled()&&pack.open&&!driving())combat.drop(item)}
   $('slots').append(b);slots.push({b,name,item})
 }
 const bail=$('bail')
 bindJumpButton(bail,()=>{if(enabled()&&fight?.boarded)input.requestJump()})
 const next=$('watchNext')
 next.onclick=()=>{next.blur();if(active())fight?.nextMate()}
 addEventListener('keydown',e=>{
   // Chromium can cancel a dialog on a modified Escape too. Handle the
   // modal's Escape here so it closes only for a fresh, plain press.
   if(pack.open&&e.code==='Escape')e.preventDefault()
   if(shortcut(e)){fire.delete('key');releaseBrakeKeys();keyTap=false;return}
   if(e.code==='KeyY'&&!e.repeat&&active()&&!next.hidden){fight?.nextMate();return}
   if(pack.open&&plainEscape(e)){
     if(!e.repeat)closeInventory()
     return
   }
   if(pack.open&&e.key==='Tab'){
     const buttons=[...pack.querySelectorAll('button:enabled:not([hidden])')]
     const index=buttons.indexOf(document.activeElement)
     e.preventDefault()
     buttons[(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
     return
   }
   if(!enabled())return
   // A focused Brake acts immediately on either activation key. Other
   // focused buttons keep native Space activation while driving.
   const brakeKey=e.target===trigger?(e.code==='Enter'||e.code==='Space'):
     e.code==='Space'&&!e.target?.closest?.('button:focus-visible')
   if(driving()&&pack.hidden&&brakeKey){
     e.preventDefault()
     if(!e.repeat){brakes.add(e.code);brakeTap=true}
     return
   }
   if(e.repeat)return
   if(keys[e.code])act(keys[e.code])
   if(e.code==='KeyJ'&&!driving()&&$('pack').hidden){keyTap=true;fire.add('key')}
   if(!$('pack').hidden&&/^Digit[1-5]$/.test(e.code))slots[+e.code.at(-1)-1].b.click()
 })
 addEventListener('keyup',e=>{if(e.code==='KeyJ')fire.delete('key');brakes.delete(e.code)})
 trigger.addEventListener('blur',releaseBrakeKeys)
 // Mouse events report every button change. Pointer events only
 // report the first press and last release of a multi-button chord.
 canvas.addEventListener('mousedown',e=>{
   if(!enabled()||e.sourceCapabilities?.firesTouchEvents)return
   if(e.button===0&&document.pointerLockElement===canvas&&!driving()&&$('pack').hidden){fire.add('mouse');tap=true}
   if(e.button===2)act('aim')
 })
 addEventListener('mouseup',e=>{if(e.button===0)fire.delete('mouse')})
 function endTrigger(cancel){
   triggerId=null;fire.delete('trigger');brakes.delete('trigger')
   if(cancel){
     pointerBrakeTap=false
     if(!fire.size)tap=false
   }
 }
 function endPointer(e){
   if(e.pointerType==='mouse'&&fire.delete('mouse')&&e.type==='pointercancel'&&!fire.size)tap=false
   if((e.pointerType==='mouse'?'mouse':e.pointerId)===triggerId)endTrigger(e.type!=='pointerup')
 }
 addEventListener('pointerup',endPointer)
 addEventListener('pointercancel',endPointer)
 trigger.oncontextmenu=canvas.oncontextmenu=e=>e.preventDefault()
 activateButton(trigger,()=>{
   if(!enabled()||!pack.hidden||fight?.boarded||fight?.falling)return
   if(driving())brakeTap=true
   else keyTap=true
 })
 function pressTrigger(e){
   if(e.button||!enabled()||triggerId!=null||!pack.hidden)return
   e.preventDefault();triggerId=e.pointerType==='mouse'?'mouse':e.pointerId
   trigger.setPointerCapture(e.pointerId)
   if(driving()){
     brakes.add('trigger')
     // A completed pointer tap can arrive before the next physics step.
     pointerBrakeTap=true
   }
   else {
     fire.add('trigger');tap=true
     input.beginLook(e)
   }
 }
 trigger.onpointerdown=pressTrigger
 // During a mouse or pen chord, lifting the primary button can arrive
 // as pointermove instead of pointerup while another button is held.
 trigger.addEventListener('pointermove',e=>{
   const mouse=e.pointerType==='mouse'
   if(!mouse&&e.pointerType!=='pen')return
   if(!(e.buttons&1)){
     if(triggerId===(mouse?'mouse':e.pointerId))endTrigger(false)
     releaseChordCapture(e)
   }
   else if(e.button===0&&e.buttons&1)pressTrigger(e)
 })
 trigger.onlostpointercapture=endPointer
 onRotate(()=>{
   endTrigger(true);tap=false
 })
 function clear(){release();setPack(false,false)}
 function reset(){
   clear();fight?.close();fight=null;level.fixed=false;bail.hidden=true;$('hud').classList.remove('boarding')
   combat.reset();cars?.reset();notice=0
   $('message').textContent=''
   stream?.(sim.position())
 }
 // Call after sim.reset(). A later reset() returns to free exploration.
 function begin(cfg){
   reset();level.fixed=true
   fight=theatre(level,sim,combat,cars,input,camera,notify,cfg)
   stream?.(sim.position())
 }
 return {
   notify,begin,opened:()=>fight?.link?.act('door'),fighting:()=>!!fight,result:()=>fight?.result()||null,fight:()=>fight,
   combat,cars,clear,release,reset,driving,closeInventory,inventoryUnlock,
   tick(lastStep=true){
     if(notice&&!--notice)write($('message'),'')
     const link=fight?.link,brake=brakes.size>0||(brakeTap||pointerBrakeTap)&&lastStep
     if(link?.offline)return
     if(link){
       link.reconcile({sim,cars,combat,fight,notify})
       for(const [i,open] of link.state.doors.entries())if(link.doorsSettled())level.doors[i].open=!!open
     }
     if(combat.state.eliminated||fight?.result()){
       release()
       if(pack.open)setPack(false,false)
       fight?.tick(null)
       const mate=fight?.spectate()
       if(mate)stream?.(mate.view||mate)
       return
     }
     const v=driving(),c=input.sample()
     if(fight?.falling)fight.fall(c)
     else if(v){
       cars.tick(-c.b,c.a,brake,combat.state)
       input.follow(v.yaw)
     }else walk(sim,c)
     stream?.(sim.position())
     // A new press belongs to the current instant, never to earlier catch-up ticks.
     const firing=(tap||keyTap?lastStep:fire.size>0)&&$('pack').hidden
     combat.tick(camera,firing,!!v||!!fight?.falling)
     if(link){
       const p=sim.position(),car=cars.current
       link.record(c,firing,brake,{x:p.x,y:p.y,z:p.z,falling:fight.falling,duck:sim.crouched(),ride:car?[cars.cars.indexOf(car),cars.mine]:null,
         car:car&&{x:car.x,y:car.y,z:car.z,yaw:car.yaw,speed:car.speed},load:load(combat.state)})
     }
     fight?.tick(v)
     if(lastStep)tap=keyTap=brakeTap=pointerBrakeTap=false
   },
   draw(show,third,dt=0,avatar=null){
     // Quality can change while paused, when no tick runs.
     if(stream&&drawn!==quality()){const mate=fight?.spectate();stream(mate?mate.view||mate:sim.position())}
     const mate=fight?.draw(dt,show,avatar)
     $('hud').classList.toggle('watching',!!mate)
     hide(next,!mate||!!fight.link||fight.mates().length<2)
     const v=driving(),s=combat.state
     const fov=show&&!mate&&s.aim&&!v?opticFov:normalFov
     if(camera.fov!==fov){camera.fov=fov;camera.updateProjectionMatrix()}
     const aboard=show&&!mate&&!s.eliminated&&fight?.boarded,air=!!fight?.falling&&!mate
     if(!aboard&&document.activeElement===bail)canvas.focus({preventScroll:true})
     hide(bail,!aboard)
     $('hud').classList.toggle('boarding',!!aboard)
     $('hud').classList.toggle('descending',air&&!aboard)
     hide($('playUI'),!show||!!mate||!!aboard)
     combat.render(camera,third,show&&!v&&!aboard,air)
     if(!show)return
     if(mate||aboard){
       hide($('reticle'),true)
       return mate
     }
     for(let i=0;i<bearings.length;i++){
       const arrow=bearings[i],t=combat.targets[i]
       const visible=!v&&$('pack').hidden&&(t.warning||t.wound>0)
       if(arrow.hidden===visible)arrow.hidden=!visible
       if(!visible)continue
       arrow.classList.toggle('impact',!!t.wound)
       arrow.style.transform='translate(-50%,-50%) rotate('+t.angle+'rad)'
       arrow.style.opacity=t.wound?Math.min(1,t.wound/18):1
     }
     if(v)cars.camera(camera,v,dt)
     hide($('reticle'),!!v||air)
     if(!v)drawSight($('reticle'),combat,fov===opticFov)
     const mobile=touch()
     hide($('actions'),!mobile)
     hide(trigger,!mobile||air)
     hide($('zoom'),!mobile||air||!!v||!s.bag.optic||!$('pack').hidden)
     if($('zoom').getAttribute('aria-pressed')!==String(s.aim)){
       $('zoom').setAttribute('aria-pressed',String(s.aim))
       $('bagZoom').setAttribute('aria-pressed',String(s.aim))
     }
     hide($('jump'),!!v)
     hide($('footActions'),!!v)
     hide($('wheelActions'),!v)
     hide($('ride'),!cars)
     hide($('quickRide'),!cars||(!v&&!cars.nearby()))
     write($('quickRide'),(v?'Exit':'Ride')+(mobile?'':' · T'))
     write(trigger,v?'Brake':'Fire')
     write($('health'),v?v.kind+'   '+Math.round(Math.abs(v.speed)*3.6)+' km/h   ·   '+v.hp+'%   ·   '+(v.seat?'Seat '+(v.seat+1):'Driver'):'HP '+s.hp+'   /   ARM '+s.armor+'   ·   '+(fight?fight.me()?.kills||0:combat.score)+' down'+(sim.crouched()?' · Crouched':''))
     write($('rounds'),v?(mobile?'Hold Brake to stop':'N  Seat    X  Recover'):s.mag+' / '+s.bag.ammo+(s.reload?' · Reload…':s.heal?' · Heal…':(s.bag.optic?'   2×':'')+(s.bag.grip?'   GRIP':'')))
     const near=!v&&!air&&combat.nearby()
     if(!notice)write($('message'),near?(mobile?'Loot nearby':'F · Collect supplies'):sim.crouched()?'Crouched':'')
     if(!$('pack').hidden){
       slots.forEach(({b,name,item},i)=>{
         available(b,s.bag[item])
         write(b,(i+1)+'   '+name+' × '+s.bag[item])
       })
       available(heal,!s.heal&&!s.reload&&s.hp<100&&s.bag.med)
       available(plate,!s.heal&&!s.reload&&s.armor<=50&&s.bag.plate)
       available($('bagZoom'),s.bag.optic)
       write($('packHealth'),s.heal?'Healing…':s.reload?'Reloading…':'HP '+s.hp+'   /   Armor '+s.armor)
     }
   }
 }
}
