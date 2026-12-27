// Observe Canvas 2D commands in the unmodified offline game.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {normalFov,opticFov} from '../src/sight.js'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:640,height:360},hasTouch:true,offline:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',stats:true}))
   const proto=CanvasRenderingContext2D.prototype,{arc,rotate}=proto
   window.draws=0
   proto.arc=function(x,y,r,a,b,...rest){
     if(this.canvas.id==='radar'&&r===86){
       window.sector={width:b-a,heading:(a+b)/2+Math.PI/2,draws:++window.draws}
     }
     return arc.call(this,x,y,r,a,b,...rest)
   }
   proto.rotate=function(a){
     if(this.canvas.id==='radar')window.arrow=a
     return rotate.call(this,a)
   }
 })
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=9')
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.waitForSelector('#metrics:visible')
 await page.waitForFunction(()=>/^\d+ FPS$/.test(document.querySelector('#metrics').textContent))
 assert.match(await page.getAttribute('#metrics','title'),/Low · \d+ FPS · \d+%/)
 async function check(fov){
   const {sector,arrow}=await page.evaluate(async()=>{
     for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
     return {sector:window.sector,arrow:window.arrow}
   })
   const {width,height}=page.viewportSize()
   console.log({fov,width,height,sector,arrow})
   assert.ok(Math.abs(sector.heading-arrow)<1e-6)
   assert.ok(Math.abs(sector.width-2*Math.atan(width/height*Math.tan(fov*Math.PI/360)))<1e-6)
   return sector.draws
 }
 assert.equal(await check(normalFov),await check(normalFov),'stationary map should reuse its last frame')
 await page.tap('[data-do="take"]')
 await page.tap('#zoom',{timeout:6000})
 await page.waitForSelector('#reticle.scoped')
 await check(opticFov)
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/guidance-'+gpu+'.jpg'})
 await page.setViewportSize({width:360,height:640})
 await check(opticFov)
 await page.tap('#zoom')
 await page.waitForSelector('#reticle:not(.scoped)')
 await check(normalFov)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
