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
}finally{await browser.close()}
