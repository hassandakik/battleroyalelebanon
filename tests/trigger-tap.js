// Separate same-frame taps from a browser driver's potentially delayed keyup.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Keyboard',quality:'Low'}))
   window.events=[]
   for(const type of ['keydown','keyup'])addEventListener(type,e=>{
     if(e.code==='KeyJ')events.push([type,performance.now()])
   },true)
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#start')
 await page.waitForSelector('#vitals:visible')
 const rounds=()=>page.textContent('#rounds')
 const settle=()=>page.evaluate(async()=>{
   const until=performance.now()+350
   for(let i=0;i<6||performance.now()<until;i++)await new Promise(requestAnimationFrame)
 })
 await page.evaluate(()=>{
   const node=document.getElementById('rounds')
   new MutationObserver(()=>events.push([node.textContent,performance.now()])).observe(node,{childList:true})
   for(const type of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(type,{code:'KeyJ'}))
 })
 await settle()
 assert.match(await rounds(),/^23 \/ 48/)
 await page.keyboard.press('r')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.startsWith('24 / 47'))
 // Include a deliberately held press to test automatic fire and release.
 for(const delay of [0,0,0,250]){
   const before=parseInt(await rounds())
   await page.keyboard.press('j',{delay})
   await settle()
   const after=await rounds()
   await settle()
   const settled=await rounds()
   const events=await page.evaluate(()=>window.events.splice(0))
   const down=events.findLastIndex(([name])=>name==='keydown')
   const up=events.findLastIndex(([name])=>name==='keyup')
   assert.ok(down>=0&&up>down)
   const shots=before-parseInt(after)
   const held=events.slice(down+1,up).filter(([name])=>/^\d+ \//.test(name))
   // Preserve evidence even if the automatic reload completes during the
   // second observation window on a saturated software renderer.
   console.log({gpu,delay,heldMs:events[up][1]-events[down][1],shots,updatesWhileHeld:held.length,
     after,settled,atRelease:events[up-1][0],afterRelease:events.slice(up+1)})
   assert.equal(settled,after)
   // No tick yet at keyup means exactly one buffered shot. Once the
   // first shot was visible no additional round may fire after keyup.
   assert.ok(shots>=1)
   if(!held.length)assert.equal(shots,1)
   else assert.equal(after,held.at(-1)[0])
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
