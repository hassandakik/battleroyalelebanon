// Sprint and slide in the packaged game with real key presses. Set OUT for
// captures, GPU=1 for WebGPU. Review the pose and view in the saved frames.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1',out=process.env.OUT||tmpdir()
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:1100,height:640}}),errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',mode:'Keyboard'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled',{timeout:90000})
 const info=await page.innerText('#info');console.log(info)
 assert.match(info,gpu?/WebGPU/:/WebGL 2/)
 await page.click('#start');await page.waitForSelector('#vitals')
 const {gpu:device}=await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo')
 console.log(device.auxAttributes?.glRenderer)
 for(const view of ['Third person','First person']){
   if(await page.inputValue('#viewMode')!==view)await page.keyboard.press('v')
   assert.equal(await page.inputValue('#viewMode'),view)
   await page.keyboard.down('Shift');await page.keyboard.down('w')
   await page.waitForTimeout(450)
   const tag=out+'/slide-'+(gpu?'webgpu-':'webgl-')+view[0]
   await page.screenshot({path:tag+'-run.png'})
   await page.keyboard.press('c');await page.waitForTimeout(250)
   await page.screenshot({path:tag+'-slide.png'})
   await page.waitForTimeout(1200)
   await page.screenshot({path:tag+'-crouch.png'})
   await page.keyboard.up('w');await page.keyboard.up('Shift')
   await page.keyboard.press('c')
   // Return towards the open start for the second view.
   await page.keyboard.down('s');await page.waitForTimeout(2600);await page.keyboard.up('s')
 }
 assert.deepEqual(errors,[])
 console.log('Slide captures saved',out)
}finally{await browser.close()}
