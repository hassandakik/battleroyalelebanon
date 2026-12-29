// Verify independent button transitions during pointer lock. A pointerup
// arrives only after the last button, too late to release the trigger.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage({viewport:{width:720,height:420}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.click('#start')
 await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#view canvas'))
 await page.keyboard.press('f')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.includes('GRIP'))
 const button=side=>({button:side})
 const shots=async()=>parseInt(await page.innerText('#rounds'))
 await page.mouse.down(button('right'))
 await page.waitForSelector('#reticle.scoped')
 await page.mouse.down(button('left'))
 await page.waitForTimeout(550)
 await page.mouse.up(button('left'))
 await page.waitForTimeout(400)
 const left=await shots()
 assert.ok(left<24&&left>0,'Fire while aiming must spend ammunition')
 await page.waitForTimeout(500)
 assert.equal(await shots(),left,'Releasing left must stop firing with right held')
 await page.mouse.up(button('right'))
 await page.mouse.down(button('left'))
 await page.mouse.down(button('right'))
 await page.waitForSelector('#reticle:not(.scoped)',{timeout:5000})
 await page.mouse.up(button('right'))
 const held=await shots()
 await page.waitForFunction(n=>parseInt(document.querySelector('#rounds').textContent)<n,held,{timeout:5000})
 await page.mouse.up(button('left'))
 assert.deepEqual(errors,[])
 console.log('Pointer lock passed both button orders and independent releases')

 const fallback=await browser.newPage({viewport:{width:720,height:420},offline:true})
 fallback.on('pageerror',e=>errors.push(e.message))
 await fallback.addInitScript(()=>{
   HTMLCanvasElement.prototype.requestPointerLock=undefined
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',speed:'5'}))
   const proto=CanvasRenderingContext2D.prototype,rotate=proto.rotate
   proto.rotate=function(angle){
     if(this.canvas.id==='radar')window.heading=angle
     return rotate.call(this,angle)
   }
 })
 await fallback.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await fallback.click('#start')
 await fallback.waitForFunction(()=>Number.isFinite(window.heading))
 const heading=()=>fallback.evaluate(()=>new Promise(resolve=>
   requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(window.heading)))))
 const turn=async(before,pixels,label)=>{
   const offset=(await heading())-before
   assert.ok(Math.abs(offset-pixels*.00055*5)<.001,label+': '+offset)
 }
 const mouse=fallback.mouse
 await mouse.move(330,210)
 const start=await heading()
 await mouse.down(button('left'))
 await mouse.move(365,210)
 await turn(start,35,'fallback primary drag should look')
 await mouse.down(button('right'))
 await mouse.up(button('left'))
 await mouse.move(400,210)
 await turn(start,35,'releasing primary must stop drag with secondary still held')
 await mouse.down(button('left'))
 await mouse.move(422,210)
 await turn(start,57,'pressing primary again during a secondary hold should resume drag')
 await mouse.up(button('right'))
 await mouse.move(447,210)
 await turn(start,82,'releasing secondary must preserve the primary drag')
 await mouse.up(button('left'))
 await mouse.down(button('right'))
 await mouse.move(490,210)
 await turn(start,82,'a secondary-only drag should not move the camera')
 await mouse.down(button('left'))
 await mouse.move(510,210)
 await turn(start,102,'fallback drag should also work when secondary is pressed first')
 await mouse.up(button('left'))
 await mouse.up(button('right'))
 assert.equal(await fallback.evaluate(()=>document.pointerLockElement),null)
 assert.deepEqual(errors,[])
 if(process.env.OUT)await fallback.screenshot({path:process.env.OUT+'/field-mouse-fallback.jpg'})
 console.log('Field drag fallback passed both button orders, releases and re-press')
}finally{await browser.close()}
