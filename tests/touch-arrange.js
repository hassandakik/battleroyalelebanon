// Drag, resize and reset the on-screen buttons on the offline district page
// with real touch events, and check the saved layout after a reload.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-webgpu']})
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
   await page.waitForSelector('#start:enabled');await page.tap('#start')
   await page.locator('#trigger').waitFor({state:'visible'})
 }
 const drag=async(from,dx,dy)=>{
   const p={x:from.x+from.width/2,y:from.y+from.height/2,id:1}
   await touch('touchStart',p)
   for(let i=1;i<=6;i++)await touch('touchMove',{...p,x:p.x+dx*i/6,y:p.y+dy*i/6})
   await touch('touchEnd')
 }
 const near=(a,b,slack=2)=>Math.abs(a-b)<=slack
 await open()
 const rounds=await page.textContent('#rounds'),fire=await box('#trigger'),jump=await box('#jump')
 // Move is offered in the bag on touch.
 await page.tap('#footActions [data-do="pack"]');await page.locator('#pack').waitFor()
 await page.tap('#bagLayout')
 await page.locator('#arrangeBar').waitFor();await page.locator('#pack').waitFor({state:'hidden'})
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
 // Reset restores the original places and clears the record.
 await page.tap('#footActions [data-do="pack"]');await page.locator('#pack').waitFor();await page.tap('#bagLayout')
 await page.tap('#arrangeBar [data-a="reset"]');await page.tap('#arrangeBar [data-a="done"]')
 const back=await box('#trigger'),home=await box('#jump')
 assert.ok(near(back.x,fire.x)&&near(back.y,fire.y)&&near(back.width,fire.width)&&near(home.x,jump.x)&&near(home.y,jump.y))
 assert.equal(await page.evaluate(()=>localStorage.getItem('brl.touch-layout.1')),null)
 assert.deepEqual(errors,[])
 console.log('Touch layout editor passed',{fire,moved,grown,edge})
}finally{await browser.close()}
