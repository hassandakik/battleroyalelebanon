import * as T from 'three/webgpu'
import {drawSight,normalFov,lenses} from './sight.js'
import {lockMouse} from './recovery.js'
import {names,notes,cures,throws,levelled,goods,services,buyBack} from './loadout.js'
import {guns,order,slots as places} from './arsenal.js'
import {range} from './range.js'
import {fleet} from './fleet.js'
import {low} from './fuel.js'
import {label,stall,unstick} from './motor.js'
import {streamer} from './stream.js'
import {theatre} from './theatre.js'
import {walk,crawl} from './drill.js'
import {load} from './link.js'
import {unpack} from './lift.js'
import {arranger} from './arrange.js'
import {activateButton,bindJumpButton,gamepad,onRotate,plainEscape,releaseChordCapture,shortcut} from './input.js'

const $=id=>document.getElementById(id)
const keys={KeyV:'view',KeyC:'crouch',KeyQ:'vault',KeyR:'reload',KeyF:'take',KeyB:'pack',
  KeyH:'heal',KeyG:'plate',KeyZ:'aim',KeyT:'ride',KeyN:'seat',KeyX:'recover',Digit1:'slot0',Digit2:'slot1',Digit3:'frag',Digit4:'slot2',Digit5:'smoke',Digit6:'flash',KeyU:'burn',KeyK:'knife',Digit7:'call:follow',Digit8:'call:hold',Digit9:'call:attack',Digit0:'call:regroup'}
