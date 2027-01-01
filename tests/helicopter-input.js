// Exercise real browser events in the district. The test server exposes the
// simulation for setup and measurement so bot routing cannot change the test.
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {chromium} from 'playwright'
import {createServer} from 'vite'

const gpu=process.env.GPU==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'helicopter-input-fixture',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code+`
     window.helicopterTest={
       stage(){
         game.begin({seed:10,skill:0,size:1});
         const {x,y,z,yaw}=game.cars.cars.find(v=>v.fly).spawn;
         game.reset();
         game.cars.scatter([{x,y,z,yaw,kind:'Helicopter'}]);
         sim.teleport({x:x+2.7*Math.cos(yaw),y:y+1.2,z:z-2.7*Math.sin(yaw)});
         for(let i=0;i<40;i++)game.tick();
         render();
         return sim.grounded();
       },
       raise(){game.driving().y+=28},
       step(ticks){
         for(let i=0;i<ticks;i++)game.tick();
         return game.driving()?.lift;
       },
       hold(){cancelAnimationFrame(loop)},
       redraw(){render()}
     };
   `
 }
}]})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:768,height:480},hasTouch:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period:'Noon',shadows:'Off'}))
   window.downEvents=[]
   for(const type of ['pointerdown','pointerup','pointercancel','gotpointercapture','lostpointercapture'])window.addEventListener(type,e=>{
     if(type==='pointerdown'&&e.target.id==='jump')window.downPointer=e.pointerId
     if(e.target.id==='jump'||e.pointerType==='touch')window.downEvents.push([type,e.target.id,e.pointerId])
   })
 })
 await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/index.html?area=9`)
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 assert.equal(await page.evaluate(()=>window.helicopterTest.stage()),true,'The pilot must land beside the helicopter')
 await page.waitForFunction(()=>!document.querySelector('#quickRide').hidden && document.querySelector('#quickRide').textContent==='Fly',null,{timeout:8000})
 await page.keyboard.press('t')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Pilot'))
 await page.evaluate(()=>{window.helicopterTest.raise();window.helicopterTest.hold()})
 const step=ticks=>page.evaluate(ticks=>window.helicopterTest.step(ticks),ticks)
 await page.keyboard.down('Space')
 assert.ok(await step(10)>1,'Space must climb before testing Down')
 await page.keyboard.up('Space')
 const hovering=async label=>assert.equal(await step(65),0,label+' must return to hover')
 async function descending(label){
   const lift=await step(10)
   if(lift<-1)return
   const info=await page.evaluate(()=>({health:document.querySelector('#health').textContent,events:window.downEvents.slice(-8)}))
   assert.fail(label+' must start descending, got '+lift+' '+JSON.stringify(info))
 }
 const down=page.getByRole('button',{name:'Down',exact:true})
 const session=await page.context().newCDPSession(page)
 async function position(){
   const {x,y,width,height}=await down.boundingBox()
   return {x:Math.round(x+width/2),y:Math.round(y+height/2)}
 }
 await hovering('Releasing Up')
 console.log('Pilot staged and Up released',{gpu})
 for(const pointerType of ['mouse','pen']){
   const point=await position()
   const event=(type,button,buttons)=>session.send('Input.dispatchMouseEvent',{type,button,buttons,pointerType,...point})
   await event('mousePressed','left',1)
   await descending(pointerType+' primary press')
   await event('mousePressed','right',3)
   await event('mouseReleased','left',2)
   await hovering(pointerType+' primary release with secondary still held')
   await event('mousePressed','left',3)
   await descending(pointerType+' primary recontact with secondary still held')
   await event('mouseReleased','left',2)
   await event('mouseReleased','right',0)
   await hovering(pointerType+' chord end')
   console.log(pointerType+' chords passed')
 }
 for(const key of ['Space','Enter']){
   await down.focus()
   await page.keyboard.down(key)
   await descending('Focused Down with '+key)
   await page.keyboard.up(key)
   await hovering('Down key release '+key)
 }
 await down.focus()
 await page.keyboard.down('Enter')
 await descending('Focused Down before blur')
 await page.locator('#pause').focus()
 await hovering('Down focus loss with Enter still held')
 await page.keyboard.up('Enter')
 await page.keyboard.down('Shift')
 await descending('Shift before pause')
 await page.tap('#pause')
 await page.tap('#start')
 await page.evaluate(()=>window.helicopterTest.hold())
 await hovering('Pause and resume')
 // A repeat after resume belongs to the old press. Holding Up here should
 // still climb even if Shift is held across the pause.
 await page.keyboard.down('Shift')
 await page.keyboard.down('Space')
 assert.ok(await step(10)>1,'A held Shift repeat must leave Up free to climb')
 await page.keyboard.up('Space')
 await page.keyboard.up('Shift')
 await hovering('Fresh Up after resume')
 const touch=(type,touchPoints=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
 const frames=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
 await page.evaluate(()=>{window.downEvents.length=0})
 const point=await position()
 await page.mouse.move(point.x,point.y)
 await page.mouse.down()
 // Changing the pending capture before Chromium applies it produces no
 // capture-loss event. Move once while pressed to activate capture first.
 await page.mouse.move(point.x+3,point.y)
 const captureEvent=type=>page.waitForFunction(type=>window.downEvents.some(([event,,id])=>event===type&&id===window.downPointer),type,{timeout:5000})
 await captureEvent('gotpointercapture')
 await descending('Mouse before capture loss')
 await down.evaluate(el=>{
   if(!el.hasPointerCapture(window.downPointer))throw new Error('Down did not capture the mouse')
   el.releasePointerCapture(window.downPointer)
 })
 await page.mouse.move(point.x-90,point.y)
 await captureEvent('lostpointercapture')
 await hovering('Mouse capture loss with primary still held')
 await page.mouse.up()
 await frames()
 let finger=0
 for(const stop of ['touchCancel','rotation']){
   await touch('touchStart',[{...await position(),id:++finger}])
   await descending('Touch before '+stop)
   if(stop==='rotation'){
     await page.setViewportSize({width:480,height:768})
     await frames()
   }else await touch(stop)
   await hovering('Touch '+stop)
   if(stop!=='touchCancel')await touch('touchEnd')
   await frames()
 }
 await touch('touchStart',[{...await position(),id:++finger}])
 await descending('New touch after rotation')
 await touch('touchEnd')
 await hovering('Touch release')
 await page.evaluate(()=>window.helicopterTest.redraw())
 await page.screenshot({path:(process.env.OUT||tmpdir())+'/helicopter-controls-'+Number(gpu)+'.jpg'})
 assert.deepEqual(errors,[])
 console.log('Sidon helicopter Down: mouse and pen chords, held keyboard activation, focus loss, touch cancellation, capture loss, rotation and fresh touch',browser.version(),{gpu})
}finally{await browser?.close();await server.close()}
