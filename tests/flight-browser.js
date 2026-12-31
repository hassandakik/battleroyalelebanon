// Actual packaged scene and generated audio under Chromium. The results
// on a software adapter are visual/functional only, not device qualification.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:768,height:480},hasTouch:true,reducedMotion:'reduce',offline:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Touch',quality:'Low',period:'Noon',fieldVolume:'25'}))
   const proto=AudioBufferSourceNode.prototype,start=proto.start,stop=proto.stop
   window.flightSounds=[]
   proto.start=function(...args){window.flightSounds.push({voice:this,seconds:this.buffer.duration,loop:this.loop,stopped:false});return start.apply(this,args)}
   proto.stop=function(...args){const row=window.flightSounds.find(s=>s.voice===this);if(row)row.stopped=true;return stop.apply(this,args)}
 })
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#royale:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#royale')
 await page.waitForSelector('#bail:visible')
 await page.waitForFunction(()=>window.flightSounds.filter(s=>s.loop&&s.seconds===2&&!s.stopped).length===2)
 const out=process.env.OUT||tmpdir()
 const before=await page.screenshot({path:out+'/flight-exterior.jpg',type:'jpeg',quality:78})
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
 await touch('touchStart',[{x:380,y:270,id:1}])
 await touch('touchMove',[{x:560,y:270,id:1}])
 await touch('touchEnd',[])
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const after=await page.screenshot({path:out+'/flight-orbit.jpg',type:'jpeg',quality:78})
 assert.notDeepEqual(before,after)
 async function pressDuringChord(id,pointerType,status){
   const {x,y,width,height}=await page.locator(id).boundingBox()
   const point={x:Math.round(x+width/2),y:Math.round(y+height/2)}
   const pointer=(type,button,buttons,offset=0)=>cdp.send('Input.dispatchMouseEvent',{
     type,button,buttons,pointerType,x:point.x+offset,y:point.y
   })
   await pointer('mousePressed','right',2)
   await pointer('mouseMoved','none',2,4)
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
   const stage=await page.locator('#matchStatus').textContent()
   assert.match(stage,status,'secondary-only hold must preserve the flight stage')
   await pointer('mousePressed','left',3)
   await pointer('mouseReleased','left',2)
   await pointer('mouseReleased','right',0)
   return stage
 }
 const bailChord=process.env.BAIL_CHORD,bailKey=process.env.BAIL_KEY,chord=process.env.JUMP_CHORD
 let remaining
 if(bailChord){
   const stage=await pressDuringChord('#bail',bailChord,/Transport/)
   remaining=Number(stage.match(/Transport · (\d+)s/)?.[1])
   assert.ok(remaining>=4,'manual exit requires at least four seconds on the flight timer')
   // A manual press should exit well before the flight timer expires.
   await page.waitForFunction(()=>document.querySelector('#bail').hidden,null,{timeout:2500})
 }else if(bailKey){
   await page.locator('#bail').focus()
   await page.keyboard.press(bailKey)
 }else await page.tap('#bail')
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Free fall'))
 await page.waitForFunction(()=>window.flightSounds.some(s=>s.loop&&s.seconds===2&&s.stopped))
 if(chord)await pressDuringChord('#jump',chord,/Free fall/)
 else if(process.env.JUMP_KEY){
   await page.locator('#pause').focus()
   await page.keyboard.press('Tab')
   assert.equal(await page.locator('#jump:focus-visible').count(),1)
   await page.keyboard.press(process.env.JUMP_KEY)
 }else await page.tap('#jump')
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Parachute'),null,{timeout:chord?10000:30000})
 const altitude=Number((await page.locator('#matchStatus').textContent()).match(/Parachute · (\d+) m/)?.[1])
 assert.ok(altitude>100,'expected manual chute deployment above the automatic deployment height, got '+altitude+' m')
 await page.waitForFunction(()=>window.flightSounds.some(s=>Math.abs(s.seconds-.42)<.001))
 assert.equal(await page.locator('#trigger').isHidden(),true)
 assert.equal(await page.locator('#reticle').isHidden(),true)
 assert.equal(await page.locator('#vitals').isHidden(),true)
 assert.equal(await page.locator('#jump').isVisible(),true)
 await page.waitForTimeout(500)
 await page.screenshot({path:out+'/flight-parachute.jpg',type:'jpeg',quality:78})
 await page.tap('#pause')
 await page.waitForFunction(()=>window.flightSounds.filter(s=>s.loop).every(s=>s.stopped))
 assert.deepEqual(errors,[])
 console.log('Sidon transport, touch orbit, manual chute and pause',chord||process.env.JUMP_KEY||'Touch',altitude+' m',browser.version(),{gpu,bail:bailChord||bailKey||'Touch',remaining})
}finally{await browser.close()}
