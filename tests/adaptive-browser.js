// Inject frame intervals only. Render the actual offline game in Chromium.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const arena=process.argv.includes('--arena'),manual=process.argv.includes('--manual')
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:360,height:250},hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(manual=>{
   Object.defineProperty(navigator,'hardwareConcurrency',{value:4})
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:manual?'Low':'Auto',mode:'Touch'}))
   const raf=window.requestAnimationFrame.bind(window),now=performance.now.bind(performance)
   let nativeFrame
   performance.now=()=>window.frameClock?.now??now()
   window.requestAnimationFrame=callback=>raf(timestamp=>{
     const clock=window.frameClock
     if(!clock)return callback(timestamp)
     if(nativeFrame!==timestamp){
       nativeFrame=timestamp
       clock.now??=now()
       clock.now+=clock.smooth?16:clock.frames%10===0?54:12
       clock.frames++
     }
     callback(clock.now)
   })
 },manual)
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+(arena?'':'?area=9'))
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const canvas=page.locator('#view canvas')
 const width=()=>canvas.evaluate(el=>el.width)
 const initial=await width()
 assert.equal(initial,360)
 if(arena){
   await page.click('#battle')
   await page.selectOption('#format','FFA')
 }
 await page.evaluate(()=>{window.frameClock={frames:0}})
 await page.tap(arena?'#solo':'#start')
 await page.waitForFunction(()=>window.frameClock.frames>=115,undefined,{timeout:90000})
 const adjusted=await width()
 assert.equal(adjusted,manual?initial:Math.floor(initial*.9),'backing width after recurring slow frames')
 if(!arena&&!manual){
   await page.screenshot({path:(process.env.OUT||'/tmp')+'/adaptive-'+gpu+'.jpg'})
   await page.evaluate(()=>{window.frameClock.smooth=true})
   try{
     await page.waitForFunction(initial=>document.querySelector('#view canvas').width===initial,initial,{timeout:240000})
   }catch(error){
     const clock=await page.evaluate(()=>window.frameClock)
     throw new Error('Auto did not restore its backing width. Clock: '+JSON.stringify(clock)+', width: '+await width(),{cause:error})
   }
 }
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({arena,manual,gpu,initial,adjusted,final:await width()}))
}finally{await browser.close()}
