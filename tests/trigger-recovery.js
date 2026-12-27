// Production page; synthetic lifecycle events deliberately omit keyup.
// A new input is required after focus loss, concealment, pause or restart.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:480,height:300},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Touch',quality:'Low'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.waitForSelector('#vitals:visible')
 const rounds=()=>page.textContent('#rounds')
 const frames=()=>page.evaluate(async()=>{
   const until=performance.now()+350
   for(let i=0;i<10||performance.now()<until;i++)await new Promise(requestAnimationFrame)
 })
 async function reset(){
   await page.tap('#pause');await page.tap('#reset')
   await page.waitForFunction(()=>document.querySelector('#rounds').textContent.startsWith('24 / 48')&&!document.getElementById('hud').hidden)
 }
 for(const event of ['blur','visibilitychange','pagehide','freeze']){
   await page.keyboard.down('j')
   await page.waitForFunction(()=>parseInt(document.querySelector('#rounds').textContent)<24)
   const at=await page.evaluate(event=>{
     const rounds=document.getElementById('rounds').textContent
     if(event==='visibilitychange'){
       Object.defineProperty(document,'hidden',{configurable:true,value:true})
       document.dispatchEvent(new Event(event))
       delete document.hidden
       document.dispatchEvent(new Event(event))
     }else if(event==='freeze')document.dispatchEvent(new Event(event))
     else dispatchEvent(new Event(event))
     return rounds
   },event)
   // Even a repeated keydown from the lost press must not re-arm it.
   await page.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ',repeat:true})))
   await page.waitForSelector('#panel:visible')
   await page.tap('#start')
   await frames()
   const after=await rounds()
   console.log({gpu,event,at,after})
   assert.equal(after,at,event+' must release all fire')
   await page.keyboard.up('j')
   await page.evaluate(()=>{
     for(const type of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(type,{code:'KeyJ'}))
   })
   await frames()
   assert.equal(parseInt(await rounds()),parseInt(at)-1,'fresh tap after '+event)
   await reset()
 }
 // Same-task loss of capture before a frame. Synthetic pointer events have
 // no OS pointer to capture; substitute only the native capture call.
 for(const type of ['lostpointercapture','pointercancel']){
   await page.evaluate(type=>{
     const fire=document.getElementById('trigger'),capture=fire.setPointerCapture
     fire.setPointerCapture=()=>{}
     try{
       fire.dispatchEvent(new PointerEvent('pointerdown',{pointerId:123,pointerType:'touch',bubbles:true}))
       fire.dispatchEvent(new PointerEvent(type,{pointerId:123,pointerType:'touch',bubbles:true}))
     }finally{fire.setPointerCapture=capture}
   },type)
   await frames()
   assert.equal(await rounds(),'24 / 48',type+' must discard a not-yet-fired press')
 }
 // Pause while held; use the visible pause control just as on a phone.
 await page.keyboard.down('j')
 await page.waitForFunction(()=>parseInt(document.querySelector('#rounds').textContent)<24)
 await page.tap('#pause')
 const paused=await rounds()
 await page.waitForTimeout(350)
 assert.equal(await rounds(),paused)
 await page.tap('#start')
 await frames()
 assert.equal(await rounds(),paused,'resume must not re-arm held key')
 await page.keyboard.up('j')
 await reset()
 assert.equal(await rounds(),'24 / 48')
 await frames()
 assert.equal(await rounds(),'24 / 48')
 assert.deepEqual(errors,[])
 console.log('Lifecycle, pause, restart and fresh trigger recovery passed')
}finally{await browser.close()}
