import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({offline:true,viewport:{width:560,height:380},reducedMotion:'reduce'})
 page.setDefaultTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
 const base=pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href
 const session=await page.context().newCDPSession(page)
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 const center=async id=>{
   const control=page.locator(id)
   await control.waitFor({state:'visible'})
   const {x,y,width,height}=await control.boundingBox()
   return [Math.round(x+width/2),Math.round(y+height/2)]
 }
 for(const [mode,padId,fireId] of [['Sidon','#stick','#trigger'],['Rooftops','#movePad','#shoot']]){
   await page.goto(base+(mode==='Sidon'?'?area=9':''))
   await page.waitForSelector('#start:enabled')
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   if(mode==='Sidon')await page.click('#start')
   else{
     await page.click('#battle')
     await page.selectOption('#format','FFA')
     await page.selectOption('#skill','Easy')
     await page.click('#solo')
   }
   const [px,py]=await center(padId),fire=await center(fireId),pad=[px,py-18]
   const knob=()=>page.locator(padId+' i').evaluate(el=>el.style.transform)
   const ammo=()=>page.evaluate(isField=>{
     if(isField)return document.querySelector('#rounds').textContent.split(' / ').reduce((sum,v)=>sum+parseInt(v),0)
     return parseInt(document.querySelector('#ammo').textContent.split('/')[1])
   },mode==='Sidon')
   await settle()
   for(const pointerType of process.env.POINTER?[process.env.POINTER]:['pen','mouse']){
     const input=(type,[x,y],button,buttons)=>session.send('Input.dispatchMouseEvent',{type,x,y,button,buttons,pointerType})
     const label=mode+' '+pointerType
     const press=(at,button,buttons)=>input('mousePressed',at,button,buttons)
     const release=(at,button,buttons)=>input('mouseReleased',at,button,buttons)
     const move=(at,buttons)=>input('mouseMoved',at,'none',buttons)
     const before=await ammo()
     assert.ok(before>4,label+' needs usable ammo to test firing')
     await move(pad,0)
     await press(pad,'left',1)
     assert.match(await knob(),/-/,label+' should move on the stick')
     await press(pad,'right',3)
     await release(pad,'left',2)
     assert.equal(await knob(),'')
     await move(fire,2)
     await press(fire,'left',3)
     await settle()
     const shot=await ammo()
     assert.ok(shot<before,label+' should shoot when recontacting over Fire after lifting from the stick')
     assert.equal(await knob(),'')
     await release(fire,'left',2)
     await settle()
     const stopped=await ammo()
     await move(pad,2)
     await press(pad,'left',3)
     await settle()
     assert.match(await knob(),/-/,label+' should move when recontacting over the stick after lifting from Fire')
     assert.equal(await ammo(),stopped,label+' should keep Fire released while using the stick')
     if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/'+mode+'-'+pointerType+'-retarget.png'})
     await release(pad,'right',1)
     assert.match(await knob(),/-/)
     await release(pad,'left',0)
     assert.equal(await knob(),'')
     console.log(label+' passed stick to Fire and back with the secondary held',{before,shot,stopped})
   }
 }
 assert.deepEqual(errors,[])
 console.log(browser.version(),{gpu})
}finally{await browser.close()}
