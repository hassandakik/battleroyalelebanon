// Actual packaged scene and generated audio under Chromium. The results
// on a software adapter are visual/functional only, not device qualification.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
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
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#royale:enabled',{timeout:120000})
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
 await page.tap('#bail')
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Free fall'))
 await page.waitForFunction(()=>window.flightSounds.some(s=>s.loop&&s.seconds===2&&s.stopped))
 if(process.env.JUMP_KEY){
   await page.locator('#pause').focus()
   await page.keyboard.press('Tab')
   assert.equal(await page.locator('#jump:focus-visible').count(),1)
   await page.keyboard.press(process.env.JUMP_KEY)
 }else await page.tap('#jump')
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Parachute'))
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
 console.log('Sidon transport, touch orbit, manual chute and pause',process.env.JUMP_KEY||'Touch',altitude+' m')
}finally{await browser.close()}
