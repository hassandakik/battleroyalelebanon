import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader',
 '--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const width=400,height=320
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
   window.resizeEvents=0
   window.bufferWidths=[]
   const proto=HTMLCanvasElement.prototype,width=Object.getOwnPropertyDescriptor(proto,'width')
   Object.defineProperty(proto,'width',{...width,set(value){
     if(this.parentElement?.id==='view')window.bufferWidths.push(value)
     width.set.call(this,value)
   }})
   addEventListener('resize',()=>window.resizeEvents++)
 })
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const cdp=await page.context().newCDPSession(page)
 const density=async(dpr,expected)=>{
   const before=await page.evaluate(()=>window.resizeEvents)
   await cdp.send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile:false})
   await page.waitForFunction(dpr=>devicePixelRatio===dpr,dpr)
   const state=await page.evaluate(async()=>{
     for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
     const canvas=document.querySelector('#view canvas')
     return [innerWidth,innerHeight,canvas.width,canvas.height,window.resizeEvents]
   })
   console.log({dpr,expected,state,resizeEvents:state[4]-before})
   assert.deepEqual(state.slice(0,4),[width,height,Math.floor(width*expected),Math.floor(height*expected)])
 }
 await density(1.25,1.25)
 assert.equal(await page.isVisible('#panel'),true)
 await page.click('#start')
 await page.waitForSelector('#hud:visible')
 await density(2,1.4)
 assert.equal(await page.isVisible('#hud'),true)
 const allocations=await page.evaluate(()=>window.bufferWidths)
 await density(3,1.4)
 assert.deepEqual(await page.evaluate(()=>window.bufferWidths),allocations,'the same capped density must keep the existing buffer')
 const active=await page.locator('#view canvas').screenshot(process.env.OUT?{path:process.env.OUT+'/density-active-'+gpu+'.png'}:{})
 assert.ok(active.length>6000)
 await page.click('#pause')
 await density(1,1)
 assert.deepEqual(await page.evaluate(()=>window.bufferWidths.slice(-3)),[500,560,400])
 assert.equal(await page.textContent('#start'),'Resume')
 assert.equal(await page.locator('#view canvas').count(),1)
 assert.deepEqual(errors,[])
 console.log('Display density transitions passed',browser.version())
}finally{await browser.close()}
