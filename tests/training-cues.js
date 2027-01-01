// Exercise the real bundled training loop with mixed input and generated sound.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-webgpu']})
try{
 const page=await browser.newPage({viewport:{width:560,height:340},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Touch',quality:'Low',viewMode:'First person',fieldVolume:'25'}))
   window.samples=[]
   window.bearings=[]
   new MutationObserver(()=>{
     const marker=document.querySelector('.bearing:not([hidden])')
     if(marker)window.bearings.push([marker.classList.contains('impact'),marker.style.transform])
   }).observe(document,{subtree:true,attributes:true,attributeFilter:['hidden','class']})
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...args){
     window.samples.push(Math.round(this.buffer.duration*1000))
     return start.apply(this,args)
   }
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.click('#start')
 const text=async(id,pattern)=>page.waitForFunction(([id,pattern])=>new RegExp(pattern).test(document.getElementById(id).textContent),[id,pattern])
 await text('message','Loot nearby')
 await page.keyboard.press('j')
 await text('rounds','^23 /')
 await page.waitForFunction(()=>window.samples.includes(380))
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/charging.png'})
 await text('health','HP 84')
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/return.png'})
 const marks=await page.evaluate(()=>window.bearings)
 for(const impact of [false,true]){
   assert.ok(marks.some(([hit,turn])=>hit===impact&&Math.abs(parseFloat(turn.split('rotate(')[1]))<.04))
 }
 const sounds=await page.evaluate(()=>window.samples)
 const firstHit=sounds.indexOf(240)
 assert.ok(firstHit>=0)
 // Screen captures can span the beginning of the next charge.
 assert.equal(sounds.slice(0,firstHit).filter(n=>n===380).length,1)
 await page.keyboard.down('j')
 await text('rounds','^2[012] /')
 // A separate pointer releasing must not cancel the held keyboard key.
 const count=await page.evaluate(()=>{
   dispatchEvent(new PointerEvent('pointerup',{pointerType:'mouse',pointerId:1}))
   return parseInt(document.querySelector('#rounds').textContent)
 })
 await page.waitForFunction(n=>parseInt(document.querySelector('#rounds').textContent)<n,count)
 await page.keyboard.up('j')
 await page.keyboard.press('Escape')
 assert.deepEqual(errors,[])
 console.log('First-person charge, damage and independent keyboard fire passed',sounds)
}finally{await browser.close()}
