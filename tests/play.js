import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
// Permit a fresh browser for either full gameplay section when a software
// renderer struggles with consecutive world startup. Default is unchanged.
const section=process.env.PLAY_SECTION
assert.ok(!section||['training','vehicle'].includes(section),'PLAY_SECTION')
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
import {pathToFileURL} from 'node:url'
try{
 const page=await browser.newPage({viewport:gpu?{width:900,height:540}:{width:390,height:760},hasTouch:!gpu})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text())){console.error(m.text());errors.push(m.text())}})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low'})))
 await page.addInitScript(()=>{
   window.sounds=[];window.loops=0
   window.sameStrokeWrites=0
   const attribute=Element.prototype.setAttribute
   Element.prototype.setAttribute=function(name,value){
     if(name==='stroke-dashoffset'&&this.classList.contains('elapsed')&&this.getAttribute(name)===value)
       window.sameStrokeWrites++
     return attribute.call(this,name,value)
   }
   const frame=window.requestAnimationFrame.bind(window)
   window.requestAnimationFrame=fn=>frame(now=>{
     window.lastFrameTime=window.holdFrameTime??now
     fn(window.lastFrameTime)
   })
   const source=AudioBufferSourceNode.prototype,start=source.start,stop=source.stop
   source.start=function(...args){
     window.sounds.push(Math.round(this.buffer.duration*1000))
     if(this.loop)window.loops++
     return start.apply(this,args)
   }
   source.stop=function(...args){
     if(this.loop)window.loops--
     return stop.apply(this,args)
   }
 })
 const base=pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href
 async function open(url){
   await page.goto(url)
   await page.waitForSelector('#start:enabled')
   console.log(await page.innerText('#info'))
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   await page.click('#open')
   assert.equal(await page.inputValue('#fieldVolume'),'0')
   await page.press('#fieldVolume','ArrowRight')
   assert.equal(await page.innerText('#fieldReadout'),'5%')
   await page.selectOption('#weather','Rain')
   await page.click('#back')
   await page.click('#start');await page.waitForSelector('#vitals')
 }
 const shot=name=>page.screenshot({path:(process.env.OUT||'/tmp')+'/'+name+gpu+'.jpg'})
 const action=(key,name)=>gpu?page.keyboard.press(key):page.tap('[data-do="'+name+'"]')
 if(section!=='vehicle'){
 await open(base)
 await page.waitForFunction(text=>document.querySelector('#message').textContent===text,gpu?'F · Collect supplies':'Loot nearby')
 await shot('armed')
 await action('f','take')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.includes('GRIP'))
 await action('b','pack');await shot('bag')
 await action('g','plate')
 await action('v','view')
 assert.equal(await page.inputValue('#viewMode'),'First person')
 if(gpu)await page.keyboard.press('b')
 else await page.tap('#packDone')
 await shot('first')
 if(gpu)await page.keyboard.press('z')
 else {
   await page.waitForSelector('#zoom')
   const z=await page.locator('#zoom').boundingBox()
   for(const id of ['#trigger','#jump','#stick']){
     const b=await page.locator(id).boundingBox()
     assert.ok(z.x+z.width<=b.x||b.x+b.width<=z.x||z.y+z.height<=b.y||b.y+b.height<=z.y,id)
   }
   await page.tap('#zoom')
 }
 await page.waitForSelector('#zoom[aria-pressed="true"]',{state:'attached'})
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 await page.waitForSelector('#reticle.scoped')
 assert.equal(await page.isVisible('#reticle.scoped path'),false)
 await shot('optic')
 if(gpu)await page.keyboard.press('z')
 else await page.tap('#zoom')
 await page.waitForSelector('#zoom[aria-pressed="false"]',{state:'attached'})
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('50'))
 // The first-shot HUD update can precede the Playwright keyup reply.
 await page.evaluate(()=>{
   const r=document.querySelector('#rounds')
   new MutationObserver(()=>{
     if(!window.sawFirstShot&&r.textContent.startsWith('23 /')){
       // A software renderer can delay the trusted keyup past many
       // simulation ticks. Hold the tested frame after the first shot.
       window.sawFirstShot=true
       window.holdFrameTime=window.lastFrameTime
     }
     console.log('Magazine',r.textContent)
   }).observe(r,{childList:true})
 })
 page.on('console',m=>{if(m.text().startsWith('Magazine'))console.log(m.text())})
 if(gpu)await page.keyboard.press('j')
 else await page.tap('#trigger')
 await page.waitForFunction(()=>window.sawFirstShot===true)
 assert.match(await page.innerText('#rounds'),/^23 \/ 96/)
 // Arm the observer before initiating reload, not after the slow input
 // round trip. Freeze exactly the same visible intermediate ring phase.
 await page.evaluate(()=>{
   const reticle=document.querySelector('#reticle')
   const observer=new MutationObserver(()=>{
     const ring=document.querySelector('#reticle[data-task=reload] .elapsed')
     const left=Number(ring?.getAttribute('stroke-dashoffset'))
     if(left>0&&left<.8&&ring.getBoundingClientRect().width>0){
       window.holdFrameTime=window.lastFrameTime
       observer.disconnect()
     }
   })
   observer.observe(reticle,{attributes:true,subtree:true,attributeFilter:['data-task','stroke-dashoffset']})
   delete window.holdFrameTime
 })
 await action('r','reload')
 await page.waitForFunction(()=>{
   const ring=document.querySelector('#reticle[data-task=reload] .elapsed')
   const left=Number(ring?.getAttribute('stroke-dashoffset'))
   return left>0&&left<.8&&ring.getBoundingClientRect().width>0
 })
 const repeated=await page.evaluate(async()=>{
   const ring=document.querySelector('#reticle .elapsed'),attribute='stroke-dashoffset'
   await new Promise(requestAnimationFrame)
   window.holdFrameTime=window.lastFrameTime
   await new Promise(requestAnimationFrame)
   const offset=ring.getAttribute(attribute)
   window.sameStrokeWrites=0
   for(let i=0;i<6;i++)await new Promise(requestAnimationFrame)
   return {offset,after:ring.getAttribute(attribute),writes:window.sameStrokeWrites}
 })
 assert.equal(repeated.offset,repeated.after,'the reticle must remain steady between simulation ticks')
 assert.ok(Number(repeated.offset)>0,'reload must still be in progress')
 assert.equal(repeated.writes,0,'the renderer rewrote the same reload stroke')
 await shot('reload')
 await page.evaluate(()=>delete window.holdFrameTime)
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.startsWith('24'))
 assert.equal(await page.isVisible('#reticle .elapsed'),false)
 await action('c','crouch')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Crouched'))
 await shot('duck')
 console.log('Kit, firing, reload, crouch passed')
 await page.keyboard.press('Escape')
 assert.equal(await page.evaluate(()=>window.loops),0)
 const clips=await page.evaluate(()=>window.sounds)
 assert.ok(clips.includes(290)&&clips.includes(350)&&clips.filter(d=>d===2000).length>=2,JSON.stringify(clips))
 console.log('Training rain, fire, reload and pause audio passed')
 }
 if(section!=='training'){
 await open(base+'?area=0')
 await page.keyboard.down('s')
 await page.waitForSelector('#quickRide')
 await page.keyboard.up('s')
 if(gpu)await page.keyboard.press('t')
 else await page.tap('#quickRide')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Driver'))
 await shot('car')
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 if(gpu)await page.keyboard.down('w')
 else {
   const {x,y}=await page.locator('#stick').boundingBox()
   await touch('touchStart',[{id:1,x:x+66,y:y+18}])
 }
 await page.waitForFunction(()=>/Car +[1-9]/.test(document.querySelector('#health').textContent))
 if(gpu){await page.keyboard.up('w');await page.keyboard.down('Space')}
 else {
   await touch('touchEnd')
   const {x,y,width,height}=await page.locator('#trigger').boundingBox()
   await touch('touchStart',[{id:2,x:x+width/2,y:y+height/2}])
 }
 await page.waitForFunction(()=>/Car +0 km/.test(document.querySelector('#health').textContent))
 if(gpu)await page.keyboard.up('Space')
 else await touch('touchEnd')
 console.log('First person, throttle and brake passed')
 await action('n','seat')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Seat'))
 if(gpu)await page.keyboard.press('t')
 else await page.tap('#quickRide')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('HP'))
 await page.waitForFunction(()=>window.sounds.includes(1000)&&window.loops===2)
 await page.keyboard.press('Escape')
 assert.equal(await page.evaluate(()=>window.loops),0)
 console.log('Entry, seat, exit and engine start/stop passed')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
