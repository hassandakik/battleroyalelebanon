// The big map in a browser, on the packaged district page: it opens, marks,
// removes and closes with the keyboard, the mouse, a controller and a finger,
// on a desktop, on two phones held sideways and on one held upright. Touch
// contexts are emulation, not physical phones.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const out=process.env.OUT
const url=pathToFileURL('dist/Lebanon-Training.html').href+'?area='+(process.env.AREA||9)
async function open(viewport,touch,prefs={}){
 const page=await browser.newPage({viewport,hasTouch:touch,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.stack));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addInitScript(prefs=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify(prefs))
   // The squad marker is the only pink thing the radar draws. The radar is
   // redrawn only when something on it changed, and each redraw starts by
   // wiping the whole picture.
   const proto=CanvasRenderingContext2D.prototype,{fill,fillRect,clearRect}=proto
   const wiped=(g,w,h)=>{if(g.canvas.id==='radar'&&w===256&&h===256)window.pinned=false}
   proto.fillRect=function(x,y,w,h){wiped(this,w,h);return fillRect.call(this,x,y,w,h)}
   proto.clearRect=function(x,y,w,h){wiped(this,w,h);return clearRect.call(this,x,y,w,h)}
   proto.fill=function(...args){
     if(this.canvas.id==='radar'&&this.fillStyle==='#ff62d2')window.pinned=true
     return fill.apply(this,args)
   }
   // A controller the test can press.
   window.pad={index:0,id:'Test pad',connected:true,mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))}
   window.padOn=false
   Navigator.prototype.getGamepads=()=>window.padOn?[window.pad]:[]
 },{quality:'Low',period:'Noon',...(touch?{mode:'Touch'}:{mode:'Keyboard'}),...prefs})
 await page.goto(url)
 await page.waitForSelector('#royale:enabled',{timeout:120000})
 return {page,errors}
}
const frames=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
const isOpen=page=>page.evaluate(()=>!document.querySelector('#bigMap').hidden)
const note=page=>page.textContent('#bigMapNote')
// The marker is on the radar when its latest picture has it.
const onRadar=page=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(!!window.pinned))))))
// Every visible part of the map is on the screen and the picture fills it.
async function fits(page,{width,height}){
 const boxes=await page.evaluate(()=>['#bigMapView','#bigMapNote',...[...document.querySelectorAll('#bigMapBar button')].map(b=>'#'+b.id)].map(id=>{
   const r=document.querySelector(id).getBoundingClientRect();return {id,left:r.left,top:r.top,right:r.right,bottom:r.bottom}
 }))
 for(const b of boxes)assert.ok(b.left>=0&&b.top>=0&&b.right<=width+.5&&b.bottom<=height+.5&&b.right>b.left,'on screen: '+JSON.stringify(b)+' in '+width+'×'+height)
 const view=boxes[0]
 assert.deepEqual([view.left,view.top,Math.round(view.right),Math.round(view.bottom)],[0,0,width,height],'the map fills the screen')
 const bar=boxes.slice(2),text=boxes[1]
 for(const b of bar){
   assert.ok(b.right-b.left>=44&&b.bottom-b.top>=44,'a button big enough for a finger: '+JSON.stringify(b))
   assert.ok(b.bottom<=text.top||b.top>=text.bottom||b.right<=text.left||b.left>=text.right,'buttons clear of the note')
 }
 for(const [i,a] of bar.entries())for(const b of bar.slice(i+1))assert.ok(a.right<=b.left+.5||b.right<=a.left+.5,'buttons side by side')
}
// With the map closed nothing of it is left over the game's own controls.
async function clear(page){
 const state=await page.evaluate(()=>{
   const map=document.querySelector('#bigMap'),covered=[]
   for(const el of document.querySelectorAll('#hud button,#stick,#radar')){
     if(map.contains(el))continue
     const r=el.getBoundingClientRect()
     if(!r.width||!r.height)continue
     const top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)
     if(top&&(map.contains(top)||top.id==='markerTag'))covered.push(el.id||el.textContent)
   }
   return {hidden:map.hidden,shown:getComputedStyle(map).display,covered,focus:document.activeElement?.tagName+'#'+(document.activeElement?.id||'')+(document.activeElement?.closest('#view')?'@view':'')}
 })
 assert.equal(state.hidden,true);assert.equal(state.shown,'none');assert.deepEqual(state.covered,[])
 return state
}
try{
 // Desktop: keyboard, mouse and controller, in free travel and in a battle.
 {
   const size={width:1100,height:620},{page,errors}=await open(size,false)
   await page.click('#start')
   await page.waitForSelector('#radar:visible')
   await frames(page)
   const locked=()=>page.evaluate(()=>document.pointerLockElement===document.querySelector('#view canvas'))
   const held=await locked()
   assert.equal(await isOpen(page),false)
   await page.keyboard.press('Alt+m');assert.equal(await isOpen(page),false,'a browser chord is not the map key')
   await page.keyboard.press('m')
   assert.equal(await isOpen(page),true,'M opens')
   await frames(page);await fits(page,size)
   assert.equal(await page.evaluate(()=>document.activeElement.id),'bigMapView','the map has the keyboard')
   assert.equal(await page.getAttribute('#bigMap','role'),'dialog');assert.ok((await page.getAttribute('#bigMap','aria-label')).length>3)
   assert.ok((await page.getAttribute('#bigMapView','aria-label')).includes('Enter marks'))
   assert.equal(await locked(),held,'opening the map does not take the mouse from the game')
   // The player walks on underneath while the map is up.
   const before=await page.textContent('#address')
   // Backwards: the start of this district faces a wall.
   await page.keyboard.down('s')
   await page.waitForFunction(was=>document.querySelector('#address').textContent!==was,before,{timeout:20000})
   await page.keyboard.up('s')
   assert.equal(await isOpen(page),true)
   // Arrow keys move a cursor; Enter marks and, on the marker, removes.
   for(let i=0;i<5;i++)await page.keyboard.press('ArrowRight')
   for(let i=0;i<3;i++)await page.keyboard.press('ArrowUp')
   assert.match(await note(page),/^Cursor \d+ m north-east of you$/)
   await page.keyboard.press('Enter')
   assert.match(await note(page),/^Marker set · \d+ m north-east of you$/)
   assert.match(await page.textContent('#message'),/^Marker set · \d+ m$/)
   assert.ok(await onRadar(page),'the marker is on the radar')
   await page.keyboard.press('Enter')
   assert.equal(await note(page),'Marker removed')
   assert.equal(await onRadar(page),false)
   // Zoom with the keys, and the cursor pushes the map along at its edge.
   await page.keyboard.press('Equal');await page.keyboard.press('Equal')
   assert.ok(+await page.getAttribute('#bigMapView','data-zoom')>1.6)
   for(let i=0;i<30;i++)await page.keyboard.press('Shift+ArrowLeft')
   await page.keyboard.press('Minus');await page.keyboard.press('Minus');await page.keyboard.press('Minus')
   assert.equal(await page.getAttribute('#bigMapView','data-zoom'),'1.00')
   // The mouse, while the game holds it: it moves the cursor, a click marks.
   if(held){
     await page.mouse.move(400,300);await page.mouse.move(520,360)
     await page.mouse.down();await page.mouse.up()
     assert.match(await note(page),/^Marker set/)
     await page.mouse.wheel(0,-300)
     await frames(page)
     assert.ok(+await page.getAttribute('#bigMapView','data-zoom')>1.2,'the wheel zooms')
     await page.mouse.down();await page.mouse.up()
     assert.equal(await note(page),'Marker removed','a second click on it takes it away')
   }
   const ammo=await page.textContent('#rounds')
   await page.keyboard.press('j');await frames(page)
   assert.equal(await page.textContent('#rounds'),ammo,'nothing fires under the map')
   // Tab stays inside the map.
   const stops=[]
   for(let i=0;i<5;i++){await page.keyboard.press('Tab');stops.push(await page.evaluate(()=>document.activeElement.id))}
   assert.deepEqual(stops,['bigMapOut','bigMapIn','bigMapMark','bigMapClose','bigMapView'])
   if(out)await page.screenshot({path:out+'/big-map-desktop.png'})
   await page.keyboard.press('m')
   let closed=await clear(page)
   assert.equal(closed.focus,'CANVAS#@view','focus is back in the game')
   assert.equal(await locked(),held,'and the mouse still looks around')
   assert.equal(await page.isHidden('#panel'),true,'the game was never paused')
   // The second key, and Escape closes without pausing.
   await page.keyboard.press('Comma');assert.equal(await isOpen(page),true,', opens too')
   await page.keyboard.press('Escape')
   closed=await clear(page)
   await frames(page)
   assert.equal(await page.isHidden('#panel'),true,'Escape closed the map, not the game')
   assert.equal(closed.focus,'CANVAS#@view')
   await page.keyboard.press('Escape')
   await page.waitForSelector('#panel:visible')
   await page.keyboard.press('m');assert.equal(await isOpen(page),false,'not from the pause menu')
   await page.click('#start');await page.waitForSelector('#radar:visible')
   // The middle button marks what is in view without opening the map.
   await page.mouse.move(500,300);await page.mouse.move(500,420)
   await frames(page)
   if(await locked()){
     await page.mouse.down({button:'middle'});await page.mouse.up({button:'middle'})
     await page.waitForFunction(()=>/^Marker set · \d+ m$/.test(document.querySelector('#message').textContent),null,{timeout:5000})
     assert.equal(await isOpen(page),false)
     assert.ok(await onRadar(page))
     await page.waitForFunction(()=>/^◆ \d+ m$/.test(document.querySelector('#markerTag').textContent)&&!document.querySelector('#markerTag').hidden)
     await page.mouse.down({button:'middle'});await page.mouse.up({button:'middle'})
     await page.waitForFunction(()=>document.querySelector('#message').textContent==='Marker removed')
     assert.equal(await page.isHidden('#markerTag'),true)
   }
   // A controller: D-pad right opens, the right stick moves the cursor, A
   // marks, the triggers zoom, B closes.
   const press=async(i,ms=120)=>{await page.evaluate(i=>{window.pad.buttons[i].pressed=true},i);await page.waitForTimeout(ms);await page.evaluate(i=>{window.pad.buttons[i].pressed=false},i);await page.waitForTimeout(80)}
   await page.evaluate(()=>{window.padOn=true});await page.waitForTimeout(150)
   await press(15)
   assert.equal(await isOpen(page),true,'D-pad right opens')
   await page.evaluate(()=>{window.pad.axes[2]=.8;window.pad.axes[3]=-.8});await page.waitForTimeout(300)
   await page.evaluate(()=>{window.pad.axes[2]=0;window.pad.axes[3]=0})
   await press(0)
   assert.match(await note(page),/^Marker set · \d+ m north-east of you$/)
   await press(7,400)
   assert.ok(+await page.getAttribute('#bigMapView','data-zoom')>1.1)
   await press(0)
   assert.equal(await note(page),'Marker removed')
   await press(1)
   await clear(page)
   assert.equal(await page.isHidden('#panel'),true)
   await page.evaluate(()=>{window.padOn=false})
   console.log('Big map free travel passed'+(held?'':' (the mouse was not held: those steps were skipped)'))
   // In a battle with a squad: the ring is drawn, the squad is told, and the
   // marker is gone when the battle is.
   assert.deepEqual(errors,[])
   await page.close()
 }
 {
   const {page,errors}=await open({width:1100,height:620},false)
   await page.selectOption('#royaleSquad','3')
   await page.click('#royale')
   await page.waitForSelector('#bail:visible',{timeout:120000})
   await page.keyboard.press('m');assert.equal(await isOpen(page),true,'in the aircraft too')
   for(let i=0;i<4;i++)await page.keyboard.press('ArrowDown')
   await page.keyboard.press('Enter')
   assert.match(await note(page),/^Marker set/)
   await page.waitForFunction(()=>document.querySelector('#message').textContent==='You · Go to the marker',null,{timeout:5000})
   if(out)await page.screenshot({path:out+'/big-map-battle.png'})
   await page.keyboard.press('m')
   assert.ok(await onRadar(page))
   await page.keyboard.press('Escape');await page.waitForSelector('#exit:visible')
   await page.click('#exit');await page.waitForSelector('#start:visible')
   await page.click('#start');await page.waitForSelector('#radar:visible')
   assert.equal(await onRadar(page),false,'a battle takes its marker with it')
   assert.deepEqual(errors,[])
   await page.close()
   console.log('Big map desktop passed: keys, mouse, controller, battle')
 }
 // Touch: the radar and the bag open it, a tap marks and removes, two fingers zoom.
 for(const size of [{width:844,height:390},{width:568,height:320},{width:390,height:760}]){
   const {page,errors}=await open(size,true)
   await page.tap('#start')
   await page.waitForSelector('#radar:visible')
   await page.waitForSelector('#stick:visible')
   await frames(page)
   await clear(page)
   const layout=()=>page.evaluate(()=>[...document.querySelectorAll('#hud button,#stick,#radar')].filter(el=>!el.closest('#bigMap')&&el.getClientRects().length).map(el=>{const r=el.getBoundingClientRect();return [el.id||el.textContent,Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)].join()}))
   const before=await layout()
   const radar=await page.locator('#radar').boundingBox()
   await page.touchscreen.tap(radar.x+radar.width/2,radar.y+radar.height/2)
   assert.equal(await isOpen(page),true,'a tap on the radar opens')
   await frames(page);await fits(page,size)
   assert.match(await note(page),/^Tap to mark/)
   const at={x:Math.round(size.width*.62),y:Math.round(size.height*.58)}
   await page.touchscreen.tap(at.x,at.y)
   assert.match(await note(page),/^Marker set · \d+ m/)
   if(out)await page.screenshot({path:out+'/big-map-'+size.width+'x'+size.height+'.png'})
   // Two fingers spread: the map enlarges and no marker is moved.
   const cdp=await page.context().newCDPSession(page)
   const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
   const cx=size.width*.4,cy=size.height*.45
   await touch('touchStart',{x:cx-20,y:cy,id:1},{x:cx+20,y:cy,id:2})
   for(const d of [30,45,60,80])await touch('touchMove',{x:cx-d,y:cy,id:1},{x:cx+d,y:cy,id:2})
   await touch('touchEnd')
   await frames(page)
   const zoom=+await page.getAttribute('#bigMapView','data-zoom')
   assert.ok(zoom>2.5,'pinch enlarges: '+zoom)
   assert.match(await note(page),/^Marker set/,'a pinch marks nothing')
   // One finger drags the map without marking.
   await touch('touchStart',{x:cx,y:cy,id:1});await touch('touchMove',{x:cx+40,y:cy+30,id:1});await touch('touchEnd')
   assert.match(await note(page),/^Marker set/)
   await page.tap('#bigMapOut');await page.tap('#bigMapOut');await page.tap('#bigMapOut');await page.tap('#bigMapOut')
   assert.equal(await page.getAttribute('#bigMapView','data-zoom'),'1.00')
   await page.tap('#bigMapClose')
   await clear(page)
   assert.ok(await onRadar(page),'the marker shows on the radar')
   assert.deepEqual(await layout(),before,'the controls are where they were')
   // The bag's entry opens it again; a tap on the marker removes it.
   await page.tap('[data-do="pack"]:visible')
   await page.waitForSelector('#bagMap:visible')
   assert.ok(await page.locator('#pack').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight),'the bag still fits with its Map entry')
   await page.tap('#bagMap')
   assert.equal(await isOpen(page),true,'the bag opens the map')
   assert.equal(await page.isHidden('#pack'),true)
   await page.touchscreen.tap(at.x,at.y)
   assert.equal(await note(page),'Marker removed')
   await page.tap('#bigMapClose')
   await clear(page)
   assert.equal(await onRadar(page),false)
   // A long press on the radar marks what is in view, without the map.
   await touch('touchStart',{x:radar.x+radar.width/2,y:radar.y+radar.height/2,id:1})
   await page.waitForTimeout(650)
   await touch('touchEnd')
   assert.equal(await isOpen(page),false)
   await page.waitForFunction(()=>/^(Marker set · \d+ m|Look at the ground or a wall to mark it)$/.test(document.querySelector('#message').textContent),null,{timeout:5000})
   assert.deepEqual(errors,[])
   await page.close()
   console.log('Big map touch passed at',size.width+'×'+size.height)
 }
}finally{await browser.close()}
