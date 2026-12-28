// Two thumbs on the actual offline district. Read heading through the
// north-up minimap and ammo from the HUD, without injecting game commands.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:480,height:300},hasTouch:true,offline:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',speed:'5',touchSize:'Compact',touchContrast:'Strong'}))
   const proto=CanvasRenderingContext2D.prototype,rotate=proto.rotate
   proto.rotate=function(a){
     if(this.canvas.id==='radar')window.heading=a
     return rotate.call(this,a)
   }
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.waitForFunction(()=>Number.isFinite(window.heading))
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 const point=async(id,i)=>{
   const {x,y,width,height}=await page.locator(id).boundingBox()
   return {x:x+width/2,y:y+height/2,id:i}
 }
 const state=()=>page.evaluate(()=>({angle:window.heading,ammo:parseInt(document.querySelector('#rounds').textContent),
   knob:document.querySelector('#stick i').style.transform}))
 const frames=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 assert.equal(await page.inputValue('#touchSize'),'Compact')
 assert.equal(await page.inputValue('#touchContrast'),'Strong')
 const pad=await point('#stick',1),fire=await point('#trigger',2)
 const before=await state()
 await touch('touchStart',pad,fire)
 await frames()
 assert.ok(!(await state()).knob.includes('-'),'center should be neutral')
 pad.y-=32;fire.x-=80
 await touch('touchMove',pad,fire)
 await frames()
 const during=await state()
 assert.match(during.knob,/-/)
 assert.ok(during.ammo<before.ammo)
 assert.ok(Math.abs(during.angle-before.angle+80*.00055*5)<.001,'dragging Fire should track the target')
 await touch('touchCancel')
 await frames()
 const after=await state()
 assert.equal(after.knob,'')
 await frames()
 assert.deepEqual(await state(),after)
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/field-'+gpu+'.jpg'})
 await page.setViewportSize({width:360,height:640})
 await frames()
 const aim=await point('#trigger',3),look={id:4,x:160,y:280}
 await touch('touchStart',look)
 await touch('touchStart',look,aim)
 look.x+=40;aim.x-=50
 await touch('touchMove',look,aim)
 await frames()
 assert.ok(Math.abs((await state()).angle-after.angle-40*.00055*5)<.001,'existing look pointer keeps control')
 await touch('touchEnd')
 await frames()
 assert.deepEqual(errors,[])
 console.log('Two-thumb aim, cancel, rotation and independent look passed',before,during,after)
}finally{await browser.close()}
