// The weapon row in the bag: a press takes a weapon in hand, and a drag
// leaves one on the ground. Run after `npm run preview:offline`.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
const gpu=process.env.GPU==='1'
const modes=['Keyboard','Touch']
const selected=process.argv.slice(2)
assert.ok(selected.every(mode=>modes.includes(mode)),'Expected Keyboard or Touch')
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu']),
]})
try{
 for(const mode of selected.length?selected:modes){
   const touch=mode==='Touch'
   const page=await browser.newPage({viewport:touch?{width:844,height:390}:{width:960,height:600},hasTouch:touch,reducedMotion:'reduce'})
   page.setDefaultTimeout(90000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(mode=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode})),mode)
   await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
   await page.click('#start')
   await page.waitForSelector('#vitals')
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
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
   const carbine=page.locator('#guns .gun').first(),from=await centre('#guns .gun:first-child'),to=await centre('#gunDrop')
   const mid={x:(from.x+to.x)/2,y:(from.y+to.y)/2}
   const dragging=()=>carbine.evaluate(b=>b.classList.contains('dragging')||!!b.style.translate)
   const dropReady=()=>page.locator('#gunDrop').evaluate(b=>b.classList.contains('drop-target'))
   const clearDrag=()=>page.waitForFunction(()=>!document.querySelector('#guns .dragging,#guns .drop-target')&&
     !document.querySelector('#guns .gun').style.translate)
   const screenshot=async name=>{
     if(process.env.REVIEW_DIR)await page.screenshot({path:`${process.env.REVIEW_DIR}/${gpu?'gpu':'gl'}-${mode}-${name}.png`})
   }
   if(touch){
     const cdp=await page.context().newCDPSession(page)
     const send=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
     const first={...from,id:1},moved={...mid,id:1},second={...await centre('#guns .gun[data-slot="2"]'),id:2}
     await send('touchStart',first)
     await send('touchMove',moved)
     assert.equal(await dragging(),true)
     await send('touchStart',moved,second)
     await send('touchMove',{...to,id:1},second)
     assert.equal(await dropReady(),true,'a second finger cannot take over the drag or change its target')
     await screenshot('drag')
     await send('touchCancel')
     await clearDrag()
     assert.deepEqual(await chips(),['1  Carbine  24','2  Empty (off)','4  Pistol  12 *'])

     await send('touchStart',first)
     await send('touchMove',moved)
     assert.equal(await dragging(),true)
     await page.setViewportSize({width:390,height:844})
     await clearDrag()
     await send('touchEnd')
     assert.deepEqual(await chips(),['1  Carbine  24','2  Empty (off)','4  Pistol  12 *'])
     await page.setViewportSize({width:844,height:390})
     await page.waitForFunction(x=>Math.abs(document.querySelector('#guns .gun').getBoundingClientRect().left+
       document.querySelector('#guns .gun').offsetWidth/2-x)<1,from.x)

     await send('touchStart',first)
     for(let i=1;i<=6;i++)await send('touchMove',{x:from.x+(to.x-from.x)*i/6,y:from.y+(to.y-from.y)*i/6,id:1})
     await send('touchEnd')
   }else{
     await page.mouse.move(from.x,from.y);await page.mouse.down({button:'right'})
     await page.mouse.move(mid.x,mid.y,{steps:3})
     const rightDrag=await dragging()
     await page.mouse.up({button:'right'})
     assert.equal(rightDrag,false,'a secondary button cannot drag a weapon')

     await page.mouse.move(from.x,from.y);await page.mouse.down()
     await page.mouse.move(mid.x,mid.y,{steps:3})
     assert.equal(await dragging(),true)
     await page.keyboard.press('b')
     assert.equal(await dragging(),false,'closing the pack clears the dragged chip')
     await page.mouse.up()
     await open()
     assert.deepEqual(await chips(),['1  Carbine  24','2  Empty (off)','4  Pistol  12 *'])

     await carbine.evaluate(b=>b.addEventListener('pointerdown',e=>b.dataset.pointer=e.pointerId,{once:true}))
     await page.mouse.move(from.x,from.y);await page.mouse.down()
     await page.mouse.move(mid.x,mid.y,{steps:3})
     await carbine.evaluate(b=>b.releasePointerCapture(Number(b.dataset.pointer)))
     await page.mouse.move(mid.x,mid.y-1)
     await clearDrag()
     await page.mouse.up()
     assert.deepEqual(await chips(),['1  Carbine  24','2  Empty (off)','4  Pistol  12 *'])

     // An invalid drop must leave the pistol selected and native keyboard activation intact.
     await page.mouse.move(from.x,from.y);await page.mouse.down()
     await page.mouse.move(mid.x,mid.y-90,{steps:3});await page.mouse.up()
     assert.deepEqual(await chips(),['1  Carbine  24','2  Empty (off)','4  Pistol  12 *'])
     await carbine.press('Enter')
     await page.waitForFunction(()=>document.querySelector('#guns .gun').getAttribute('aria-pressed')==='true')
     await pistol.press('Space')
     await page.waitForFunction(()=>document.querySelectorAll('#guns .gun')[2].getAttribute('aria-pressed')==='true')

     await page.mouse.move(from.x,from.y);await page.mouse.down()
     await page.mouse.move(to.x,to.y,{steps:6})
     assert.equal(await dropReady(),true,'Drop stays visible and highlights without moving the slots')
     assert.deepEqual(await centre('#guns .gun:first-child'),from)
     await screenshot('drag')
     await page.mouse.down({button:'right'});await page.mouse.up()
     const heldDrag=await dragging()
     await page.mouse.up({button:'right'})
     assert.equal(heldDrag,false,'primary release ends the drag while the right button is still held')
   }
   await clearDrag()
   await page.waitForFunction(()=>document.querySelector('#guns .gun').textContent.includes('Empty'))
   assert.deepEqual(await chips(),['1  Empty (off)','2  Empty (off)','4  Pistol  12 *'])
   await screenshot('dropped')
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
