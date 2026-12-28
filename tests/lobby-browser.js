// Actual local browser: no graphics required for first-screen functionality.
// Desktop and iPhone-sized Chromium contexts are software checks, not hardware.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {local} from '../server/local.js'
let host,browser
try{
 host=local();await once(host,'listening')
 const root='http://127.0.0.1:'+host.address().port+'/'
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 for(const viewport of [{width:1280,height:720},{width:390,height:844},{width:844,height:390}]){
   const page=await browser.newPage({viewport,hasTouch:viewport.width<1000,reducedMotion:'reduce'})
   const errors=[],requests=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>requests.push(r.url()))
   await page.addInitScript(()=>{window.physicsCalls=0;const orig=WebAssembly.instantiate;WebAssembly.instantiate=(...args)=>{window.physicsCalls++;return orig(...args)}})
   await page.goto(root)
   await page.waitForSelector('#matchmaking:enabled')
   assert.equal(await page.evaluate(()=>window.physicsCalls),0)
   assert.equal(await page.locator('canvas').count(),0)
   assert.ok(requests.every(r=>!/(assets\/|Lebanon-.*html|\.bin)/.test(r)))
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width)
   await page.click('[data-scope="south"]')
   assert.equal(await page.inputValue('#area'),'100')
   await page.selectOption('#area','111')
   await page.click('[data-scope="national"]')
   assert.equal(await page.inputValue('#area'),'200')
   await page.click('[data-scope="south"]')
   assert.equal(await page.inputValue('#area'),'111')
   await page.click('[data-scope="arena"]')
   assert.equal(await page.inputValue('#area'),'-1')
   await page.selectOption('#gameMode','FFA')
   assert.equal(await page.isDisabled('#team'),true)
   await page.selectOption('#gameMode','Control')
   await page.reload()
   assert.equal(await page.inputValue('#gameMode'),'Control')
   await page.selectOption('#graphics','Low')
   await page.click('#signIn');await page.waitForSelector('#missions li:visible')
   assert.equal(await page.locator('#missions li').count(),3)
   assert.equal(await page.locator('#missions progress').count(),3)
   assert.equal(await page.locator('#outfitUnlocks .cosmetic').count(),3)
   assert.equal(await page.locator('#outfitUnlocks progress').count(),4)
   assert.equal(await page.locator('#missions progress').evaluateAll(bars=>bars.every(b=>b.value===0&&b.max>0&&b.getAttribute('aria-label'))),true)
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),viewport.width)
   assert.equal(await page.evaluate(()=>window.physicsCalls),0)
   if(process.env.LOBBY_ONLY){assert.deepEqual(errors,[]);await page.close();console.log(viewport,'front screen and authenticated progress passed');continue}
   await page.selectOption('#gameMode','Control');await page.selectOption('#team','2')
   await page.click('#matchmaking')
   await page.waitForSelector('#queue:visible',{timeout:90000})
   assert.equal(await page.inputValue('#format'),'Control')
   assert.equal(await page.inputValue('#squad'),'2')
   assert.equal(await page.inputValue('#quality'),'Low')
   await page.waitForFunction(()=>document.querySelector('#accountName').textContent.startsWith('Cedar '))
   await page.click('#queue');await page.waitForSelector('#members:visible')
   await page.click('#leaveRoom');await page.waitForSelector('#queue:visible')
   assert.deepEqual(errors,[])
   await page.close()
   console.log(viewport,'independent front page, actual browser profile, mode handoff and queue')
 }
 const offline=await browser.newPage({viewport:{width:390,height:844}})
 await offline.route('**/lobby-status',route=>route.abort())
 await offline.goto(root)
 await offline.getByText('Offline play · room server unavailable',{exact:true}).waitFor()
 assert.equal(await offline.locator('#matchmaking').isDisabled(),true)
 assert.equal(await offline.locator('#offline').isEnabled(),true)
 assert.equal(await offline.locator('canvas').count(),0)
 await offline.close()
}finally{await browser?.close();host?.close();host?.closeAllConnections()}
