// Real Chromium event path, simulated touch hardware.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-webgpu']})
try{
 const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.click('#battle');await page.selectOption('#format','FFA');await page.click('#solo')
 await page.waitForFunction(()=>document.querySelector('#ammo').textContent.includes('24 rounds'))
 const session=await page.context().newCDPSession(page)
 const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
 const wait=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))))
 const ammo=()=>page.innerText('#ammo')
 await page.touchscreen.tap(300,150)
 await page.waitForFunction(()=>!document.querySelector('#ammo').textContent.includes('24 rounds'))
 const after=await ammo()
 await page.waitForTimeout(450);await wait()
 console.log('Canvas tap, initial and later readings',after,await ammo())
 assert.match(after,/23 rounds/)
 assert.match(await ammo(),/23 rounds/)
 await page.tap('#arenaReload')
 await page.waitForFunction(()=>document.querySelector('#ammo').textContent.includes('Reloading'))
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/arena-reload.png'})
 await page.waitForFunction(()=>document.querySelector('#ammo').textContent.includes('24 rounds'))
 const point=async(id,i)=>{
   const {x,y,width,height}=await page.locator(id).boundingBox()
   return {x:x+width/2,y:y+height/2,id:i}
 }
 const pad=await point('#movePad',1),fire=await point('#shoot',2)
 await touch('touchStart',pad,fire)
 pad.y-=33
 await touch('touchMove',pad,fire)
 await wait()
 const knob=()=>page.evaluate(()=>document.querySelector('#movePad i').style.transform)
 assert.match(await knob(),/-/)
 await page.waitForFunction(()=>!document.querySelector('#ammo').textContent.includes('24 rounds'))
 await touch('touchCancel')
 await wait()
 assert.equal(await knob(),'')
 const stopped=await ammo()
 await page.waitForTimeout(450);await wait()
 assert.equal((await ammo()).split('/')[1],stopped.split('/')[1])
 await page.evaluate(()=>document.dispatchEvent(new Event('freeze')))
 assert.equal(await page.isVisible('#resumeSolo'),true)
 await page.click('#resumeSolo')
 assert.equal(await knob(),'')
 assert.deepEqual(errors,[])
 console.log('Manual reload, two fingers, cancellation and freeze recovery passed')
}finally{await browser.close()}
