// Native keyboard events against the offline package in software Chromium.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const rooftop=process.argv.includes('--rooftop')
const control=rooftop?'#shoot':'#trigger'
const indicator=rooftop?'#ammo':'#rounds'
const pattern=rooftop?'/\\s*(\\d+) rounds':'^(\\d+)'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:720,height:430},hasTouch:true,offline:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
   const proto=CanvasRenderingContext2D.prototype,draw=proto.drawImage
   proto.drawImage=function(image,...args){
     if(this.canvas.id==='radar'&&args.length===2)window.mapOffset=args
     return draw.call(this,image,...args)
   }
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+(rooftop?'':'?area=9'))
 if(rooftop){
   await page.click('#battle')
   await page.selectOption('#format','FFA')
   await page.click('#solo')
 }else{
   await page.waitForSelector('#start:enabled',{timeout:120000}).catch(async error=>{
     throw new Error('Field startup: '+await page.innerText('#info'),{cause:error})
   })
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   await page.tap('#start')
 }
 const fire=page.locator(control)
 const ammo=async()=>Number((await page.innerText(indicator)).match(new RegExp(pattern))?.[1])
 const spent=before=>page.waitForFunction(({indicator,pattern,before})=>{
   return Number(document.querySelector(indicator).textContent.match(new RegExp(pattern))?.[1])===before-1
 },{indicator,pattern,before},{timeout:6000})
 const settle=async()=>{
   await page.waitForTimeout(450)
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 }
 await fire.waitFor({state:'visible'})
 await page.keyboard.press('Tab')
 await fire.focus()
 assert.equal(await fire.evaluate(el=>el.matches(':focus-visible')),true,'Fire must show keyboard focus')
 const initial=await ammo()
 assert.equal(initial,24)
 if(!rooftop){
   const stride=async(key,button)=>{
     await page.waitForFunction(()=>window.mapOffset?.every(Number.isFinite))
     const before=await page.evaluate(()=>window.mapOffset)
     await page.keyboard.down(key)
     try{
       await page.waitForFunction(([x,z])=>Math.hypot(window.mapOffset[0]-x,window.mapOffset[1]-z)>.5,before,{timeout:5000})
     }catch(error){
       throw new Error('Sidon must move with '+key+' while '+button+' has keyboard focus',{cause:error})
     }finally{await page.keyboard.up(key)}
     assert.equal(await page.locator(button).evaluate(el=>el===document.activeElement&&el.matches(':focus-visible')),true)
   }
   await stride('d',control)
   await page.locator('#jump').focus()
   await stride('a','#jump')
   await fire.focus()
   assert.equal(await ammo(),initial,'movement must not spend a round')
   console.log('Sidon: moved with Fire and Jump focused')
 }
 await page.keyboard.press('Control+Enter')
 await settle()
 assert.equal(await ammo(),initial,'a browser chord must not fire')
 await page.keyboard.down('Enter')
 try{
   await spent(initial)
 }catch(error){
   throw new Error('Enter must spend one round on focused Fire, observed '+await ammo(),{cause:error})
 }
 await settle()
 await page.keyboard.down('Enter')
 await page.keyboard.up('Enter')
 await settle()
 assert.equal(await ammo(),initial-1,'a repeated Enter keydown must not fire')
 await page.keyboard.press('Space')
 await spent(initial-1)
 await settle()
 assert.equal(await ammo(),initial-2,'Space must fire one round')
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/keyboard-fire-'+(rooftop?'rooftop':'field')+'-'+gpu+'.jpg'})
 await fire.evaluate(el=>el.click())
 await spent(initial-2)
 await settle()
 assert.equal(await ammo(),initial-3,'a pointerless activation must fire one round')
 await fire.tap()
 await spent(initial-3)
 await settle()
 assert.equal(await ammo(),initial-4,'a touch press and click must fire one round')
 const pad=page.locator(rooftop?'#movePad':'#stick')
 const box=await pad.boundingBox()
 const knob=()=>pad.locator('i').evaluate(el=>el.style.transform)
 await page.mouse.move(box.x+box.width*.75,box.y+box.height*.5)
 await page.mouse.down({button:'right'})
 assert.equal(await knob(),'','right-click must not move the stick')
 await page.mouse.up({button:'right'})
 await page.mouse.down({button:'left'})
 assert.match(await knob(),/^translate/,'primary press still moves the stick')
 await page.mouse.up({button:'left'})
 assert.equal(await knob(),'')
 const button=await fire.boundingBox()
 await page.mouse.move(button.x+button.width/2,button.y+button.height/2)
 const beforeMouse=await ammo()
 await page.mouse.down({button:'right'})
 await settle()
 assert.equal(await ammo(),beforeMouse,'right-click on Fire must not spend ammunition')
 await page.mouse.up({button:'right'})
 if(!rooftop){
   const fired=before=>page.waitForFunction(({indicator,pattern,before})=>{
     return Number(document.querySelector(indicator).textContent.match(new RegExp(pattern))?.[1])<before
   },{indicator,pattern,before},{timeout:6000})
   await page.mouse.down({button:'left'})
   await fired(beforeMouse)
   await page.mouse.down({button:'right'})
   await page.mouse.up({button:'left'})
   const released=await ammo()
   await settle()
   assert.equal(await ammo(),released,'left release must stop Fire while right stays down')
   await page.mouse.down({button:'left'})
   await fired(released)
   await page.mouse.up({button:'right'})
   await fired(await ammo())
   await page.mouse.up({button:'left'})
   console.log('Sidon Fire: both mouse button orders passed')
 }
 console.log((rooftop?'Rooftop':'Sidon')+' secondary Fire and stick presses passed')
 if(rooftop){
   await page.keyboard.press('Escape')
   await page.click('#backBattle')
   await page.click('#battle')
   await page.selectOption('#format','Royale')
   await page.keyboard.press('Tab')
   await page.locator('#solo').evaluate(start=>{
     // Observe the first gliding frame even if Chromium polls after it.
     const status=document.querySelector('#roundStatus')
     const observer=new MutationObserver(()=>{
       const height=status.textContent.match(/Gliding · (\d+) m/)?.[1]
       if(height){window.chuteHeight=Number(height);observer.disconnect()}
     })
     observer.observe(status,{childList:true})
     start.click()
     document.querySelector('#shoot').focus()
   })
   await page.keyboard.press('Enter')
   const altitude=await (await page.waitForFunction(()=>window.chuteHeight)).jsonValue()
   assert.ok(altitude>11,'Chute opened at '+altitude+' m, expected above the automatic deployment height')
   assert.equal(await ammo(),24,'opening the chute must not fire')
   console.log('Rooftop Chute: Enter opened at '+altitude+' m')
 }
 assert.deepEqual(errors,[])
 console.log((rooftop?'Rooftop':'Sidon')+' Fire: Enter, Space, repeat suppression, pointerless click and touch passed')
}finally{await browser.close()}
