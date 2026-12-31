import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:560,height:365},hasTouch:true,offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Auto'}))
   const query=matchMedia('(pointer: coarse)'),match=matchMedia.bind(window)
   let coarse=false
   Object.defineProperty(query,'matches',{get:()=>coarse})
   window.matchMedia=text=>text==='(pointer:coarse)'?query:match(text)
   window.emulatePrimaryPointer=value=>{
     coarse=value
     query.dispatchEvent(new MediaQueryListEvent('change',{matches:value,media:query.media}))
   }
   // The field must also work where pointer lock is unavailable.
   const lock=HTMLCanvasElement.prototype.requestPointerLock
   window.allowPointerLock=()=>{HTMLCanvasElement.prototype.requestPointerLock=lock}
   HTMLCanvasElement.prototype.requestPointerLock=()=>Promise.reject(new Error('Unavailable in this context'))
 })
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const setPointer=coarse=>page.evaluate(coarse=>window.emulatePrimaryPointer(coarse),coarse)
 const click=id=>page.locator('#'+id).evaluate(el=>el.click())
 const visible=async(id,value)=>assert.equal(await page.isVisible(id),value,id+' visibility after pointer change')
 const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const shot=name=>process.env.OUT&&page.screenshot({path:process.env.OUT+'/'+name+'-'+gpu+'.png'})
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const point=async(id,i)=>{
   const {x,y,width,height}=await page.locator(id).boundingBox()
   return {x:x+width/2,y:y+height/2,id:i}
 }
 async function releaseOnSwitch(padId,fireId,field){
   const pad=await point(padId,1),fire=await point(fireId,2)
   const moved=()=>page.locator(padId+' i').evaluate(el=>el.style.transform)
   const ammo=async()=>field?await page.textContent('#rounds'):(await page.textContent('#ammo')).split('/')[1]
   await touch('touchStart',pad,fire)
   pad.y-=25
   await touch('touchMove',pad,fire)
   await frame()
   assert.match(await moved(),/-/)
   await setPointer(false)
   await frame()
   await visible(padId,false)
   assert.equal(await moved(),'')
   const stopped=await ammo()
   pad.y-=10
   await touch('touchMove',pad,fire)
   await page.waitForTimeout(400)
   await frame()
   assert.equal(await moved(),'')
   assert.equal(await ammo(),stopped,'stale touch kept firing after pointer change')
   await setPointer(true)
   await frame()
   await visible(padId,true)
   assert.equal(await moved(),'')
   await touch('touchEnd')
   const fresh=await point(padId,3)
   await touch('touchStart',fresh)
   fresh.y-=25
   await touch('touchMove',fresh)
   await frame()
   assert.match(await moved(),/-/,'fresh touch should regain movement')
   await touch('touchEnd')
 }
 await click('start')
 await page.waitForSelector('#hud:visible')
 await visible('#stick',false)
 await setPointer(true)
 await frame()
 await visible('#stick',true)
 await visible('#jump',true)
 await visible('#trigger',true)
 assert.match(await page.textContent('#info'),/Touch/)
 await shot('auto-field-touch')
 await releaseOnSwitch('#stick','#trigger',true)
 await click('pause')
 await click('exit')
 await setPointer(false)
 await click('battle')
 await page.selectOption('#format','FFA')
 await page.selectOption('#skill','Easy')
 await click('solo')
 await page.waitForFunction(()=>document.querySelector('#ammo').textContent.includes('24 rounds'))
 await visible('#movePad',false)
 await setPointer(true)
 await frame()
 await visible('#movePad',true)
 await visible('#arenaReload',true)
 await shot('auto-rooftops-touch')
 await releaseOnSwitch('#movePad','#shoot',false)
 await click('roundPause')
 await click('backBattle')
 await click('open')
 await page.selectOption('#mode','Keyboard')
 await click('back')
 await setPointer(false)
 await click('start')
 await setPointer(true)
 await frame()
 await visible('#stick',false)
 assert.match(await page.textContent('#info'),/Keyboard \+ mouse/)
 await click('pause')
 await click('exit')
 await click('open')
 await page.selectOption('#mode','Auto')
 await click('back')
 await setPointer(false)
 await page.evaluate(()=>window.allowPointerLock())
 await page.click('#start')
 await page.waitForFunction(()=>!!document.pointerLockElement)
 await setPointer(true)
 await page.locator('#start').filter({hasText:'Resume'}).waitFor()
 assert.equal(await page.locator('#start:focus').count(),1)
 assert.equal(await page.evaluate(()=>document.pointerLockElement===null),true)
 await page.click('#start')
 await visible('#stick',true)
 assert.equal(await page.evaluate(()=>document.pointerLockElement===null),true)
 assert.deepEqual(errors,[])
 console.log(browser.version(),{gpu,field:true,rooftops:true,explicitKeyboard:true,pointerLockHandoff:true})
}finally{await browser.close()}
