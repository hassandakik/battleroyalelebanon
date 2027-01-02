import {chromium} from 'playwright'
import {browserDigest as expected} from '../tools/physics-build.js'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const gpu=process.env.GPU==='1'
// Allow the exact same acceptance assertions and timeouts to be repeated
// in a fresh browser for one path when a software batch is timing-sensitive.
const areaFilter=process.env.PACKED_AREA
const decoderFilter=process.env.PACKED_DECODER
assert.ok(!areaFilter||['Training','South'].includes(areaFilter),'PACKED_AREA')
assert.ok(!decoderFilter||['native','fallback'].includes(decoderFilter),'PACKED_DECODER')
const areas=areaFilter?[areaFilter]:['Training','South']
const decoders=decoderFilter?[decoderFilter==='fallback']:[false,true]
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 for(const legacy of decoders)for(const area of areas){
   const p=await browser.newPage({viewport:{width:720,height:440},offline:true})
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await p.addInitScript(legacy=>{
     if(legacy){
       Object.defineProperty(window,'scheduler',{value:undefined})
       Object.defineProperty(window,'DecompressionStream',{value:undefined})
       Object.defineProperty(Uint8Array,'fromBase64',{value:undefined})
     }
     window.progress=[]
     window.sceneStages=[]
     new MutationObserver(()=>{
       const start=document.getElementById('start'),text=start?.textContent||''
       const value=text.match(/Unpacking South Lebanon… (\d+)%/)
       if(value)window.progress.push(+value[1])
       if(start?.disabled&&['Building terrain…','Drawing skyline…'].includes(text)){
         requestAnimationFrame(()=>{
           if(start.disabled&&start.textContent===text&&!window.sceneStages.includes(text))window.sceneStages.push(text)
         })
       }
     }).observe(document,{subtree:true,childList:true})
     const instantiate=WebAssembly.instantiate
     window.fingerprints=[]
     WebAssembly.instantiate=function(bytes,...args){
       if(bytes instanceof ArrayBuffer||ArrayBuffer.isView(bytes)){
         window.fingerprints.push(crypto.subtle.digest('SHA-256',bytes).then(hash=>
           Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')))
       }
       return instantiate.call(this,bytes,...args)
     }
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon'}))
   },legacy)
   await p.goto(pathToFileURL('dist/Lebanon-'+area+'.html').href)
   try{await p.waitForSelector('#start:enabled')}catch(error){
     // Preserve the original deadline, but distinguish a slow unpack or
     // scene build from a renderer exception when reproducing a timeout.
     const state=await Promise.race([p.evaluate(()=>({
       start:document.querySelector('#start')?.textContent,
       disabled:document.querySelector('#start')?.disabled,
       info:document.querySelector('#info')?.textContent,
       progress:window.progress?.slice(-5),
       stages:window.sceneStages
     })).catch(()=>null),new Promise(resolve=>setTimeout(()=>resolve(null),3000))])
     console.error('Offline startup failed',JSON.stringify({area,legacy,gpu,state,errors}))
     throw error
   }
   assert.match(await p.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   assert.deepEqual(await p.evaluate(()=>Promise.all(window.fingerprints)),[expected])
   if(area==='South'){
     await p.waitForSelector('#royale:enabled')
     const updates=await p.evaluate(()=>window.progress)
     assert.ok(updates.length>0&&updates.every((v,i)=>v>=0&&v<=100&&(!i||v>=updates[i-1])))
     assert.deepEqual(await p.evaluate(()=>window.sceneStages),['Building terrain…','Drawing skyline…'])
     console.log('Map progress updates',updates.length)
   }
   await p.click('#start')
   await p.waitForSelector('#hud:visible')
   assert.deepEqual(errors,[])
   console.log(area,legacy?'fallback':'native',expected)
   await p.close()
 }
}finally{await browser.close()}
