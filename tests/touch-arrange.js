// Drag, resize and reset the on-screen buttons on the offline district page
// with emulated touch input, and check the saved layout after a reload.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,offline:true})
 const page=await context.newPage(),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   if(!localStorage.getItem('brl.preferences.1'))localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',speed:'5'}))
 })
 const cdp=await context.newCDPSession(page)
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const box=id=>page.locator(id).boundingBox()
 const open=async()=>{
   await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
   await page.waitForSelector('#start:enabled',{timeout:90000});await page.tap('#start')
   await page.locator('#trigger').waitFor({state:'visible'})
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 }
 const point=(rect,id=1)=>({x:rect.x+rect.width/2,y:rect.y+rect.height/2,id})
 const shifted=(p,dx,dy)=>({...p,x:p.x+dx,y:p.y+dy})
 const savedLayout=()=>page.evaluate(()=>localStorage.getItem('brl.touch-layout.1'))
 const editor=async()=>{
   await page.tap('#footActions [data-do="pack"]');await page.locator('#pack').waitFor()
   await page.tap('#bagLayout')
   await page.locator('#arrangeBar').waitFor();await page.locator('#pack').waitFor({state:'hidden'})
 }
 const drag=async(from,dx,dy)=>{
   const p=point(from)
   await touch('touchStart',p)
   await touch('touchMove',shifted(p,dx,dy))
   await touch('touchEnd')
 }
 const near=(a,b,slack=2)=>Math.abs(a-b)<=slack
 const same=(a,b)=>near(a.x,b.x)&&near(a.y,b.y)&&near(a.width,b.width)&&near(a.height,b.height)
 await open()
 const rounds=await page.textContent('#rounds'),fire=await box('#trigger'),jump=await box('#jump')
 // Move is offered in the bag on touch.
 await editor()
 // Only the first finger owns the drag. Cancelling restores the committed layout.
 const first=point(fire),other=point(jump,2),part=shifted(first,-40,-20)
 await touch('touchStart',first)
 await touch('touchMove',part)
 const preview=await box('#trigger')
 assert.ok(near(preview.x,fire.x-40))
 await touch('touchStart',part,other)
 await touch('touchMove',shifted(first,-78,-32),other)
 assert.ok(near((await box('#trigger')).x,fire.x-78),'a second finger must leave the first in control')
 assert.ok(same(await box('#jump'),jump))
 await touch('touchCancel')
 assert.ok(same(await box('#trigger'),fire),'touch cancellation restores the original control')
 assert.equal(await savedLayout(),null)
 // Dragging Fire moves it and does not fire.
 await drag(fire,-120,-60)
 let moved=await box('#trigger')
 assert.ok(near(moved.x,fire.x-120)&&near(moved.y,fire.y-60),JSON.stringify([fire,moved]))
 assert.equal(await page.textContent('#rounds'),rounds,'no shot while arranging')
 assert.ok(await page.locator('#trigger.picked').count())
 // Larger twice grows it about its centre.
 await page.tap('#arrangeBar [data-a="larger"]');await page.tap('#arrangeBar [data-a="larger"]')
 const grown=await box('#trigger')
 assert.ok(near(grown.width,fire.width*1.2)&&near(grown.x+grown.width/2,moved.x+moved.width/2),JSON.stringify(grown))
 const committed=await savedLayout()

 // A layout change ends the old gesture. Returning to landscape restores the saved positions.
 const jumpTouch=point(jump)
 await touch('touchStart',jumpTouch)
 await touch('touchMove',shifted(jumpTouch,-65,-40))
 assert.ok(!same(await box('#jump'),jump))
 await page.setViewportSize({width:320,height:568})
 await page.waitForFunction(()=>document.querySelector('#jump').style.translate==='')
 const bar=await box('#arrangeBar')
 assert.ok(bar.x>=8&&bar.x+bar.width<=312,JSON.stringify(bar))
 const targets=await page.locator('#arrangeBar button:visible').evaluateAll(buttons=>buttons.map(button=>{
   const {left,right,width,height}=button.getBoundingClientRect()
   return {left,right,width,height}
 }))
 assert.equal(targets.length,5)
 assert.ok(targets.every(({left,right,width,height})=>left>=8&&right<=312&&width>=44&&height>=44),JSON.stringify(targets))
 if(process.env.REVIEW_DIR)await page.screenshot({path:`${process.env.REVIEW_DIR}/${gpu?'gpu':'gl'}-portrait.png`})
 await touch('touchEnd')
 await page.setViewportSize({width:844,height:390})
 await page.waitForFunction(({x,y})=>{
   const r=document.querySelector('#trigger').getBoundingClientRect()
   return Math.abs(r.x-x)<=2&&Math.abs(r.y-y)<=2
 },grown)
 assert.ok(same(await box('#jump'),jump))
 assert.ok(same(await box('#trigger'),grown))
 assert.equal(await savedLayout(),committed)

 // A lost pointer capture cancels a live preview and lets a fresh drag start.
 await page.locator('#arrange').evaluate(el=>el.addEventListener('pointerdown',e=>{
   el.dataset.testPointer=e.pointerId
 },{once:true}))
 await touch('touchStart',jumpTouch)
 await touch('touchMove',shifted(jumpTouch,-45,-30))
 await page.locator('#arrange').evaluate(el=>el.releasePointerCapture(+el.dataset.testPointer))
 await touch('touchMove',shifted(jumpTouch,-50,-31))
 await page.waitForFunction(()=>document.querySelector('#jump').style.translate==='')
 await touch('touchEnd')
 assert.equal(await savedLayout(),committed)

 // Leaving the page must close the editor and discard the active preview.
 await touch('touchStart',jumpTouch)
 await touch('touchMove',shifted(jumpTouch,-40,-30))
 await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
 await page.locator('#arrange').waitFor({state:'detached'})
 await touch('touchEnd')
 await page.getByRole('button',{name:'Resume',exact:true}).tap()
 await page.locator('#trigger').waitFor({state:'visible'})
 assert.ok(same(await box('#jump'),jump))
 assert.equal(await savedLayout(),committed)
 await editor()
 if(process.env.REVIEW_DIR)await page.screenshot({path:`${process.env.REVIEW_DIR}/${gpu?'gpu':'gl'}-landscape.png`})
 // A drag past the corner stops at the screen edge.
 await drag(await box('#jump'),2000,2000)
 const edge=await box('#jump')
 assert.ok(near(edge.x+edge.width,844)&&near(edge.y+edge.height,390),JSON.stringify(edge))
 await page.tap('#arrangeBar [data-a="done"]')
 await page.locator('#arrange').waitFor({state:'detached'})
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('brl.touch-layout.1')))
 assert.deepEqual(Object.keys(saved).sort(),['jump','trigger']);assert.equal(saved.trigger[2],1.2)
 // The moved Fire button still fires where it now is.
 await page.tap('#trigger')
 await page.waitForFunction(r=>document.querySelector('#rounds').textContent!==r,rounds)
 // A stored record is applied when the page loads. The record is written
 // again at document start: headless Chromium here sometimes drops every key
 // of a file page's storage across a reload, the settings record included.
 await page.addInitScript(record=>localStorage.setItem('brl.touch-layout.1',record),JSON.stringify(saved))
 await open()
 const again=await box('#trigger'),corner=await box('#jump')
 assert.ok(near(again.x,grown.x)&&near(again.y,grown.y)&&near(again.width,grown.width),JSON.stringify([grown,again]))
 assert.ok(near(corner.x,edge.x)&&near(corner.y,edge.y))
 // Free space at the screen edges (Settings): an unmoved control shifts
 // inward, a moved one is only held clear of the strip, and both go back to
 // their places when the space is given up.
 const setEdges=px=>page.evaluate(px=>{for(const id of ['edgeLeft','edgeRight']){const f=document.getElementById(id);f.value=px;f.dispatchEvent(new Event('change'))}},px)
 const stick=await box('#stick'),strip=844*.07
 await setEdges('60')
 const held=await box('#jump'),inward=await box('#stick')
 assert.ok(near(held.x+held.width,844-strip)&&near(held.y,corner.y),'the corner button leaves the right strip free '+JSON.stringify(held))
 assert.ok(same(await box('#trigger'),again),'a button already clear of the strip keeps its place')
 assert.ok(near(inward.x,stick.x+strip)&&near(inward.y,stick.y),'an unmoved control shifts inward '+JSON.stringify([stick,inward]))
 await setEdges('0')
 assert.ok(same(await box('#jump'),corner)&&same(await box('#stick'),stick)&&same(await box('#trigger'),again))
 // Reset restores the original places and clears the record.
 await page.tap('#footActions [data-do="pack"]');await page.locator('#pack').waitFor();await page.tap('#bagLayout')
 await page.tap('#arrangeBar [data-a="reset"]');await page.tap('#arrangeBar [data-a="done"]')
 const back=await box('#trigger'),home=await box('#jump')
 assert.ok(near(back.x,fire.x)&&near(back.y,fire.y)&&near(back.width,fire.width)&&near(home.x,jump.x)&&near(home.y,jump.y))
 assert.equal(await page.evaluate(()=>localStorage.getItem('brl.touch-layout.1')),null)
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU':'WebGL 2','touch layout editor passed',{fire,moved,grown,edge,bar,targets})
}finally{await browser.close()}
