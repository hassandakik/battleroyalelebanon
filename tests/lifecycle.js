import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const fallbackOnly=process.env.FALLBACK_ONLY==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
const url=pathToFileURL('dist/Lebanon-Training.html').href
const errors=[]
async function exerciseLifecycle(){
 const page=await browser.newPage({viewport:{width:360,height:410},hasTouch:true,reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',fieldVolume:'15'}))
   sessionStorage.setItem('brl.intro.1','1')
   window.audioLoops=0
   const source=AudioBufferSourceNode.prototype,start=source.start,stop=source.stop
   source.start=function(...args){if(this.loop)window.audioLoops++;return start.apply(this,args)}
   source.stop=function(...args){if(this.loop)window.audioLoops--;return stop.apply(this,args)}
   const raf=window.requestAnimationFrame.bind(window)
   const cancel=window.cancelAnimationFrame.bind(window)
   const last=new WeakMap(),pending=new Map()
   let order=0
   window.duplicate=null
   window.reusedFrameTime=0
   window.cancelAnimationFrame=id=>{pending.delete(id);cancel(id)}
   window.requestAnimationFrame=fn=>{
     const queuedAt=++order
     const id=raf(t=>{
       pending.delete(id)
       const prior=last.get(fn)
       const began=++order
       if(prior?.timestamp===t){
         // Consecutive requests can receive the same compositor timestamp.
         // Only requests queued before the first began are simultaneous.
         if(queuedAt<prior.began)window.duplicate??={callback:String(fn).slice(0,180),prior,id,t,queuedAt,began}
         else window.reusedFrameTime++
       }
       last.set(fn,{timestamp:t,id,began})
       fn(t)
     })
     for(const [other,callback] of pending){
       if(callback===fn)window.duplicate??={callback:String(fn).slice(0,180),pending:[other,id],queuedAt}
     }
     pending.set(id,fn)
     return id
   }
   window.touches=[]
   document.addEventListener('pointerdown',e=>window.touches.push(e.target.closest('#stick,#jump,canvas')?.id||e.target.tagName),true)
 })
 await page.goto(url)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const click=id=>page.evaluate(id=>document.getElementById(id).click(),id)
 assert.equal(await page.textContent('#fieldReadout'),'15%')
 assert.equal(await page.evaluate(()=>window.audioLoops),0)
 await click('start')
 assert.equal(await page.evaluate(()=>window.audioLoops),1)
 const cdp=await page.context().newCDPSession(page)
 const points=await page.evaluate(()=>['stick','jump'].map((id,i)=>{
   const r=document.getElementById(id).getBoundingClientRect()
   return {x:r.x+r.width/2,y:r.y+r.height/2,id:i+1}
 }))
 points.push({x:175,y:110,id:3})
 const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 await touch('touchStart',points)
 points[0].y-=38;points[2].x+=30
 await touch('touchMove',points)
 await page.waitForFunction(()=>document.querySelector('#stick i').style.transform.includes('-'))
 assert.deepEqual(await page.evaluate(()=>window.touches.sort()),['CANVAS','jump','stick'])
 await touch('touchEnd',[])
 for(let i=0;i<20;i++){
   if(i)await click('start')
   await page.setViewportSize(i%2?{width:360,height:410}:{width:410,height:360})
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
   assert.ok((await page.screenshot()).length>6000)
   await page.evaluate(i=>{
     if(i%2){document.dispatchEvent(new Event('freeze'));document.dispatchEvent(new Event('resume'))}
     else{dispatchEvent(new Event('pagehide'));dispatchEvent(new Event('pageshow'))}
   },i)
   assert.equal(await page.textContent('#start'),'Resume')
   assert.equal(await page.evaluate(()=>window.duplicate),null)
   assert.equal(await page.evaluate(()=>window.audioLoops),0)
 }
 const detected=await page.evaluate(()=>{
   const same=()=>{}
   const a=requestAnimationFrame(same),b=requestAnimationFrame(same)
   cancelAnimationFrame(a);cancelAnimationFrame(b)
   return window.duplicate?.pending?.[0]===a&&window.duplicate?.pending?.[1]===b
 })
 assert.equal(detected,true,'two concurrent requests must still trigger the duplicate detector')
 await click('exit');await click('device');await click('quick')
 await page.waitForFunction(()=>document.querySelector('#testStatus').textContent.includes('Clear'))
 assert.equal(await page.evaluate(()=>window.audioLoops),0)
 await click('pause')
 const download=page.waitForEvent('download')
 await click('export')
 const report=JSON.parse(await readFile(await (await download).path(),'utf8'))
 assert.equal(report.complete,false)
 assert.ok(report.resources.length&&report.build)
 assert.deepEqual(errors,[])
 console.log(browser.version(),report.backend,'20 lifecycle passes, three touches, partial export',report.build,
   {reusedFrameTime:await page.evaluate(()=>window.reusedFrameTime)})
 await page.close()
}
try{
 if(!fallbackOnly)await exerciseLifecycle()
 if(gpu){
   for(const denyWebGL of [false,true]){
     const first=await browser.newPage({viewport:{width:480,height:340},hasTouch:true,reducedMotion:'reduce'})
     first.on('pageerror',e=>errors.push(e.message))
     await first.addInitScript(denyWebGL=>{
       localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
       sessionStorage.drawBoots=String(Number(sessionStorage.drawBoots||0)+1)
       if(location.hash==='#webgl'){
         if(denyWebGL){
           const get=HTMLCanvasElement.prototype.getContext
           HTMLCanvasElement.prototype.getContext=function(kind,...args){
             return kind==='webgl2'?null:get.call(this,kind,...args)
           }
         }
         return
       }
       const submit=GPUQueue.prototype.submit
       GPUQueue.prototype.submit=function(...args){
         if(!sessionStorage.drawFailed){
           sessionStorage.drawFailed='yes'
           throw new Error('Injected first WebGPU submission failure')
         }
         return submit.apply(this,args)
       }
     },denyWebGL)
     await first.goto(url+'?area=9')
     await first.waitForFunction(()=>sessionStorage.drawFailed==='yes',{},{timeout:120000})
     await first.waitForURL(/\?area=9#webgl$/,{timeout:8000}).catch(async error=>{
       throw new Error('First WebGPU submission must recover automatically: '+await first.innerText('#info'),{cause:error})
     })
     const expected=denyWebGL?'Reload':'Explore Sidon'
     await first.waitForFunction(expected=>document.querySelector('#start:enabled')?.textContent.includes(expected),expected,{timeout:120000})
     assert.equal(await first.evaluate(()=>sessionStorage.drawBoots),'2')
     if(denyWebGL){
       assert.equal(await first.isVisible('#fallback'),false)
       assert.match(await first.innerText('#info'),/Graphics stopped\. Reload to try again\./)
       console.log('Unavailable WebGL after first submission failure left a stable Reload menu')
     }else{
       assert.match(await first.innerText('#info'),/WebGL 2/)
       assert.equal(await first.locator('#view canvas').count(),1)
       await first.tap('#start')
       await first.waitForSelector('#hud:visible')
       const drawn=await first.locator('#view canvas').screenshot({path:(process.env.OUT||'/tmp')+'/first-draw-recovery.png'})
       assert.ok(drawn.length>6000)
       await first.tap('#pause')
       assert.equal(await first.textContent('#start'),'Resume')
       console.log('First WebGPU submission recovered to one playable WebGL canvas in Sidon')
     }
     await first.close()
   }

   // A browser may expose WebGPU even when no adapter can be granted.
   const fallback=await browser.newPage({viewport:{width:440,height:360},reducedMotion:'reduce'})
   fallback.on('pageerror',e=>errors.push(e.message))
   await fallback.addInitScript(()=>{
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
     window.attempts=0
     navigator.gpu.requestAdapter=async()=>{window.attempts++;return null}
   })
   await fallback.goto(url)
   await fallback.waitForSelector('#start:enabled')
   assert.equal(await fallback.evaluate(()=>window.attempts),1)
   assert.match(await fallback.innerText('#info'),/WebGL 2/)
   await fallback.click('#start')
   await fallback.waitForSelector('#vitals')
   assert.equal(await fallback.locator('#view canvas').count(),1)
   const shot=await fallback.locator('#view canvas').screenshot({path:(process.env.OUT||'/tmp')+'/no-adapter.png'})
   assert.ok(shot.length>6000)
   await fallback.click('#pause')
   assert.equal(await fallback.textContent('#start'),'Resume')
   assert.deepEqual(errors,[])
   await fallback.close()
   console.log('Null WebGPU adapter fell back to one playable WebGL canvas')

   const lost=await browser.newPage({viewport:{width:480,height:340},hasTouch:true,reducedMotion:'reduce'})
   lost.on('pageerror',e=>errors.push(e.message))
   let navigations=0
   lost.on('framenavigated',frame=>{if(frame===lost.mainFrame())navigations++})
   await lost.addInitScript(()=>{
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
     const request=GPUAdapter.prototype.requestDevice
     GPUAdapter.prototype.requestDevice=async function(...args){
       const device=await request.apply(this,args)
       device.destroy()
       window.startupLoss=(await device.lost).reason
       return device
     }
   })
   await lost.goto(url+'?area=9')
   await lost.waitForFunction(()=>document.querySelector('#start').textContent.includes('Explore Sidon')&&
     !document.querySelector('#start').disabled)
   assert.equal(await lost.evaluate(()=>window.startupLoss),'destroyed')
   assert.match(await lost.innerText('#info'),/WebGL 2/)
   assert.equal(navigations,1)
   assert.equal(await lost.locator('#view canvas').count(),1)
   await lost.tap('#start')
   await lost.waitForSelector('#hud:visible')
   const frame=await lost.locator('#view canvas').screenshot({path:(process.env.OUT||'/tmp')+'/startup-loss.png'})
   assert.ok(frame.length>6000)
   await lost.tap('#pause')
   assert.equal(await lost.textContent('#start'),'Resume')
   assert.deepEqual(errors,[])
   await lost.close()
   console.log('Lost WebGPU device during initialization used one playable WebGL canvas without reloading')
 }
 const unsupported=await browser.newPage()
 await unsupported.addInitScript(()=>{
   if(navigator.gpu)navigator.gpu.requestAdapter=async()=>null
   const context=HTMLCanvasElement.prototype.getContext
   HTMLCanvasElement.prototype.getContext=function(kind,...args){return kind==='webgl2'?null:context.call(this,kind,...args)}
 })
 await unsupported.goto(url)
 await unsupported.waitForSelector('#start:enabled')
 assert.equal(await unsupported.textContent('#start'),'Reload')
 assert.equal(await unsupported.isVisible('#fallback'),false)
 console.log('Unsupported startup handled')
}finally{await browser.close()}
