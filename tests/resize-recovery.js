// Inject graphics failures into the packaged game.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?[
   '--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface'
 ]:['--disable-webgpu'])
]})
try{
 const scenes=['training','settings','arena','warmup']
 for(const scene of process.env.WARMUP_ONLY==='1'?['warmup']:scenes){
   const page=await browser.newPage({viewport:{width:480,height:340},hasTouch:true,reducedMotion:'reduce',offline:true})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(({scene,gpu})=>{
     if(!localStorage.getItem('brl.preferences.1'))
       localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',fieldVolume:'15'}))
     const canvas=HTMLCanvasElement.prototype,width=Object.getOwnPropertyDescriptor(canvas,'width')
     Object.defineProperty(canvas,'width',{...width,set(value){
       if(window.failNextResize&&this.parentElement?.id==='view'&&value!==this.width){
         window.failNextResize=false
         window.resizeFailures=(window.resizeFailures||0)+1
         throw new Error('Injected drawing buffer resize failure')
       }
       width.set.call(this,value)
     }})
     window.audioLoops=0
     const audio=AudioBufferSourceNode.prototype,{start,stop}=audio
     audio.start=function(...args){if(this.loop)window.audioLoops++;return start.apply(this,args)}
     audio.stop=function(...args){if(this.loop)window.audioLoops--;return stop.apply(this,args)}
     if(scene==='warmup'&&!sessionStorage.warmupFailure){
       const tokens=DOMTokenList.prototype,{toggle}=tokens
       const timer=window.setTimeout
       let rehearsing=false,draws=0
       window.setTimeout=function(callback,delay,...args){
         if(delay!==60)return timer.call(this,callback,delay,...args)
         return timer.call(this,(...values)=>{
           rehearsing=true;draws=0
           try{return callback(...values)}finally{rehearsing=false}
         },delay,...args)
       }
       tokens.toggle=function(name,force){
         if(rehearsing&&name==='boarding'&&this===document.getElementById('hud').classList)draws++
         return toggle.apply(this,arguments)
       }
       // The rehearsal draws the flight, the drop and the restored menu.
       const backend=gpu?GPUQueue.prototype:WebGL2RenderingContext.prototype
       const method=gpu?'submit':'drawElements',original=backend[method]
       backend[method]=function(...args){
         if(rehearsing&&draws===3&&!sessionStorage.warmupFailure){
           sessionStorage.warmupFailure='1'
           throw new Error('Injected district warmup restore failure')
         }
         return original.apply(this,args)
       }
     }
   },{scene,gpu})
   const entry=pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href
   await page.goto(entry+(scene==='warmup'?'?area=9':''))
   await page.waitForSelector('#start:enabled',{timeout:90000})
   if(scene!=='warmup')assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   if(scene==='training'){
     await page.tap('#start')
     await page.waitForSelector('#hud:visible')
     assert.equal(await page.evaluate(()=>window.audioLoops),1)
   }else if(scene==='settings'){
     await page.tap('#open')
     await page.selectOption('#quality','High')
     await page.waitForSelector('#settings:visible')
   }else if(scene==='arena'){
     // Resize must recover even when the arena owns the frozen frame.
     const click=id=>page.locator('#'+id).evaluate(button=>button.click())
     await click('battle')
     await page.selectOption('#format','FFA')
     await click('solo')
     await page.waitForSelector('#combatHUD:visible')
     await click('roundPause')
     await page.waitForSelector('#resumeSolo:visible')
   }
   if(scene==='warmup')await page.waitForFunction(()=>sessionStorage.warmupFailure==='1')
   else {
     await page.evaluate(()=>{window.failNextResize=true})
     await page.setViewportSize({width:340,height:480})
     await page.waitForFunction(()=>window.resizeFailures===1)
   }
   await page.locator('#start').and(page.getByRole('button',{name:'Reload',exact:true})).waitFor({timeout:6000}).catch(async error=>{
     throw new Error(scene+' failure did not reach recovery: '+JSON.stringify(errors),{cause:error})
   })
   assert.equal(await page.isVisible('#hud'),false)
   assert.equal(await page.isVisible('#settings'),false)
   assert.equal(await page.isVisible('#lobby'),false)
   assert.equal(await page.isVisible('#combatHUD'),false)
   assert.equal(await page.evaluate(()=>window.audioLoops),0)
   assert.equal(await page.locator('#start:focus').count(),1)
   assert.match(await page.innerText('#info'),/Graphics stopped/)
   assert.equal(await page.isVisible('#fallback'),gpu)
   const snap=name=>process.env.OUT&&page.screenshot({path:process.env.OUT+'/'+name+'.png'})
   await snap((gpu?'gpu':'gl')+'-'+scene+'-recovery')
   if(gpu){
     await page.keyboard.press('Tab')
     assert.equal(await page.locator('#fallback:focus').count(),1)
   }
   await Promise.all([page.waitForEvent('load'),page.keyboard.press('Enter')])
   await page.waitForSelector('#start:enabled',{timeout:90000})
   if(gpu)await page.waitForURL(/#webgl$/)
   if(scene==='warmup'){
     assert.equal(new URL(page.url()).search,'?area=9')
     assert.match(await page.textContent('#start'),/Explore Sidon/)
   }
   assert.match(await page.innerText('#info'),/WebGL 2/)
   assert.equal(await page.locator('#view canvas').count(),1)
   assert.equal(await page.inputValue('#quality'),scene==='settings'?'High':'Low')
   await page.tap('#start')
   await page.waitForSelector('#hud:visible')
   const frame=await page.locator('#view canvas').screenshot()
   assert.ok(frame.length>6000)
   await snap((gpu?'gpu':'gl')+'-'+scene+'-recovered')
   await page.tap('#pause')
   assert.equal(await page.textContent('#start'),'Resume')
   assert.equal(await page.evaluate(()=>window.audioLoops),0)
   assert.deepEqual(errors,[])
   console.log(browser.version(),{source:gpu?'WebGPU':'WebGL 2',scene,recovered:'WebGL 2',canvasCount:1})
   await page.close()
 }
}finally{await browser.close()}
