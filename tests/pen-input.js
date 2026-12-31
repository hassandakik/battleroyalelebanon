import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:560,height:380},offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',speed:'5'}))
   const proto=CanvasRenderingContext2D.prototype,rotate=proto.rotate
   proto.rotate=function(a){
     if(this.canvas.id==='radar')window.heading=a
     return rotate.call(this,a)
   }
 })
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#start')
 await page.waitForFunction(()=>Number.isFinite(window.heading))
 const cdp=await page.context().newCDPSession(page)
 const pen=(type,x,y,button,buttons)=>cdp.send('Input.dispatchMouseEvent',{type,x,y,button,buttons,pointerType:'pen'})
 const penOn=async(id)=>{
   const control=page.locator(id)
   await control.waitFor({state:'visible'})
   const {x,y,width,height}=await control.boundingBox()
   return [Math.round(x+width/2),Math.round(y+height/2)]
 }
 const trigger=await penOn('#trigger')
 const state=()=>page.evaluate(()=>{
   const [mag,reserve]=document.querySelector('#rounds').textContent.split(' / ').map(v=>parseInt(v))
   return {angle:window.heading,ammo:mag+reserve}
 })
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 const before=await state()
 await pen('mousePressed',...trigger,'left',1)
 await pen('mouseMoved',trigger[0]-80,trigger[1],'none',1)
 await settle()
 const firing=await state()
 assert.ok(Math.abs(firing.angle-before.angle+.22)<.001,'pen tip drag on Fire should turn the camera by 0.22 rad: '+JSON.stringify({before,firing}))
 assert.ok(firing.ammo<before.ammo,'pen tip fires a real round')
 await pen('mouseReleased',trigger[0]-80,trigger[1],'left',0)
 await settle()
 const stopped=await state()
 await pen('mouseMoved',trigger[0]-120,trigger[1],'none',0)
 await page.waitForTimeout(450)
 await settle()
 assert.deepEqual(await state(),stopped,'pen hover must not aim or fire after release')
 await pen('mousePressed',...trigger,'left',1)
 await pen('mousePressed',...trigger,'right',3)
 await pen('mouseReleased',...trigger,'left',2)
 await settle()
 const chordReleased=await state()
 await pen('mouseMoved',trigger[0]-40,trigger[1],'none',2)
 await page.waitForTimeout(450)
 await settle()
 assert.deepEqual(await state(),chordReleased,'lifting the tip must stop aim and Fire even while the barrel button is held')
 await pen('mousePressed',...trigger,'left',3)
 await pen('mouseMoved',trigger[0]-40,trigger[1],'none',3)
 await settle()
 const restarted=await state()
 assert.ok(restarted.ammo<chordReleased.ammo,'a new pen tip contact on Fire should shoot with the barrel button held')
 assert.ok(Math.abs(restarted.angle-chordReleased.angle+.11)<.001,'recontact on Fire should aim')
 await pen('mouseReleased',trigger[0]-40,trigger[1],'right',1)
 await pen('mouseMoved',trigger[0]-60,trigger[1],'none',1)
 await pen('mouseReleased',trigger[0]-60,trigger[1],'left',0)
 await settle()
 const fireFinished=await state()
 assert.ok(Math.abs(fireFinished.angle-restarted.angle+.055)<.001,'releasing the barrel button should leave tip aiming active')
 const x=300,y=140
 await pen('mousePressed',x,y,'right',2)
 await pen('mouseMoved',x+40,y,'none',2)
 await settle()
 assert.deepEqual(await state(),fireFinished,'pen barrel button must not aim-drag or fire')
 await pen('mousePressed',x,y,'left',3)
 await pen('mouseMoved',x+40,y,'none',3)
 await pen('mouseReleased',x+40,y,'left',2)
 await pen('mouseMoved',x+60,y,'none',2)
 await pen('mouseReleased',x+60,y,'right',0)
 await settle()
 const sceneChord=await state()
 assert.ok(Math.abs(sceneChord.angle-fireFinished.angle-.11)<.001,'a pen tip pressed during a barrel hold should aim only while in contact')
 assert.equal(sceneChord.ammo,fireFinished.ammo,'scene drag during a pen chord does not fire')
 await pen('mousePressed',x,y,'left',1)
 await pen('mouseMoved',x+40,y,'none',1)
 await pen('mouseReleased',x+40,y,'left',0)
 await settle()
 const moved=await state()
 assert.ok(Math.abs(moved.angle-sceneChord.angle-.11)<.001,'pen tip on the scene must still drag the view')
 assert.equal(moved.ammo,sceneChord.ammo)
 assert.deepEqual(errors,[])
 if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/sidon-pen-'+gpu+'.png'})
 console.log('Pen Fire drag, release, recontact and scene drag passed',browser.version(),{gpu,before,firing,chordReleased,restarted,fireFinished,sceneChord,moved})
}finally{await browser.close()}
