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
     if(e.code==='KeyJ')events.push([type,performance.now(),document.getElementById('rounds').textContent])
   },true)
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#start')
 await page.waitForSelector('#vitals:visible')
 const rounds=()=>page.textContent('#rounds')
 const ammo=text=>{
   const match=/^(\d+) \/ (\d+)/.exec(text)
   assert.ok(match,'Missing magazine and reserve: '+text)
   const mag=+match[1],reserve=+match[2]
   assert.ok(mag>=0&&mag<=24&&reserve>=0&&reserve<=144)
   return {mag,reserve,total:mag+reserve}
 }
 const settle=()=>page.evaluate(async()=>{
   const until=performance.now()+350
   for(let i=0;i<6||performance.now()<until;i++)await new Promise(requestAnimationFrame)
 })
 await page.evaluate(()=>{
   const node=document.getElementById('rounds')
   new MutationObserver(()=>events.push([node.textContent,performance.now()])).observe(node,{childList:true})
   // Force the nine-step catch-up path before the same-task tap.
   const until=performance.now()+180
   while(performance.now()<until){}
   for(const type of ['keydown','keyup'])dispatchEvent(new KeyboardEvent(type,{code:'KeyJ'}))
 })
 await settle()
 assert.match(await rounds(),/^23 \/ 48/)
 await page.keyboard.press('r')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.startsWith('24 / 47'))
 // Include a deliberately held press to test automatic fire and release.
 for(const delay of [0,0,0,250]){
   const before=ammo(await rounds()).total
   await page.keyboard.press('j',{delay})
   await settle()
   const after=await rounds()
   await settle()
   const settled=await rounds()
   const events=await page.evaluate(()=>window.events.splice(0))
   const down=events.findLastIndex(([name])=>name==='keydown')
   const up=events.findLastIndex(([name])=>name==='keyup')
   assert.ok(down>=0&&up>down)
   const shots=before-ammo(after).total,atDown=ammo(events[down][2]),atUp=ammo(events[up][2])
   assert.equal(atDown.total,before)
   const whileHeld=atDown.total-atUp.total
   // Reload transfers may change the displayed magazine and reserve but
   // cannot spend rounds. A release before the first frame leaves one tap.
   const expected=atUp.total-(whileHeld===0?1:0)
   console.log({gpu,delay,heldMs:events[up][1]-events[down][1],shots,whileHeld,
     after,settled,atRelease:events[up][2],afterRelease:events.slice(up+1)})
   assert.ok(shots>=1)
   assert.equal(ammo(after).total,expected)
   assert.equal(ammo(settled).total,expected)
   for(const [text] of events.slice(up+1))assert.equal(ammo(text).total,expected)
 }
 // Reproduce the empty-magazine transition deterministically, even when
 // Playwright's keyup would be queued behind an expensive GPU submission.
 await page.keyboard.press('Escape')
 await page.click('#reset')
 await page.waitForFunction(()=>document.getElementById('rounds').textContent.startsWith('24 / 48')&&!document.getElementById('hud').hidden)
 await page.evaluate(()=>{
   const node=document.getElementById('rounds')
   window.events.length=0
   window.emptyRelease=null
   const trace=new MutationObserver(()=>{
     const text=node.textContent
     events.push([text,performance.now()])
     if(!window.emptyRelease&&text.startsWith('0 / 48')){
       window.emptyRelease=text
       dispatchEvent(new KeyboardEvent('keyup',{code:'KeyJ'}))
     }
   })
   trace.observe(node,{childList:true})
   // A repeatable main-thread stall, not a hardware benchmark.
   window.stalls=[]
   function stall(){
     if(stalls.length>=20)return
     const start=performance.now()
     while(performance.now()-start<180){}
     stalls.push(performance.now()-start)
     requestAnimationFrame(stall)
   }
   requestAnimationFrame(stall)
   dispatchEvent(new KeyboardEvent('keydown',{code:'KeyJ'}))
 })
 await page.waitForFunction(()=>window.emptyRelease!==null,{},{timeout:120000})
 assert.match(await page.evaluate(()=>emptyRelease),/^0 \/ 48 · Reload…/)
 await page.waitForFunction(()=>document.getElementById('rounds').textContent==='24 / 24',{},{timeout:120000})
 await settle()
 assert.equal(await rounds(),'24 / 24')
 const trace=await page.evaluate(()=>({events:window.events,stalls:window.stalls}))
 const release=trace.events.findIndex(([type])=>type==='keyup')
 assert.ok(release>=0)
 assert.equal(ammo(trace.events[release][2]).total,48)
 for(const [value] of trace.events.slice(release+1))assert.equal(ammo(value).total,48)
 assert.equal(trace.stalls.length,20)
 assert.ok(trace.stalls.every(ms=>ms>=180))
 console.log({gpu,emptyAtRelease:trace.events[release],afterRelease:trace.events.slice(release+1),
   deliberateStalls:trace.stalls})
 assert.deepEqual(errors,[])
}finally{await browser.close()}
