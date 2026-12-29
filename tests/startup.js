// Local Chromium diagnostic only. These are sampled V8 and backing store
// bytes, never total process memory, GPU allocations or device qualification.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {inspect} from '../tools/recovery.js'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

// Supply an earlier trusted South HTML to compare builds in alternating order.
const sampleMs=Number(process.env.SAMPLE_MS??40)
assert.ok(Number.isInteger(sampleMs)&&sampleMs>=5&&sampleMs<=1000)
const files=['dist/Lebanon-South.html']
if(process.argv[2]){
 files.push(process.argv[2])
 assert.notEqual(inspect(files[0]).build,inspect(files[1]).build)
}
const gpu=process.env.GPU==='1'
const traceCopies=process.env.TRACE_COPIES==='1'
const args=['--no-sandbox','--enable-unsafe-swiftshader',...(gpu?
 ['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]
for(let run=1;run<=(files.length===2?4:3);run++)for(const path of run%2?[...files].reverse():files){
 const {build}=inspect(path)
 const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args})
 try{
   const page=await browser.newPage({offline:true,viewport:{width:720,height:440}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await page.addInitScript(traceCopies=>{
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon'}))
     if(traceCopies&&globalThis.GPUQueue){
       const copy=GPUQueue.prototype.copyExternalImageToTexture
       const copies=window.textureCopies=[]
       GPUQueue.prototype.copyExternalImageToTexture=function(source,...args){
         const start=performance.now()
         const result=copy.call(this,source,...args)
         copies.push({width:source.source.width,height:source.source.height,start,ms:performance.now()-start})
         return result
       }
     }
     // DOM milestones are cumulative elapsed times, not CPU or GPU durations.
     const marks=window.marks={}
     const observer=new MutationObserver(()=>{
       const label=document.getElementById('start')?.textContent
       if(label?.startsWith('Unpacking South'))marks.mapStart??=Math.round(performance.now())
       if(label?.startsWith('Unpacking South')&&label.endsWith('%'))marks.lastProgress=Math.round(performance.now())
       if(document.querySelector('#view canvas'))marks.canvas??=Math.round(performance.now())
       if(document.querySelector('#start:enabled')){
         window.readyMs=performance.now()
         observer.disconnect()
       }
     })
     observer.observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']})
   },traceCopies)
   const session=await page.context().newCDPSession(page)
   let done=false,peak=0,samples=0,longestGap=0,previousSample=performance.now()
   async function sample(){
     while(!done){
       const {usedSize,backingStorageSize}=await session.send('Runtime.getHeapUsage')
       assert.ok(Number.isFinite(usedSize+backingStorageSize))
       peak=Math.max(peak,usedSize+backingStorageSize)
       const now=performance.now()
       longestGap=Math.max(longestGap,now-previousSample)
       previousSample=now
       samples++
       await wait(sampleMs)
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
     }catch(error){
       if(traceCopies)console.error(JSON.stringify(await page.evaluate(()=>({
         label:document.getElementById('start')?.textContent,
         stages:performance.getEntriesByType('mark').filter(e=>e.name.startsWith('brl-')).map(e=>[e.name,e.startTime]),
         textureCopies:window.textureCopies
       })).catch(()=>null)))
       throw error
     }finally{done=true}
   }
   const [readyMs]=await Promise.all([boot(),sample()])
   assert.deepEqual(errors,[])
   const marks=await page.evaluate(()=>window.marks)
   assert.ok(marks.mapStart<=marks.lastProgress&&marks.lastProgress<=marks.canvas&&marks.canvas<=readyMs)
   const stages=await page.evaluate(()=>Object.fromEntries(performance.getEntriesByType('mark')
     .filter(e=>e.name.startsWith('brl-')).map(e=>[e.name.slice(4),Math.round(e.startTime*10)/10])))
   if(path===files[0]||stages.physics!==undefined){
     let previous=0
     for(const stage of ['physics','inflated','decoded','indexed','town','renderer','scene','submitted']){
       assert.ok(stages[stage]>=previous&&stages[stage]<=readyMs+.51,stage+' '+JSON.stringify(stages))
       previous=stages[stage]
     }
   }
   // CDP can stall while the main thread constructs the scene. Report
   // the actual blind interval. Collect only after the timed measurement.
   await session.send('HeapProfiler.collectGarbage')
   const {usedSize,backingStorageSize}=await session.send('Runtime.getHeapUsage')
   assert.ok(usedSize>0&&backingStorageSize>0)
   const textureCopies=await page.evaluate(()=>window.textureCopies?.filter(copy=>copy.start<=window.readyMs))
   console.log(JSON.stringify({build,marks,stages,version:browser.version(),gpu,run,readyMs,samples,
     sampleMs,longestGapMs:Math.round(longestGap),peakSampleBytes:peak,afterGC:{usedSize,backingStorageSize},textureCopies}))
 }finally{await browser.close()}
}
