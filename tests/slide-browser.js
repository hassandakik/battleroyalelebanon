// Sprint, slide and recover in the packaged training course with real input.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const gpu=process.env.GPU==='1',out=process.env.OUT||'/tmp'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:1100,height:640},hasTouch:!gpu,offline:true}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addInitScript(touch=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'High',period:'Noon',viewMode:'Third person',mode:touch?'Touch':'Keyboard',fieldVolume:'5'}))
   window.sounds=[]
   const start=AudioBufferSourceNode.prototype.start
   AudioBufferSourceNode.prototype.start=function(...a){window.sounds.push(Math.round(this.buffer.duration*1000));return start.apply(this,a)}
 },!gpu)
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#start');await page.waitForSelector('#vitals')
 await page.waitForTimeout(600)
 const crouched=()=>page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Crouched'),null,{timeout:3000})
 const upright=()=>page.waitForFunction(()=>!document.querySelector('#health').textContent.includes('Crouched'),null,{timeout:3000})
 let release
 if(gpu){
   await page.keyboard.down('ShiftLeft');await page.keyboard.down('d')
   release=async()=>{await page.keyboard.up('d');await page.keyboard.up('ShiftLeft')}
 }else{
   const cdp=await page.context().newCDPSession(page),b=await page.locator('#stick').boundingBox()
   const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
   await touch('touchStart',{id:1,x:b.x+b.width/2,y:b.y+b.height/2})
   await touch('touchMove',{id:1,x:b.x+b.width-1,y:b.y+b.height/2})
   release=()=>touch('touchEnd')
 }
 await page.waitForTimeout(450)
 await page.screenshot({path:out+'/sprint-'+gpu+'.jpg'})
 // Sideways from the spawn point is open ground; a vehicle is parked behind it.
 // The control bar button and the C key share one action.
 if(gpu)await page.keyboard.press('c')
 else await page.evaluate(()=>document.querySelector('[data-do="crouch"]').click())
 await crouched()
 await page.waitForTimeout(180)
 await page.screenshot({path:out+'/slide-'+gpu+'.jpg'})
 await upright()
 await release()
 assert.ok((await page.evaluate(()=>window.sounds)).includes(600),'slide sound')
 // From rest the same control is an ordinary crouch and stays down.
 await page.waitForTimeout(1500)
 if(gpu)await page.keyboard.press('c')
 else await page.evaluate(()=>document.querySelector('[data-do="crouch"]').click())
 await crouched();await page.waitForTimeout(1100);await crouched()
 await page.screenshot({path:out+'/crouch-'+gpu+'.jpg'})
 assert.deepEqual(errors,[])
 console.log('Sprint, slide, recovery and crouch passed',gpu?'WebGPU':'WebGL 2')
}finally{await browser.close()}
