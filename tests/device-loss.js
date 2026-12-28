// Destroy only the software test page's own graphics context. A lost WebGPU
// device restarts in WebGL. A lost WebGL context offers a clean manual reload.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {local} from '../server/local.js'
import {once} from 'node:events'
const gpu=process.env.GPU==='1'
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
 await page.goto('http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html')
 await page.click('#battle')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#private')
 await page.check('#voiceOpt')
 await page.waitForFunction(()=>window.track?.readyState==='live')
 await page.click('#launch')
 await page.waitForSelector('#combatHUD')
 await page.waitForFunction(()=>document.querySelector('#roundStatus').textContent.includes('alive'))
 if(gpu){
   await Promise.all([page.waitForEvent('load'),page.evaluate(()=>window.activeDevice.destroy())])
   await page.waitForURL('**/#webgl')
 }else{
   await page.evaluate(()=>document.querySelector('#view canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext())
   await page.waitForFunction(()=>document.querySelector('#start').textContent==='Reload')
   assert.deepEqual(await page.evaluate(()=>['battle','lobby','combatHUD'].filter(id=>!document.getElementById(id).hidden)),[])
   assert.equal(await page.evaluate(()=>window.track.readyState),'ended')
   await Promise.all([page.waitForEvent('load'),page.click('#start')])
 }
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),/WebGL 2/)
 assert.equal(await page.locator('#view canvas').count(),1)
 await page.click('#battle')
 await page.click('#solo')
 await page.waitForFunction(()=>document.querySelector('#roundStatus').textContent.includes('alive'))
 assert.equal(await page.isChecked('#voiceOpt'),false)
 assert.deepEqual(errors,[])
 console.log(gpu?'WebGPU fallback':'WebGL reload','passed, restarted battle with microphone off')
}finally{await browser.close();server.closeAllConnections();server.close()}
