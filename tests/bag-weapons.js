// The weapon row in the bag: a press takes a weapon in hand, and a drag
// leaves one on the ground. Run after `npm run build && node preview.js`.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-webgpu']})
try{
 for(const mode of ['Keyboard','Touch']){
   const touch=mode==='Touch'
   const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:960,height:600},hasTouch:touch,reducedMotion:'reduce'})
   page.setDefaultTimeout(90000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(mode=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode})),mode)
   await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
   await page.click('#start')
   await page.waitForSelector('#vitals')
   const open=async()=>{
     if(touch)await page.tap('#footActions [data-do="pack"]');else await page.keyboard.press('b')
     await page.locator('#pack').waitFor()
   }
   const chips=()=>page.$$eval('#guns .gun',list=>list.map(b=>b.textContent+(b.getAttribute('aria-pressed')==='true'?' *':'')+(b.disabled?' (off)':'')))
   const rounds=()=>page.textContent('#rounds')
   await open()
   await page.waitForFunction(()=>document.querySelector('#guns .gun').textContent.includes('Carbine'))
   assert.deepEqual(await chips(),['1  Carbine  24 *','2  Empty (off)','4  Pistol  12'])
   // The weapon row and the drop area fit inside the bag.
   assert.ok(await page.$eval('#pack',el=>el.scrollWidth<=el.clientWidth))
   // A press on the pistol takes it in hand.
   const pistol=page.locator('#guns .gun').nth(2)
   if(touch)await pistol.tap();else await pistol.click()
   await page.waitForFunction(()=>document.querySelectorAll('#guns .gun')[2].getAttribute('aria-pressed')==='true')
   assert.deepEqual(await chips(),['1  Carbine  24','2  Empty (off)','4  Pistol  12 *'])
   // Dragging the carbine onto the drop area leaves it on the ground; its
   // rounds go back to the pack.
   const centre=async sel=>{const r=await page.locator(sel).boundingBox();return {x:r.x+r.width/2,y:r.y+r.height/2}}
   const from=await centre('#guns .gun:nth-child(1)'),to=await centre('#gunDrop')
   if(touch){
     const cdp=await page.context().newCDPSession(page)
     const send=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]})
     await send('touchStart',from)
     for(let i=1;i<=6;i++)await send('touchMove',{x:from.x+(to.x-from.x)*i/6,y:from.y+(to.y-from.y)*i/6})
     await send('touchEnd')
   }else{
     await page.mouse.move(from.x,from.y);await page.mouse.down()
     await page.mouse.move((from.x+to.x)/2,(from.y+to.y)/2,{steps:3});await page.mouse.move(to.x,to.y,{steps:3})
     await page.mouse.up()
   }
   await page.waitForFunction(()=>document.querySelector('#guns .gun').textContent.includes('Empty'))
   assert.deepEqual(await chips(),['1  Empty (off)','2  Empty (off)','4  Pistol  12 *'])
   await page.waitForFunction(()=>/^1 {3}Rounds × 72/.test(document.querySelector('#slots button').textContent))
   // With only the pistol, the empty slots and Swap change nothing.
   if(touch)await page.tap('#pack [data-do="cycle"]');else await page.click('#pack [data-do="cycle"]')
   await page.waitForTimeout(300)
   assert.deepEqual(await chips(),['1  Empty (off)','2  Empty (off)','4  Pistol  12 *'])
   if(touch)await page.tap('#packDone');else await page.keyboard.press('b')
   await page.locator('#pack').waitFor({state:'hidden'})
   assert.match(await rounds(),/^12 \/ 72 +PISTOL/)
   // The carbine lies at the feet, beside the range's own case. Collecting
   // brings it back with an empty magazine, and a main weapon comes to hand.
   if(touch)await page.tap('#footActions [data-do="take"]');else await page.keyboard.press('f')
   await page.waitForFunction(()=>/collected|equipped/.test(document.querySelector('#message').textContent),null,{timeout:20000})
   await page.waitForFunction(()=>!/PISTOL/.test(document.querySelector('#rounds').textContent),null,{timeout:20000})
   await open()
   await page.waitForFunction(()=>[...document.querySelectorAll('#guns .gun')].some(b=>b.textContent.includes('Carbine')),null,{timeout:20000})
   const after=await chips()
   assert.ok(after.slice(0,2).some(c=>/Carbine {2}\d+/.test(c)),after.join(' | '))
   assert.ok(!after[2].endsWith('*'),'the pistol is put away: '+after.join(' | '))
   if(touch)await page.tap('#packDone');else await page.keyboard.press('b')
   await page.locator('#pack').waitFor({state:'hidden'})
   console.log(mode,'weapon row passed')
   assert.deepEqual(errors,[])
   await page.close()
 }
}finally{await browser.close()}