const write=(el,value)=>{if(el.textContent!==value)el.textContent=value}
// Reflect visibility only when it changes. Reassigning a present hidden
// attribute each frame still sends mutation records to the browser.
const hide=(el,hidden)=>{if(el.hidden!==hidden)el.hidden=hidden}
export function actions(level,sim,input,camera,active,touch,quality){
 let tap=false,keyTap=false,brakeTap=false,pointerBrakeTap=false,notice=0,triggerId=null
 let weaponDrag=null
 // `sinks` holds what is pressed to bring a helicopter or a plane down.
 const fire=new Set(),brakes=new Set(),sinks=new Set(),lowerPointers=new Set(),sinkKeys=['ShiftLeft','ShiftRight','KeyC']
 // What holds Use: F, a finger on the Loot button or the controller's Take button.
 const uses=new Set()
 function releaseBrakeKeys(){
   brakes.delete('Enter');brakes.delete('Space');brakeTap=false
 }
 function release(){
   cancelWeaponDrag()
   layout.stop()
   fire.clear();brakes.clear();sinks.clear();lowerPointers.clear();uses.clear();triggerId=null;tap=keyTap=brakeTap=pointerBrakeTap=false
 }
 const notify=(message,hold=54)=>{notice=hold;write($('message'),message)}
 const combat=range(level.scene,sim,!!level.site,notify)
 const bearings=combat.targets.map(()=>{
   const arrow=document.createElement('div')
   arrow.className='bearing';arrow.hidden=true
   arrow.setAttribute('aria-hidden','true')
   $('playUI').append(arrow)
   return arrow
 })
 let cars=null,drawn,wide=null,lens=lenses()
 const viewer=level.viewer?level.viewer(sim,(dx,dz)=>{cars?.shift(dx,dz);combat.shift(dx,dz)}):level.streaming?streamer(level,sim):null
 const stream=viewer&&(p=>viewer(p,drawn=quality()))
 stream?.(sim.position())
 cars=level.site?fleet(level,sim,notify):null
 const driving=()=>cars?.current
 let fight=null,placed=false,gauged=null,warned=0
 const layout=arranger(notify)
 // The big map, once the page has made it: open or close it, and mark the
 // spot in view. While it is up nothing fires and the mouse moves its cursor.
 let chart=null,spot=null
 const charted=()=>!$('bigMap').hidden
 // Laptops without a mouse: keys beside the arrows fire and aim.
 const nearKeys=()=>$('keyLook').checked
 const enabled=()=>active()&&!document.hidden&&!combat.state.eliminated&&!layout?.active()
 const pack=$('pack'),done=$('packDone'),scores=$('scores'),trigger=$('trigger'),lower=$('jump'),canvas=$('view').querySelector('canvas')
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
   if(key==='layout'){if(pack.open)setPack(false,false);layout.start();notify('Drag a control or choose Position');return}
   if(key==='map'){if(pack.open)setPack(false);chart?.();return}
   if(combat.state.down&&!['pack','view'].includes(key))return
   // X recovers a vehicle from its seat and lies down on foot.
   if(key==='recover'&&!driving())key='prone'
   if(key==='slot0'||key==='slot1'||key==='slot2'){
     if(pack.open||combat.state.slot===+key.at(-1))return
     key='slot:'+key.at(-1)
   }
   // The wheel and the ammunition readout go round both weapons and the pistol.
   if(key==='cycle'){
     const s=combat.state,next=s.slot===2?0:s.slot===0&&s.g1?1:2
     key='slot:'+next
   }
   if(pack.open&&!['pack','heal','plate','aim','view','ride','swap',...throws,'knife','prone','slot:0','slot:1','slot:2','reorder','scores'].includes(key)&&!key.startsWith('call:'))return
   // On a touch screen the scoreboard stays up until it is tapped.
   if(key==='scores'){
     if(!fight)return
     setPack(false);scores.classList.add('tap');scores.hidden=false
     return
   }
   if(fight?.boarded||fight?.falling&&!['pack','view'].includes(key))return
   // A quick call to the squad. The room server hears it as an action.
   if(key.startsWith('call:')){
     if(!fight?.mates().length)return notify('Quick calls need a squad')
     setPack(false)
     const d=camera.getWorldDirection(new T.Vector3())
     if(fight.link){fight.link.fire(d);fight.link.act(key)}
     else fight.call(key.slice(5),d)
     return
   }
   // The room server performs the same action on its own copy.
   if(fight?.link&&['ride','recover','seat','vault','crouch','prone','reload','heal','plate','swap','sidearm','slot:0','slot:1','slot:2','reorder'].includes(key)&&(!driving()||['ride','recover','seat'].includes(key)))fight.link.act(key)
   if(key==='ride'&&cars){
     release();setPack(false)
     // Out of a helicopter in the air the rider falls and may open the canopy.
     if(driving()){if(cars.exit(!!fight)==='jump'){fight.falling=true;fight.flags.chute=false;fight.flags.wait=0}}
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
   if(key==='knife'){
     if(!fight)return notify('The knife is for battle')
     if(!combat.state.slash())return
     const d=camera.getWorldDirection(new T.Vector3())
     if(fight.link){fight.link.fire(d);fight.link.act('knife')}
     else fight.slash(d)
     return
   }
   if(throws.includes(key)){
     if(!fight)return notify('Grenades are issued in battle')
     if(!combat.state.bag[key])return notify('No '+names[key].toLowerCase()+'s')
     setPack(false)
     const d=camera.getWorldDirection(new T.Vector3())
     if(!combat.state.toss(key))return
     if(fight.link){fight.link.fire(d);fight.link.act(key)}
     else fight.toss(d,key)
     return
   }
   // At a buy station with nothing to collect, the same key opens the shop.
   if(key==='take'){
     if(fight?.shop?.()&&!combat.nearby())return setPack(true)
     if(fight?.busy?.()&&!combat.nearby())return
     // With nothing to collect at a door or a lift it is Use, which a controller has no other button for.
     if(!combat.nearby()&&!$('use').hidden)return $('use').click()
     combat.pickup()
   }
   if(key==='vault'&&!sim.vault(input.yaw()))notify('Face a low obstacle at arm’s length')
   if(key==='crouch'&&!(sim.prone()?sim.stance(1):sim.crouch(!sim.crouched(),true)))notify('No headroom')
   if(key==='prone'&&!driving()&&!sim.lie(!sim.prone()))notify(sim.prone()?'No headroom':'Stand on the ground first')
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
 function available(button,usable,fallback=done){
   if(button.disabled===!usable)return
   if(!usable&&weaponDrag?.button===button)cancelWeaponDrag()
   if(!usable&&document.activeElement===button)fallback.focus()
   button.disabled=!usable
 }
 function cancelWeaponDrag(){
   if(!weaponDrag)return
   const {button,id,target}=weaponDrag
   weaponDrag=null;button.classList.remove('dragging')
   target?.classList.remove('drop-target')
   if(button.hasPointerCapture(id))button.releasePointerCapture(id)
 }
 // The three weapon slots. A press takes that weapon in hand; dragging one
 // main weapon onto the other exchanges their places, and dragging one onto
 // the drop area leaves it on the ground.
 const gunDrop=$('gunDrop'),gunReorder=$('gunReorder')
 const canUseWeapons=()=>enabled()&&pack.open&&!driving()&&!fight?.boarded&&!fight?.falling
 const canManageWeapons=()=>canUseWeapons()&&!combat.state.down&&!combat.state.heal
 const canShed=n=>n<2&&!!combat.state['g'+n]&&canManageWeapons()&&sim.grounded()
 const canReorder=()=>!!(combat.state.g0&&combat.state.g1)&&canManageWeapons()
 function shed(n){if(canShed(n))combat.shed(n)}
 function reorder(){if(canReorder())act('reorder')}
 for(const b of [gunDrop,gunReorder]){
   b.onkeydown=e=>{if(e.repeat&&e.key==='Enter')e.preventDefault()}
 }
 gunDrop.onclick=()=>{if(!weaponDrag)shed(combat.state.slot)}
 gunReorder.onclick=()=>{if(!weaponDrag)reorder()}
 const chips=[0,1,2].map(n=>{
   const b=document.createElement('button')
   b.className='gun';b.dataset.slot=n
   const ownsDrag=e=>weaponDrag?.button===b&&weaponDrag.id===e.pointerId
   const select=()=>{if(canUseWeapons()&&!b.disabled)act('slot:'+n)}
   function dropTarget(e){
     if(n===2)return null
     const target=document.elementFromPoint(e.clientX,e.clientY)?.closest('#gunDrop,.gun:enabled')
     if(target===gunDrop)return canShed(n)?target:null
     return target&&target!==b&&+target.dataset.slot<2&&canReorder()?target:null
   }
   function press(e){
     if(e.button||weaponDrag||!canUseWeapons()||b.disabled)return
     weaponDrag={button:b,x:e.clientX,y:e.clientY,id:e.pointerId,moved:false,target:null}
     b.setPointerCapture(e.pointerId)
   }
   function finish(e){
     if(!ownsDrag(e))return
     const {moved}=weaponDrag
     const target=moved?dropTarget(e):null
     cancelWeaponDrag()
     if(!canUseWeapons()||b.disabled)return
     if(!moved){select();return}
     if(target===gunDrop)shed(n)
     else if(target)reorder()
   }
   b.onpointerdown=press
   b.onpointermove=e=>{
     const chord=e.pointerType==='mouse'||e.pointerType==='pen'
     // A primary release during a chord is a pointermove.
     if(chord&&!(e.buttons&1)){finish(e);return}
     if(!ownsDrag(e)){
       if(chord&&e.button===0)press(e)
       return
     }
     if(!weaponDrag.moved){
       if(Math.hypot(e.clientX-weaponDrag.x,e.clientY-weaponDrag.y)<=8)return
       weaponDrag.moved=true;b.classList.add('dragging')
     }
     const target=dropTarget(e)
     if(target===weaponDrag.target)return
     weaponDrag.target?.classList.remove('drop-target')
     weaponDrag.target=target
     target?.classList.add('drop-target')
   }
   b.onpointerup=e=>{if(!e.button)finish(e)}
   b.onpointercancel=b.onlostpointercapture=e=>{if(ownsDrag(e))cancelWeaponDrag()}
   b.oncontextmenu=e=>e.preventDefault()
   activateButton(b,select)
   gunDrop.before(b)
   return b
 })
 // What a buy station sells, shown at the top of the pack while standing at one.
 // What a fitting, the newer gear and each service does goes on a second line.
 const wares=[...Object.entries(goods).map(([id,[item,n,price]])=>({id,price,note:notes[item],name:(guns[item]?.name||names[item])+(levelled.includes(item)?' '+n:n>1?' ×'+n:'')})),
   ...Object.entries(services).map(([id,[price,name,note]])=>({id,price,name,note})),{id:'mate',price:buyBack,name:'Bring back a squad mate'}]
 // Shelves, in the order they are shown. Anything unlisted goes on the last one.
 const shelves=[['Weapons',['smg','pdw','shotgun','auto12','assault','battle','lmg','dmr','scout','sniper','bolt']],['Sidearms',['burst','hush','revolver']],
   ['Ammunition',['ammo','light','shell','heavy','magnum']],['Healing',['bandage','drink','pills','med','kit']],['Protection',['plate','helmet','vest','pack']],
   ['Grenades',['frag','smoke','flash','burn']],['Sights',['dot','holo','optic','scope3','scope','scope6','scope8']],['Muzzles',['hider','comp','choke','silencer']],
   ['Grips and stocks',['grip','angled','stop','pad','lite']],['Magazines',['clip','quick','quickext']],['Support',['revive','scan','crate']],['Squad',['mate']]]
 // What a mode with rounds does not sell.
 const roundless=new Set(['revive','scan','crate'])
 const shelved=new Set(shelves.flatMap(s=>s[1]))
 shelves.push(['More',wares.map(w=>w.id).filter(id=>!shelved.has(id))])
 for(const [title,ids] of shelves){
   const list=ids.map(id=>wares.find(w=>w.id===id)).filter(Boolean)
   if(!list.length)continue
   const h=document.createElement('div')
   h.className='shelf';h.textContent=title;$('shopList').append(h)
   if(list.every(w=>roundless.has(w.id)))h.dataset.roundless=''
   if(list.every(w=>guns[goods[w.id]?.[0]]))h.dataset.arms=''
   for(const ware of list){
     const b=document.createElement('button')
     b.textContent=ware.name+'  $'+ware.price
     if(ware.note){const line=document.createElement('small');line.textContent=ware.note;b.append(line)}
     b.dataset.ware=ware.id
     if(roundless.has(ware.id))b.dataset.roundless=''
     b.onclick=()=>{if(enabled()&&pack.open&&!driving())combat.buy(ware.id)}
     $('shopList').append(b);ware.b=b
   }
 }
 // Each thing carried: its name and count, and for a fitting or the newer
 // gear a second line saying what it does and whether the weapon in hand uses it.
 const placeOf={}
 for(const place in places)for(const item of places[place])placeOf[item]=place
 for(const [item,name] of Object.entries(names)){
   const b=document.createElement('button'),label=document.createElement('span'),note=notes[item]?document.createElement('small'):null
   b.append(label,...(note?[note]:[]))
   if(note)b.className='noted'
   b.onclick=()=>{if(enabled()&&pack.open&&!driving())combat.drop(item)}
   $('slots').append(b);slots.push({b,label,note,name,item,place:placeOf[item]})
 }
 // Use held: somebody who is down holds it to get up with a self-revive kit.
 const loot=document.querySelector('#footActions [data-do="take"]'),lootLabel=loot.textContent,aimAt=new T.Vector3()
 let ranged=0
 addEventListener('keydown',e=>{if(e.code==='KeyF'&&!shortcut(e))uses.add('key')})
 addEventListener('keyup',e=>{if(e.code==='KeyF')uses.delete('key')})
 addEventListener('blur',()=>uses.clear())
 loot.addEventListener('pointerdown',e=>uses.add(e.pointerId))
 for(const type of ['pointerup','pointercancel'])addEventListener(type,e=>uses.delete(e.pointerId))
 const using=()=>uses.size>0||!!gamepad()?.buttons[5]?.pressed
 const bail=$('bail')
 bindJumpButton(bail,()=>{if(enabled()&&fight?.boarded)input.requestJump()})
 const next=$('watchNext')
 next.onclick=()=>{next.blur();if(active())fight?.nextMate()}
 addEventListener('keydown',e=>{
   // Chromium can cancel a dialog on a modified Escape too. Handle the
   // modal's Escape here so it closes only for a fresh, plain press.
   if(pack.open&&e.code==='Escape')e.preventDefault()
   if(shortcut(e)){fire.delete('key');releaseBrakeKeys();sinks.clear();keyTap=false;return}
   if(!e.repeat&&sinkKeys.includes(e.code)&&enabled()&&driving()?.fly&&pack.hidden)sinks.add(e.code)
   if(e.code==='KeyY'&&!e.repeat&&active()&&!next.hidden){fight?.nextMate();return}
   // Leave Tab and Shift+Tab available for focus navigation during play.
   if(e.code==='KeyO'&&!e.repeat&&!pack.open&&fight&&active()&&!layout?.active()){
     scores.classList.remove('tap');scores.hidden=false;return
   }
   if(pack.open&&plainEscape(e)){
     if(!e.repeat)closeInventory()
     return
   }
   if(pack.open&&e.key==='Tab'){
     const buttons=[...pack.querySelectorAll('button:enabled')].filter(button=>button.getClientRects().length)
     const index=buttons.indexOf(document.activeElement)
     e.preventDefault()
     buttons[(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus()
     return
   }
   if(!enabled())return
   if(e.target===lower&&driving()?.fly&&pack.hidden&&(e.code==='Enter'||e.code==='Space')){
     e.preventDefault()
     if(!e.repeat)sinks.add(e.code)
     return
   }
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
   if(keys[e.code]&&!(pack.open&&keys[e.code].startsWith('call:')))act(keys[e.code])
   const near=nearKeys()&&!charted()
   if(near&&e.code==='Period')act('aim')
   if((e.code==='KeyJ'||near&&e.code==='Slash')&&!driving()&&$('pack').hidden){
     // The slash would open a browser's quick find.
     if(e.code==='Slash')e.preventDefault()
     keyTap=true;fire.add('key')
   }
   if(!$('pack').hidden&&/^Digit\d$/.test(e.code))slots[(+e.code.at(-1)+9)%10]?.b.click()
 })
 addEventListener('keyup',e=>{if(e.code==='KeyJ'||e.code==='Slash')fire.delete('key');if(e.code==='KeyO'&&!scores.classList.contains('tap'))scores.hidden=true;brakes.delete(e.code);sinks.delete(e.code)})
 // In a helicopter the Jump button reads Down and works while it is held.
 function pressLower(e){
   if(e.button||!enabled()||!driving()?.fly||!pack.hidden)return
   lowerPointers.add(e.pointerId)
   lower.setPointerCapture(e.pointerId)
 }
 const releaseLower=e=>lowerPointers.delete(e.pointerId)
 lower.addEventListener('pointerdown',pressLower)
 lower.addEventListener('pointermove',e=>{
   if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return
   if(!(e.buttons&1))releaseLower(e)
   else if(e.button===0)pressLower(e)
 })
 for(const type of ['pointerup','pointercancel','lostpointercapture'])lower.addEventListener(type,releaseLower)
 lower.addEventListener('blur',()=>{sinks.delete('Enter');sinks.delete('Space')})
 scores.onclick=()=>{scores.hidden=true}
 trigger.addEventListener('blur',releaseBrakeKeys)
 // Mouse events report every button change. Pointer events only
 // report the first press and last release of a multi-button chord.
 canvas.addEventListener('wheel',e=>{if(enabled()&&!charted()&&e.deltaY&&document.pointerLockElement===canvas&&!driving())act('cycle')},{passive:true})
 $('rounds').onclick=()=>act('cycle')
 canvas.addEventListener('mousedown',e=>{
   if(!enabled()||e.sourceCapabilities?.firesTouchEvents||charted())return
   if(e.button===0&&document.pointerLockElement===canvas&&!driving()&&$('pack').hidden){fire.add('mouse');tap=true}
   if(e.button===2)act('aim')
   // The middle button marks the spot in view for the squad. Without this
   // the browser would start its own scrolling.
   if(e.button===1&&$('pack').hidden){e.preventDefault();spot?.()}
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
   endTrigger(true);tap=false;lowerPointers.clear();cancelWeaponDrag()
 })
 function clear(){release();scores.hidden=true;setPack(false,false)}
 function reset(){
   clear();fight?.close();fight=null;level.fixed=false;bail.hidden=true;$('hud').classList.remove('boarding')
   combat.reset();cars?.reset();notice=0
   $('message').textContent=''
   stream?.(sim.position())
 }
 // Controller buttons. The right trigger fires or brakes while it is held.
 const packButton=8
 const padKeys={1:'crouch',2:'reload',3:'swap',4:'frag',5:'take',6:'aim',[packButton]:'pack',9:'prone',11:'vault',12:'heal',13:'plate',14:'ride',15:'seat'}
 let padHeld=0
 function pad(p){
   let bits=0
   // D-pad right is the map on foot and the seat in a vehicle; from a seat
   // the map is D-pad up, which heals on foot. While the map is up it reads
   // the controller itself.
   const up=charted()
   if(p)for(const i in padKeys)if(p.buttons[i]?.pressed){
     bits|=1<<i
     if(!(padHeld&1<<i)&&!up)act(+i===15&&!driving()||+i===12&&driving()?'map':padKeys[i])
   }
   padHeld=bits
   if(up){fire.delete('pad');brakes.delete('pad');sinks.delete('pad');return}
   const pull=!!p?.buttons[7]?.pressed&&pack.hidden
   if(pull&&driving())brakes.add('pad');else brakes.delete('pad')
   // The left trigger brings a helicopter down.
   if(p?.buttons[6]?.pressed&&pack.hidden&&driving()?.fly)sinks.add('pad');else sinks.delete('pad')
   if(pull&&!driving())fire.add('pad');else fire.delete('pad')
 }
 // Call after sim.reset(). A later reset() returns to free exploration.
 function begin(cfg){
   reset();level.fixed=true
   fight=theatre(level,sim,combat,cars,input,camera,notify,cfg,quality)
   stream?.(sim.position())
 }
 return {
   notify,begin,opened:()=>fight?.link?.act('door'),
   // The page hands over how to open the map and how to mark the view.
   charting(open,mark){chart=open;spot=mark},
fighting:()=>!!fight,result:()=>fight?.result()||null,fight:()=>fight,
   combat,cars,clear,release,reset,driving,closeInventory,inventoryUnlock,
   tick(lastStep=true){
     if(notice&&!--notice)write($('message'),'')
     const controller=input.readController(enabled()),wasOutsidePack=pack.hidden
     const packPress=controller?.buttons[packButton]?.pressed&&!(padHeld&(1<<packButton))
     if(lastStep||!controller)pad(controller)
     // Reserve a new pack press for the last step without using its axes in catch-up steps.
     const canMove=!packPress&&wasOutsidePack&&pack.hidden&&!layout.active()
     const link=fight?.link,brake=brakes.size>0||(brakeTap||pointerBrakeTap)&&lastStep
     if(link?.offline)return
     if(link){
       link.reconcile({sim,cars,combat,fight,notify})
       for(const [i,open] of link.state.doors.entries())if(link.doorsSettled())unpack(level.doors[i],open,link.state.t)
     }
     if(combat.state.eliminated||fight?.result()){
       release()
       if(pack.open)setPack(false,false)
       fight?.tick(null)
       const mate=fight?.spectate()
       if(mate)stream?.(mate.view||mate)
       return
     }
     const v=driving(),c=input.sample(canMove?controller:null)
     if(!canMove){c.a=c.b=0;c.run=c.jump=false}
     // Sabotage 3D: Use held to plant or defuse goes out with the command.
     if(fight?.hold)c.use=fight.hold(canMove&&!v)
     // Down with a self-revive kit: Use held gets the player up alone.
     else if(fight){c.use=!!combat.state.down&&!!combat.state.bag.revive&&pack.hidden&&!layout.active()&&using();fight.raise(c.use)}
     // A light stock steadies whoever is on the move.
     combat.state.moving=Math.hypot(c.a,c.b)>.2
     if(fight?.falling)fight.fall(c)
     else if(v){
       // Run has no meaning in a seat. In a helicopter its place in the
       // command carries Down, so the room server needs nothing new.
       if(v.fly)c.run=sinks.size>0||lowerPointers.size>0
       cars.tick(-c.b,c.a,brake,combat.state,c.run)
       input.follow(v.yaw)
     }else walk(sim,combat.state.down?crawl(c):c)
     stream?.(sim.position())
     // A new press belongs to the current instant, never to earlier catch-up ticks.
     // On a touch screen the aim can ease toward a rival near the crosshair,
     // and the weapon can fire by itself once the aim is on one.
     let auto=false
     if(canMove&&fight?.mark&&!v&&!fight.falling&&touch()&&!combat.state.down&&!charted()&&($('aimHelp').checked||$('autoFire').checked)){
       const t=fight.mark(combat.state.gun().far)
       if(t){
         if($('aimHelp').checked&&t.off>.004){
           const turn=Math.atan2(-t.x,-t.z)-camera.rotation.y
           input.nudge(Math.atan2(Math.sin(turn),Math.cos(turn))*.05,(Math.asin(t.y/t.d)-camera.rotation.x)*.05)
         }
         auto=$('autoFire').checked&&t.off<Math.max(.01,.32/t.d)
       }
     }
     const firing=canMove&&!charted()&&((tap||keyTap?lastStep:fire.size>0)||auto)
     combat.tick(camera,firing,!!v||!!fight?.falling)
     if(link){
       const p=sim.position(),car=cars.current
       link.record(c,firing,brake,{x:p.x,y:p.y,z:p.z,lift:sim.aboard(),falling:fight.falling,duck:sim.crouched(),prone:sim.prone(),ride:car?[cars.cars.indexOf(car),cars.mine]:null,
         car:car&&{x:car.x,y:car.y,z:car.z,yaw:car.yaw,speed:car.speed},load:load(combat.state)})
     }
     fight?.tick(v)
     if(lastStep)tap=keyTap=brakeTap=pointerBrakeTap=false
   },
   draw(show,third,dt=0,avatar=null,ownSling=null){
     // Quality can change while paused, when no tick runs.
     if(stream&&drawn!==quality()){const mate=fight?.spectate();stream(mate?mate.view||mate:sim.position())}
     const mate=fight?.draw(dt,show,avatar,ownSling)
     $('hud').classList.toggle('watching',!!mate)
     hide(next,!mate||!!fight.link||fight.mates().length<2)
     const v=driving(),s=combat.state
     // The chosen field of view applies on foot, in a seat and while watching.
     if(wide!==$('fov').value)lens=lenses(wide=$('fov').value)
     const fov=show&&!mate&&s.aim&&!v?lens.at(s.zoom()):show?lens.normal:normalFov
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
     if(!v)drawSight($('reticle'),combat,fov!==lens.normal)
     // Telescopic glass fills the view in first person; the weapon is not drawn behind it.
     hide($('scope'),!!v||air||third||fov===lens.normal||!s.aim||!combat.glass())
     // An 8× scope reads the distance to what it is aimed at: the ground, a
     // wall, or a rival in plain view under the crosshair.
     const ranging=!v&&!air&&!third&&s.aim&&s.zoom()>=8&&$('pack').hidden
     hide($('rangefinder'),!ranging)
     if(ranging&&!(ranged++%6)){
       const wall=sim.ray(camera.position,camera.getWorldDirection(aimAt),600),seen=fight?.mark?.(600),d=seen&&seen.off<.012?Math.min(wall,seen.d):wall
       write($('rangefinder'),d<599?Math.round(d)+' m':'— m')
     }
     // Down with a self-revive kit, the Loot button gets the player up.
     if(!fight?.hold)write(loot,fight&&s.down&&s.bag.revive?'Get up':lootLabel)
     const mobile=touch()
     hide($('bagLayout'),!mobile)
     // The map's entry in the bag is for touch screens; keys and the controller have their own.
     hide($('bagMap'),!mobile||!level.site)
     // Hidden buttons were skipped when the saved layout was applied.
     if(mobile&&!placed){placed=true;layout.apply()}
     hide($('actions'),!mobile)
     hide(trigger,!mobile||air)
     hide($('zoom'),!mobile||air||!!v||s.zoom()<=1||!$('pack').hidden)
     write($('zoom'),s.zoom()+'×')
     if($('zoom').getAttribute('aria-pressed')!==String(s.aim)){
       $('zoom').setAttribute('aria-pressed',String(s.aim))
       $('bagZoom').setAttribute('aria-pressed',String(s.aim))
     }
     hide($('jump'),!!v&&!v.fly)
     write($('jump'),v?.fly?'Down':'Jump')
     hide($('footActions'),!!v)
     hide($('wheelActions'),!v)
     hide($('ride'),!cars)
     const beside=!v&&cars?.nearby()
     hide($('quickRide'),!cars||(!v&&!beside))
     write($('quickRide'),(v?'Exit':beside?.fly?'Fly':'Ride')+(mobile?'':' · T'))
     write(trigger,v?v.fly?'Up':'Brake':'Fire')
     write($('health'),v?label(v)+'   '+Math.round(Math.abs(v.speed)*3.6)+' km/h   ·   '+(v.fly?Math.max(0,Math.round(cars.height(v)))+' m   ·   ':'')+v.hp+'%   ·   '+(v.fuel===undefined?'':'Fuel '+Math.ceil(v.fuel)+'%   ·   ')+(v.seat?'Seat '+(v.seat+1):v.fly?'Pilot':'Driver'):'HP '+s.hp+'   /   ARM '+s.armor+'   ·   '+(fight?fight.me()?.kills||0:combat.score)+' down'+(sim.prone()?' · Prone':sim.sliding()?' · Sliding':sim.crouched()?' · Crouched':input.quiet?.()?' · Quiet':''))
     write($('rounds'),v?(v.wing?mobile?'Stick: throttle and turn · Up · Down':'W  Throttle    S  Brake    Space  Up    Shift  Down':v.fly?mobile?'Hold Up or Down':'Space  Up    Shift  Down    N  Seat':mobile?'Hold Brake to stop':'N  Seat    X  Recover'):s.mag+' / '+s.bag[s.gun().ammo]+(s.reload?' · Reload…':s.heal?' · '+(cures[s.cure]||cures[1]).name+'…':'   '+s.gun().name.toUpperCase()+(s.zoom()>1?'   '+s.zoom()+'×':'')+(s.fitted('grip')?'   GRIP':'')+(s.fitted('mag')?s.fitted('mag')==='quick'?'   QCK':'   EXT':'')+(s.bag.frag?'   ◉'+s.bag.frag:'')+(fight&&s.bag.cash?'   $'+s.bag.cash:'')))
     const near=!v&&!air&&combat.nearby(),store=!near&&!v&&!air&&fight?.shop?.()
     // The gauge speaks once as the tank runs low and again when it is dry.
     const gauge=v?.fuel===undefined?0:v.fuel<=0?2:v.fuel<low?1:0
     if(v!==gauged||gauge<warned){gauged=v;warned=0}
     if(gauge>warned){warned=gauge;notify(gauge>1?'Out of fuel':'Low fuel · stop at a petrol station')}
     const filling=v?.fuel<100&&Math.abs(v.speed)<1&&fight?.pump?.(v)
     if(!notice)write($('message'),filling?'Refuelling · '+Math.ceil(v.fuel)+'%':v?.wing&&!v.seat&&v.aloft&&v.speed<stall?'Stall · throttle up':gauge>1?'Out of fuel':v?.wing&&!v.seat&&!v.aloft&&v.speed>=unstick?(mobile?'Up · Take off':'Space · Take off'):near?(mobile?'Loot nearby':'F · Collect supplies'):store?(fight?.hold?(mobile?'Buy time · Buy':'F · Buy'):mobile?'Buy station · Take':'F · Buy station'):beside?.fly&&!air?(mobile?beside.kind+' · Fly':'T · Fly '+beside.kind.toLowerCase()):sim.prone()?'Prone':sim.sliding()?'Sliding':sim.crouched()?'Crouched':'')
     if(!$('pack').hidden){
       slots.forEach(({b,label,note,name,item,place},i)=>{
         available(b,s.bag[item])
         hide(b,i>4&&!s.bag[item])
         write(label,(i<10?(i+1)%10+'   ':'')+name+(levelled.includes(item)?' · level ':' × ')+s.bag[item])
         if(note&&s.bag[item])write(note,notes[item]+(place?s.fitted(place)===item?' · in use':' · not in use':''))
       })
       available(heal,!s.heal&&!s.reload&&s.remedy())
       available(plate,!s.heal&&!s.reload&&s.armor<=s.plated()-50&&s.bag.plate)
       available($('bagZoom'),s.zoom()>1)
       for(const [n,b] of chips.entries()){
         const id=n===2?order[s.sg]||'pistol':order[s['g'+n]],rounds=s.slot===n?s.mag:n===2||s.slot===2&&s.main===n?s.side:s.spare
         available(b,!!id)
         write(b,(n===2?'4':n+1)+'  '+(id?guns[id].name+'  '+rounds:'Empty'))
         const held=String(s.slot===n)
         if(b.getAttribute('aria-pressed')!==held)b.setAttribute('aria-pressed',held)
       }
       available(gunDrop,canShed(s.slot),chips[s.slot])
       available(gunReorder,canReorder(),chips[s.slot])
       hide(pack.querySelector('[data-do="scores"]'),!fight)
       const buying=!!fight?.shop?.()
       hide($('shop'),!buying)
       if(buying)for(const {b,price} of wares)available(b,s.bag.cash>=price)
       for(const kind of throws){
         const b=pack.querySelector('[data-do="'+kind+'"]')
         available(b,!!fight&&s.bag[kind]);hide(b,kind!=='frag'&&!s.bag[kind])
       }
       hide(pack.querySelector('[data-do="knife"]'),!fight)
       const lone=!fight?.mates().length||fight.me()?.hp<=0
       for(const b of pack.querySelectorAll('.call'))hide(b,lone)
       write($('packHealth'),s.heal?'Healing…':s.reload?'Reloading…':'HP '+s.hp+'   /   Armor '+s.armor+(fight?'   /   $'+s.bag.cash:''))
     }
   }
 }
}
