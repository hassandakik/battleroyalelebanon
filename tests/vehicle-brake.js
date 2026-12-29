// Drive the packaged district with real keyboard events in software Chromium.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:720,height:430},hasTouch:true,offline:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period:'Noon'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=0')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.keyboard.down('s')
 await page.waitForSelector('#quickRide')
 await page.keyboard.up('s')
 await page.tap('#quickRide')
 const brake=page.locator('#trigger')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Driver'))
 await page.keyboard.press('Tab')
 await brake.focus()
 assert.equal(await brake.evaluate(el=>el.matches(':focus-visible')),true)

 const speed=await page.evaluateHandle(()=>{
   const health=document.querySelector('#health')
   return ()=>Number(health.textContent.match(/Car\s+(\d+) km/)?.[1])
 })
 const rolling=()=>page.waitForFunction(read=>read()>=4,speed,{timeout:5000})
 const stopped=()=>page.waitForFunction(read=>read()===0,speed,{timeout:5000})
 await page.keyboard.down('w')
 try{
   for(const key of ['Enter','Space']){
     await rolling()
     await page.evaluate(({read,key})=>{
       window.brakeTrace=null
       window.addEventListener('keydown',()=>{
         const before=read(),health=document.querySelector('#health')
         const observer=new MutationObserver(()=>{
           const first=read()
           if(!Number.isFinite(first)||first===before)return
           window.brakeTrace={key,before,first}
           observer.disconnect()
         })
         observer.observe(health,{childList:true})
       },{once:true,capture:true})
     },{read:speed,key})
     await page.keyboard.down(key)
     try{
       const trace=await (await page.waitForFunction(()=>window.brakeTrace)).jsonValue()
       assert.ok(trace.first<trace.before,JSON.stringify(trace)+' must start slowing immediately')
       await stopped().catch(error=>{throw new Error(key+' must stop the car while W remains held',{cause:error})})
       await page.waitForTimeout(250)
       assert.equal(await speed.evaluate(read=>read()),0,key+' must hold the car stopped')
       assert.equal(await brake.evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true)
       if(key==='Enter')await page.screenshot({path:(process.env.OUT||'/tmp')+'/vehicle-brake-'+gpu+'.jpg'})
     }finally{await page.keyboard.up(key)}
     await rolling()
   }
   const seat=page.locator('#wheelActions [data-do="seat"]')
   await seat.focus()
   assert.equal(await seat.evaluate(el=>el.matches(':focus-visible')),true)
   const before=await speed.evaluate(read=>read())
   await page.keyboard.down('Space')
   try{
     await page.waitForFunction(({read,before})=>read()>before+2,{read:speed,before},{timeout:5000})
   }finally{await page.keyboard.up('Space')}
   assert.match(await page.innerText('#health'),/Driver/)
 }finally{await page.keyboard.up('w')}
 assert.equal(await page.getByRole('button',{name:'Brake',exact:true}).count(),1)
 assert.deepEqual(errors,[])
 console.log('Downtown Brake: held Enter and Space stop with throttle held, release cleanly and leave Seat activation independent')
}finally{await browser.close()}
