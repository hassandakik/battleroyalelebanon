// Destroy only the software test page's own graphics context. A lost WebGPU
// device restarts in WebGL. A lost WebGL context offers a clean manual reload.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {local} from '../server/local.js'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
const gpu=process.env.GPU==='1'
const planner=process.argv.includes('--planner'),district=planner||process.argv.includes('--district')
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
const server=local()
await once(server,'listening')
try{
 const page=await browser.newPage({viewport:{width:560,height:360}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 if(process.env.TRAINING_PAGE){
   const content=(await readFile(process.env.TRAINING_PAGE,'utf8'))
     .replace('name="rooms" content="off"','name="rooms" content="on"')
     .replace('</body>','<script type="module" src="./drop-planner.js"></script></body>')
   await page.route('**/Lebanon-Training.html*',route=>route.fulfill({contentType:'text/html',body:content}))
 }
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'}))
   if(window.GPUAdapter){
     const request=GPUAdapter.prototype.requestDevice
     GPUAdapter.prototype.requestDevice=async function(...args){
       return window.activeDevice=await request.apply(this,args)
     }
   }
   const media=navigator.mediaDevices
   const get=media.getUserMedia.bind(media)
   media.getUserMedia=async options=>{
     const stream=await get(options)
     window.track=stream.getAudioTracks()[0]
     return stream
   }
 })
 await page.goto('http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html'+(district?'?area=9':''))
 await page.waitForSelector('#start:enabled',{timeout:90000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 if(planner){
   await page.click('#royale')
   await page.waitForSelector('#bail:visible')
   // During play M is the game's own big map; the planner answers it from the pause menu.
   await page.click('#pause')
   await page.keyboard.press('m')
   await page.waitForSelector('#tacticalPlanner[open]')
 }else{
   await page.click(district?'#online':'#battle')
   await page.click('#private')
   await page.check('#voiceOpt')
   await page.waitForFunction(()=>window.track?.readyState==='live')
   if(!district){
     await page.click('#launch')
     await page.waitForSelector('#combatHUD')
     await page.waitForFunction(()=>document.querySelector('#roundStatus').textContent.includes('alive'))
   }
 }
 if(gpu){
   await Promise.all([page.waitForEvent('load'),page.evaluate(()=>window.activeDevice.destroy())])
   await page.waitForURL(/#webgl$/)
 }else{
   await page.evaluate(()=>document.querySelector('#view canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
   await page.waitForFunction(()=>document.querySelector('#start').textContent==='Reload')
   assert.deepEqual(await page.evaluate(()=>['battle','lobby','online','continue','combatHUD'].filter(id=>!document.getElementById(id).hidden)),[])
   assert.equal(await page.isVisible('#tacticalPlanner'),false)
   if(planner){
     await page.keyboard.press('m')
     assert.equal(await page.isVisible('#tacticalPlanner'),false)
     assert.equal(await page.isVisible('#bigMap'),false)
   }
   if(!planner)assert.equal(await page.evaluate(()=>window.track.readyState),'ended')
   assert.equal(await page.locator('#start:focus').count(),1)
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/'+(planner?'planner':district?'district':'arena')+'-recovery.png'})
   await Promise.all([page.waitForEvent('load'),page.keyboard.press('Enter')])
 }
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),/WebGL 2/)
 assert.equal(await page.locator('#view canvas').count(),1)
 if(district){
   await page.click('#royale')
   await page.waitForSelector('#bail:visible')
 }else{
   await page.click('#battle')
   await page.click('#solo')
   await page.waitForFunction(()=>document.querySelector('#roundStatus').textContent.includes('alive'))
 }
 assert.equal(await page.isChecked('#voiceOpt'),false)
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU fallback':'WebGL reload',planner?'tactical map':district?'district room lobby':'rooftop match','restarted with microphone off',browser.version())
}finally{await browser.close();server.closeAllConnections();server.close()}
