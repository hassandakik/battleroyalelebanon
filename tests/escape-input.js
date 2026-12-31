import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:560,height:380},reducedMotion:'reduce'})
 page.setDefaultTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const visible=async selector=>assert.equal(await page.isVisible(selector),true,selector+' should stay visible')
 const chords=async selector=>{
   for(const modifier of ['Control','Alt','Meta','Shift']){
     await page.keyboard.press(modifier+'+Escape')
     await visible(selector)
   }
 }
 const screenshot=name=>process.env.OUT&&page.screenshot({path:process.env.OUT+'/'+name+'-'+gpu+'.png'})
 for(const [open,panel] of [['#open','#settings'],['#explore','#atlas'],['#device','#checks']]){
   await page.click(open)
   await chords(panel)
   await page.keyboard.press('Escape')
   assert.equal(await page.isVisible(panel),false)
   assert.equal(await page.locator(open).evaluate(el=>el===document.activeElement),true)
 }
 await page.click('#start')
 await visible('#hud')
 await chords('#hud')
 await page.keyboard.down('Control')
 await page.keyboard.down('Escape')
 await page.keyboard.up('Control')
 await page.keyboard.up('Escape')
 await visible('#hud')
 // Some platforms deliver only keyup for Escape. A modified release
 // must stay inert, while a plain release retains the pause fallback.
 const release=ctrlKey=>page.evaluate(ctrlKey=>{
   dispatchEvent(new KeyboardEvent('keyup',{code:'Escape',key:'Escape',ctrlKey}))
 },ctrlKey)
 await release(true)
 await visible('#hud')
 await release(false)
 await visible('#panel')
 assert.equal(await page.textContent('#start'),'Resume')
 await page.click('#start')
 for(const event of ['blur','pagehide','freeze']){
   // The browser can consume the keyup while the document is suspended.
   await page.evaluate(event=>{
     dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',ctrlKey:true}))
     const target=event==='freeze'?document:window
     target.dispatchEvent(new Event(event))
   },event)
   await visible('#panel')
   await page.click('#start')
   await release(false)
   assert.equal(await page.isVisible('#panel'),true,event+' must restore the Escape release fallback')
   assert.equal(await page.textContent('#start'),'Resume')
   await screenshot('field-resumed-'+event)
   await page.click('#start')
 }
 await page.click('#footActions [data-do="pack"]')
 await chords('#pack')
 await page.keyboard.down('Escape')
 await visible('#hud')
 assert.equal(await page.isVisible('#pack'),false)
 await page.keyboard.down('Escape')
 await visible('#hud')
 await page.keyboard.up('Escape')
 assert.equal(await page.locator('#footActions [data-do="pack"]').evaluate(el=>el===document.activeElement),true)
 await screenshot('field-after-held-escape')
 await page.click('#footActions [data-do="pack"]')
 await release(true)
 await visible('#pack')
 await release(false)
 assert.equal(await page.isVisible('#pack'),false,'release-only Escape should dismiss the inventory')
 await visible('#hud')
 assert.equal(await page.locator('#footActions [data-do="pack"]').evaluate(el=>el===document.activeElement),true)
 await screenshot('field-after-release-escape')
 await page.keyboard.press('Escape')
 assert.equal(await page.textContent('#start'),'Resume')
 await page.click('#exit')
 await page.click('#battle')
 await page.selectOption('#format','FFA')
 await page.click('#solo')
 await visible('#combatHUD')
 await chords('#combatHUD')
 await page.keyboard.down('Escape')
 await visible('#resumeSolo')
 await page.click('#resumeSolo')
 await page.keyboard.down('Escape')
 await visible('#combatHUD')
 await page.keyboard.up('Escape')
 await screenshot('arena-after-held-escape')
 await release(true)
 await visible('#combatHUD')
 await release(false)
 await visible('#resumeSolo')
 assert.equal(await page.locator('#resumeSolo:focus').count(),1)
 await screenshot('arena-after-release-escape')
 await page.click('#resumeSolo')
 await page.keyboard.press('Escape')
 await visible('#resumeSolo')
 assert.deepEqual(errors,[])
 console.log('Escape actions, repeats, browser chords and release fallback passed',browser.version(),{gpu})
}finally{await browser.close()}
