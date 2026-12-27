import {chromium} from 'playwright'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const expected=createHash('sha256').update(readFileSync('node_modules/@dimforge/rapier3d-compat/rapier_wasm3d_bg.wasm')).digest('hex')
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
try{
 for(const legacy of [false,true])for(const area of ['Training','South']){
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
     new MutationObserver(()=>{
       const text=document.getElementById('start')?.textContent||''
       const value=text.match(/Unpacking South Lebanon… (\d+)%/)
       if(value)window.progress.push(+value[1])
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
   await p.waitForSelector('#start:enabled')
   assert.deepEqual(await p.evaluate(()=>Promise.all(window.fingerprints)),[expected])
   if(area==='South'){
     await p.waitForSelector('#royale:enabled')
     const updates=await p.evaluate(()=>window.progress)
     assert.ok(updates.length>0&&updates.every((v,i)=>v>=0&&v<=100&&(!i||v>=updates[i-1])))
     console.log('Map progress updates',updates.length)
   }
   await p.click('#start')
   await p.waitForSelector('#hud:visible')
   assert.deepEqual(errors,[])
   console.log(area,legacy?'fallback':'native',expected)
   await p.close()
 }
}finally{await browser.close()}
