// Local Chromium diagnostic only. These are sampled V8 and backing store
// bytes, never total process memory, GPU allocations or device qualification.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {inspect} from '../tools/recovery.js'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

const path='dist/Lebanon-South.html'
const {build}=inspect(path)
const gpu=process.env.GPU==='1'
const args=['--no-sandbox','--enable-unsafe-swiftshader',...(gpu?
 ['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]
for(let run=1;run<=3;run++){
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args})
 try{
   const page=await browser.newPage({offline:true,viewport:{width:720,height:440}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await page.addInitScript(()=>{
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon'}))
     const observer=new MutationObserver(()=>{
       if(document.querySelector('#start:enabled')){
         window.readyMs=performance.now()
         observer.disconnect()
       }
     })
     observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']})
   })
   const session=await page.context().newCDPSession(page)
   let done=false,peak=0,samples=0
   async function sample(){
     while(!done){
       const {usedSize,backingStorageSize}=await session.send('Runtime.getHeapUsage')
       assert.ok(Number.isFinite(usedSize+backingStorageSize))
       peak=Math.max(peak,usedSize+backingStorageSize)
       samples++
       await wait(40)
     }
   }
   async function boot(){
     try{
       await page.goto(pathToFileURL(path).href)
       await page.waitForSelector('#royale:enabled')
       await page.waitForSelector('#start:enabled')
       assert.equal(await page.getAttribute('meta[name=build]','content'),build)
       assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
       const ready=Math.round(await page.evaluate(()=>window.readyMs))
       assert.ok(ready>0)
       return ready
     }finally{done=true}
   }
   const [readyMs]=await Promise.all([boot(),sample()])
   assert.deepEqual(errors,[])
   console.log(JSON.stringify({build,version:browser.version(),gpu,run,readyMs,samples,peakSampleBytes:peak}))
 }finally{await browser.close()}
}
