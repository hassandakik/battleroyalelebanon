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
 for(const [mode,padId] of [['Sidon','#stick'],['Rooftops','#movePad']]){
   await page.goto(base+(mode==='Sidon'?'?area=9':''))
   await page.waitForSelector('#start:enabled')
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   if(mode==='Sidon')await page.click('#start')
   else{
     await page.click('#battle')
     await page.selectOption('#format','FFA')
     await page.click('#solo')
   }
   const pad=page.locator(padId)
   await pad.waitFor({state:'visible'})
   const bounds=await pad.boundingBox()
   const x=Math.round(bounds.x+bounds.width/2),y=Math.round(bounds.y+bounds.height/2)
   const knob=()=>pad.locator('i').evaluate(el=>el.style.transform)
   for(const pointerType of process.env.POINTER?[process.env.POINTER]:['mouse','pen']){
     const input=async(type,button,buttons,at=y)=>{
       if(pointerType==='pen')return session.send('Input.dispatchMouseEvent',{type,x,y:at,button,buttons,pointerType})
       await page.mouse.move(x,at)
       if(type==='mousePressed')await page.mouse.down({button})
       if(type==='mouseReleased')await page.mouse.up({button})
     }
     const label=mode+' '+pointerType
     await input('mouseMoved','none',0)
     await input('mousePressed','left',1)
     await input('mouseMoved','none',1,y-35)
     assert.match(await knob(),/-/,'primary drag should move '+label)
     await input('mousePressed','right',3,y-35)
     await input('mouseReleased','left',2,y-35)
     assert.equal(await knob(),'','primary release should center '+label+' with secondary still held')
     await input('mouseMoved','none',2,y-72)
     assert.equal(await knob(),'','secondary drag rearmed '+label+' movement')
     await input('mouseMoved','none',2,y-25)
     await input('mousePressed','left',3,y-25)
     assert.match(await knob(),/-/,'fresh primary within a chord should resume '+label+' movement')
     if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/'+mode+'-'+pointerType+'-held.png'})
     await input('mouseReleased','right',1,y-25)
     assert.match(await knob(),/-/,'secondary release should preserve '+label+' movement')
     await input('mouseReleased','left',0,y-25)
     assert.equal(await knob(),'','final release should center '+label)
     await input('mousePressed','right',2)
     await input('mouseMoved','none',2,y-12)
     assert.equal(await knob(),'','secondary-only hold started '+label+' movement')
     await input('mousePressed','left',3,y-15)
     assert.match(await knob(),/-/,'secondary-first chord should respond to a new primary press in '+label)
     await input('mouseReleased','left',2,y-15)
     await input('mouseReleased','right',0,y-15)
     assert.equal(await knob(),'','secondary-first chord should finish centered in '+label)
     console.log(label+' joystick chord and independent releases passed')
   }
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/'+mode+'-centered.png'})
 }
 assert.deepEqual(errors,[])
 console.log(browser.version(),{gpu})
}finally{await browser.close()}
