// Drive the packaged district with browser keyboard and emulated touch events.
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
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period:'Noon'}))
   const request=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window)
   const frames=new Map()
   let gated=false,id=0,clock
   window.requestAnimationFrame=callback=>{
     if(!gated)return request(callback)
     frames.set(--id,callback)
     return id
   }
   window.cancelAnimationFrame=token=>token<0?frames.delete(token):cancel(token)
   window.brakeFrame={
     hold(){
       gated=true
       return new Promise(resolve=>request(time=>{clock=time;resolve()}))
     },
     step(){
       if(!frames.size)throw new Error('The game has no pending frame')
       const pending=[...frames.values()]
       frames.clear()
       clock+=1000/60
       for(const callback of pending)callback(clock)
     }
   }
 })
 const brake=page.locator('#trigger')
 async function board(){
   await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href+'?area=0')
   await page.waitForSelector('#start:enabled',{timeout:120000})
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   await page.tap('#start')
   await page.keyboard.down('s')
   await page.waitForSelector('#quickRide')
   await page.keyboard.up('s')
   await page.tap('#quickRide')
   await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Driver'))
 }
 await board()
 await page.keyboard.press('Tab')
 await brake.focus()
 assert.equal(await brake.evaluate(el=>el.matches(':focus-visible')),true)

 const speedReader=()=>page.evaluateHandle(()=>{
   const health=document.querySelector('#health')
   return ()=>Number(health.textContent.match(/Car\s+(\d+) km/)?.[1])
 })
 const speed=await speedReader()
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
 await board()
 // Hold the next game frame so a complete tap lands between physics ticks.
 // Chromium still delivers its regular touch, pointer and capture events.
 await page.evaluate(()=>window.brakeFrame.hold())
 const read=await speedReader()
 const pulse=()=>read.evaluate(read=>{
   const before=read()
   window.brakeFrame.step()
   return [before,read()]
 })
 await page.keyboard.down('w')
 try{
   let rollingSpeed=0
   for(let i=0;i<24&&rollingSpeed<6;i++){
     const [,next]=await pulse()
     rollingSpeed=next
   }
   assert.ok(rollingSpeed>=6,'the fresh car must be rolling before the tap')
   const {x,y,width,height}=await brake.boundingBox()
   const touchPoints=[{x:x+width/2,y:y+height/2}]
   const session=await page.context().newCDPSession(page)
   const touch=(type,points=[])=>session.send('Input.dispatchTouchEvent',{type,touchPoints:points})
   await touch('touchStart',touchPoints)
   await touch('touchEnd')
   const [before,tapped]=await pulse()
   assert.ok(tapped<before,`quick Brake tap should slow the car on the next tick: ${before} -> ${tapped}`)
   const [released,accelerating]=await pulse()
   assert.ok(accelerating>=released,'Brake tap should be consumed once')
   await touch('touchStart',touchPoints)
   await touch('touchCancel')
   const [prior,cancelled]=await pulse()
   assert.ok(cancelled>=prior,'cancelled Brake touch should leave the throttle active')
   console.log('Brake between ticks', {before,tapped,accelerating,cancelled})
 }finally{await page.keyboard.up('w')}
 assert.deepEqual(errors,[])
 console.log('Downtown Brake: held Enter and Space stop with throttle held, release cleanly and leave Seat activation independent')
}finally{await browser.close()}
