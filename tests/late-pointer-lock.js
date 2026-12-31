import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:560,height:365},offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Auto'}))
   const query=matchMedia('(pointer: coarse)'),nativeMatch=matchMedia.bind(window)
   let coarse=false
   Object.defineProperty(query,'matches',{get:()=>coarse})
   window.matchMedia=text=>text==='(pointer:coarse)'?query:nativeMatch(text)
   window.switchToTouch=()=>{
     coarse=true
     query.dispatchEvent(new MediaQueryListEvent('change',{matches:true,media:query.media}))
   }
   // Retain the native grant and issue it on a fresh browser gesture, with
   // the game already in the state it reached while the request was pending.
   const nativeLock=HTMLCanvasElement.prototype.requestPointerLock
   window.lockEvents=[]
   let requested
   HTMLCanvasElement.prototype.requestPointerLock=function(){requested=this}
   document.addEventListener('pointerlockchange',()=>window.lockEvents.push(!!document.pointerLockElement))
   addEventListener('keydown',e=>{
     if(e.code!=='KeyK'||!requested)return
     const canvas=requested;requested=null
     nativeLock.call(canvas)?.catch(error=>{window.lockError=error.message})
   })
 })
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const visible=async(id,value)=>assert.equal(await page.isVisible(id),value,id+' visibility')
 const grant=async()=>{
   await page.evaluate(()=>{window.lockEvents=[]})
   await page.keyboard.press('k')
   await page.waitForFunction(()=>window.lockEvents.includes(true)||window.lockError)
   assert.equal(await page.evaluate(()=>window.lockError),undefined)
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   assert.equal(await page.evaluate(()=>!!document.pointerLockElement),false,'late pointer lock captured the cursor')
   assert.deepEqual(await page.evaluate(()=>window.lockEvents),[true,false])
 }
 const snap=name=>process.env.OUT&&page.screenshot({path:process.env.OUT+'/'+name+'-'+gpu+'.png'})
 await page.click('#start')
 await page.waitForSelector('#hud:visible')
 await page.click('#pause')
 await grant()
 assert.equal(await page.locator('#start:focus').count(),1)
 await snap('paused')

 await page.click('#start')
 await page.keyboard.press('b')
 await page.waitForSelector('#pack:visible')
 await grant()
 assert.equal(await page.evaluate(()=>document.activeElement.closest('#pack')!==null),true)
 await snap('inventory')
 await page.keyboard.press('Escape')
 await visible('#pack',false)
 await visible('#hud',true)
 await page.click('#pause')

 await page.click('#start')
 await page.click('#pause')
 await page.click('#exit')
 await page.click('#device')
 await page.click('#quick')
 await page.waitForSelector('#testStatus:visible')
 await grant()
 await visible('#testStatus',true)
 await visible('#panel',false)
 await page.keyboard.press('Escape')
 await visible('#panel',true)

 await page.click('#start')
 await page.evaluate(()=>window.switchToTouch())
 await visible('#stick',true)
 await grant()
 await page.locator('#start').filter({hasText:'Resume'}).waitFor()
 await page.click('#start')
 await visible('#stick',true)
 assert.equal(await page.evaluate(()=>document.pointerLockElement===null),true)
 await snap('touch-resumed')
 assert.deepEqual(errors,[])
 console.log(browser.version(),{gpu,paused:true,inventory:true,deviceTest:true,touch:true})
}finally{await browser.close()}
