import {chromium} from 'playwright'
import {cpus,release,totalmem} from 'node:os'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {review} from './device-review.js'

const software=/swiftshader|llvmpipe|lavapipe|software|basic render|warp\b|virtualbox|vmware|virgl|parallels|remote display/i
export function checkGPU(gpu,backend){
 const renderer=gpu.auxAttributes?.glRenderer||''
 const feature=backend==='WebGPU'?'webgpu':(gpu.featureStatus?.webgl2==null?'webgl':'webgl2')
 if(!['WebGPU','WebGL 2'].includes(backend)||!renderer||software.test(renderer)||
    !gpu.devices?.some(d=>d.vendorId>0&&d.deviceId>0&&d.vendorId!==0x1414&&
      !software.test(d.deviceString))||gpu.featureStatus?.[feature]!=='enabled')
   throw Error('Hardware acceleration unconfirmed for '+backend+' on '+renderer)
 return renderer
}

export async function capture(page,id,dir,timeout){
 await page.click('#device')
 await page.click('#'+id)
 // Take a game-only frame during warmup, outside measured intervals.
 await page.waitForFunction(()=>document.querySelector('#testStatus').textContent.includes('Warm up')&&
   !document.querySelector('#testStatus').hidden,null,{timeout:9000})
 await page.screenshot({path:dir+'/'+id+'.png',timeout:5000})
 await page.waitForSelector('#export:visible',{timeout})
 const pending=page.waitForEvent('download')
 await page.click('#export')
 const path=dir+'/'+id+'.json'
 await (await pending).saveAs(path)
 const report=JSON.parse(readFileSync(path,'utf8'))
 if(report.complete!==true)throw Error(id+' interrupted. Partial report saved.')
 return report
}

async function run(browser,path,quality,backend){
 const page=await browser.newPage({viewport:null})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(quality=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality,mode:'Keyboard'}))
 },quality)
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+(backend==='WebGPU'?'':'#webgl'))
 await page.waitForSelector('#device:enabled',{timeout:90000})
 const build=await page.getAttribute('meta[name=build]','content')
 const sys=await browser.newBrowserCDPSession()
 const cdp=await page.context().newCDPSession(page)
 await cdp.send('Performance.enable')
 const write=(name,value)=>writeFileSync(path+'/'+name+'.json',JSON.stringify(value,null,2))
 const initial=await page.evaluate(()=>[innerWidth,innerHeight,devicePixelRatio])
 const cpu=cpus()
 const hardware={build,quality,backend,initial,os:process.platform,release:release(),cpu:cpu[0]?.model,
   logicalProcessors:cpu.length,ramBytes:totalmem(),browser:browser.version()}
 async function verify(){
   const {gpu}=await sys.send('SystemInfo.getInfo')
   const renderer=checkGPU(gpu,backend)
   if(hardware.renderer&&renderer!==hardware.renderer)throw Error('Renderer changed')
   hardware.renderer=renderer
   if(!(await page.innerText('#info')).startsWith(backend))throw Error('Requested backend unavailable')
   if(await page.inputValue('#quality')!==quality)throw Error('Preset changed')
   if(errors.length)throw Error(errors.join('\n'))
 }
 await verify()
 write('system',hardware)
 console.log(hardware)
 await page.evaluate(()=>{
   window.brlInterrupted=false
   for(const name of ['resize','visibilitychange','pagehide'])
     window.addEventListener(name,()=>window.brlInterrupted=true,true)
 })
 const memory=[]
 async function sample(stage){
   const {metrics}=await cdp.send('Performance.getMetrics')
   memory.push({stage,time:new Date().toISOString(),heapBytes:metrics.find(m=>m.name==='JSHeapUsedSize')?.value})
   write('heap',memory)
 }
 const reports=[]
 for(const [id,seconds] of [['quick',390],['long',1210]]){
   console.log(id,seconds,'seconds. Keep the game in front and do not resize.')
   await sample(id)
   const timer=setInterval(()=>sample(id).catch(e=>errors.push(e.message)),30000)
   let report
   try{report=await capture(page,id,path,(seconds+60)*1000)}
   finally{clearInterval(timer)}
   await sample(id)
   await verify()
   if(await page.evaluate(()=>window.brlInterrupted!==false)||report.backend!==backend||report.preset!==quality||
     JSON.stringify([...report.screen,report.devicePixelRatio])!==JSON.stringify(initial))
     throw Error('Display, page or settings changed. Discard this pair.')
   reports.push(report)
   console.table(report.results)
 }
 const result=review(build,'capable',...reports)
 write('review',result)
 console.log(result)
 if(result.failures.length)process.exitCode=1
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [quality='Auto',api='webgpu']=process.argv.slice(2)
 if(!['Low','Medium','High','Auto'].includes(quality)||!['webgpu','webgl'].includes(api))
   throw Error('Use Auto, Low, Medium or High followed by webgpu or webgl')
 mkdirSync('test-results',{recursive:true})
 const dir=mkdtempSync('test-results/'+quality+'-'+api+'-')
 console.log('Local output',dir)
 const browser=await chromium.launch({headless:false,chromiumSandbox:true,
   ...(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:process.platform==='win32'?'msedge':'chrome'})})
 try{await run(browser,dir,quality,api==='webgpu'?'WebGPU':'WebGL 2')}
 finally{await browser.close()}
}
