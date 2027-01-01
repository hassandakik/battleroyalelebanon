// Keyboard-only weapon management through the packaged training inventory.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu']),
]})

try{
 const page=await browser.newPage({viewport:{width:568,height:320},reducedMotion:'reduce'})
 page.setDefaultTimeout(30000)
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Keyboard'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 const start=page.locator('#start:enabled')
 await start.waitFor()
 await start.press('Enter')
 await page.waitForSelector('#vitals')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Collect supplies'))
 await page.keyboard.press('f')
 await page.keyboard.press('b')
 const pack=page.locator('#pack')
 await pack.waitFor()
 await page.waitForFunction(()=>document.querySelector('.gun[data-slot="1"]').textContent.includes('SMG'))
 const drop=pack.getByRole('button',{name:'Drop equipped weapon'})
 const reorder=pack.getByRole('button',{name:'Reorder main weapons'})
 const chips=pack.locator('.gun')
 const activeId=()=>page.evaluate(()=>document.activeElement.id||document.activeElement.dataset.slot)
 const state=()=>chips.evaluateAll(weapons=>weapons.map(b=>[b.textContent,b.getAttribute('aria-pressed')]))
 const focus=async(id,direction='Tab')=>{
   for(let attempts=0;attempts<25;attempts++){
     if(await activeId()===id)return
     await page.keyboard.press(direction)
   }
   assert.fail('Could not focus '+id)
 }
 const review=async name=>{
   if(process.env.REVIEW_DIR)await page.screenshot({path:`${process.env.REVIEW_DIR}/${gpu?'gpu':'gl'}-${name}.png`})
 }
 assert.equal(await drop.count(),1,'Drop must be a native button with an accessible name')
 assert.equal(await reorder.count(),1,'Reorder must be a native button with an accessible name')
 assert.ok(await pack.evaluate(el=>el.scrollWidth===el.clientWidth),'the actions fit the compact inventory')
 const before=await state()
 assert.deepEqual(before,[['1  Carbine  24','true'],['2  SMG  0','false'],['4  Pistol  12','false']])
 await focus('gunReorder','Shift+Tab')
 await review('reorder')
 await page.keyboard.down('Enter')
 await page.keyboard.down('Enter')
 await page.keyboard.up('Enter')
 await page.waitForFunction(()=>document.querySelector('.gun[data-slot="1"]').textContent.includes('Carbine'))
 assert.deepEqual(await state(),[['1  SMG  0','false'],['2  Carbine  24','true'],['4  Pistol  12','false']])
 assert.equal(await activeId(),'gunReorder')

 await focus('2','Shift+Tab')
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('.gun[data-slot="2"]').getAttribute('aria-pressed')==='true')
 assert.ok(await drop.isDisabled(),'the permanent pistol cannot be dropped')
 await focus('gunReorder')
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('.gun[data-slot="0"]').textContent.includes('Carbine'))
 assert.deepEqual(await state(),[['1  Carbine  24','false'],['2  SMG  0','false'],['4  Pistol  12','true']])

 // Traverse the whole modal to catch focus getting stuck on hidden shop stock.
 const initial=await activeId()
 const tabStops=await pack.locator('button:enabled:visible').count()
 const visited=new Set()
 for(let i=0;i<tabStops;i++){
   await page.keyboard.press('Tab')
   const index=await pack.locator('button:enabled:visible').evaluateAll(buttons=>buttons.indexOf(document.activeElement))
   assert.ok(index>=0&&!visited.has(index),'each Tab must reach a different visible, enabled button')
   visited.add(index)
 }
 assert.equal(await activeId(),initial)
 await focus('0')
 await page.keyboard.press('Enter')
 await focus('gunDrop')
 await review('drop')
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('.gun[data-slot="0"]').disabled)
 await page.waitForFunction(()=>document.querySelector('.gun[data-slot="1"]').textContent.endsWith('32'))
 assert.deepEqual(await state(),[['1  Empty','false'],['2  SMG  32','true'],['4  Pistol  12','false']])
 assert.ok(await reorder.isDisabled(),'reordering requires two main weapons')
 await page.waitForFunction(()=>document.querySelector('#slots button').textContent.includes('Rounds × 88'))
 await focus('gunDrop')
 await page.keyboard.press('Enter')
 await page.waitForFunction(()=>document.activeElement.dataset.slot==='2')
 assert.ok(await drop.isDisabled())
 await review('pistol')

 await page.keyboard.press('Escape')
 await pack.waitFor({state:'hidden'})
 assert.match(await page.innerText('#rounds'),/^12 \/ 120 +PISTOL/)
 await page.keyboard.press('f')
 await page.keyboard.press('b')
 await pack.waitFor()
 await page.waitForFunction(()=>document.querySelectorAll('.gun:not(:disabled)').length===3)
 assert.ok(await reorder.isEnabled())
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU':'WebGL 2','keyboard-only reorder, drop, focus and pickup passed')
}finally{
 await browser.close()
}
