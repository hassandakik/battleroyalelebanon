// Preload for running the browser suites on a real GPU:
//   node --import ./tests/hardware.js tests/play.js
// The suites were written for software-rendered Linux. Desktop Chrome on macOS
// ignores --disable-webgpu, and GPU=1 suites request SwiftShader. Keep each
// suite's requested backend, but let the installed browser use its hardware.
// HEADED=1 opens a window: headless Chrome on macOS never grants pointer lock.
import {chromium} from 'playwright'
// Playwright leaves settled wait timers running, which held finished suites
// open for minutes. The browser connection keeps a live run going by itself.
const later=globalThis.setTimeout
globalThis.setTimeout=(run,ms,...rest)=>{const t=later(run,ms,...rest);if(ms>=5000)t.unref();return t}
const software=/^--(enable-unsafe-swiftshader|use-angle=swiftshader|enable-features=Vulkan|disable-vulkan-surface|disable-webgpu)/
const hide=()=>{delete Navigator.prototype.gpu}
// Headless Chrome on macOS never settles getUserMedia for its fake device.
// A generated tone keeps capture, RTP delivery and track shutdown observable.
const tone=()=>{
 if(!navigator.mediaDevices)return
 navigator.mediaDevices.getUserMedia=async()=>{
   const audio=new AudioContext(),out=audio.createMediaStreamDestination(),source=audio.createOscillator()
   source.connect(out);source.start()
   return out.stream
 }
}
const launch=chromium.launch.bind(chromium)
chromium.launch=async(options={})=>{
 const args=options.args||[],scripts=[]
 if(args.includes('--disable-webgpu'))scripts.push(hide)
 if(process.platform==='darwin'&&args.includes('--use-fake-device-for-media-stream'))scripts.push(tone)
 const browser=await launch({...options,headless:process.env.HEADED!=='1',args:args.filter(a=>!software.test(a))})
 // On macOS a Chrome helper can hold the closed browser's output pipes for
 // minutes. Once it has disconnected, do not make a finished suite wait.
 const close=browser.close.bind(browser),gone=new Promise(r=>browser.once('disconnected',r))
 browser.close=async(...args)=>{
   await Promise.race([close(...args),gone.then(()=>new Promise(r=>setTimeout(r,1500)))])
   for(const h of process._getActiveHandles())if(h.constructor.name==='Socket'&&!h.remoteAddress&&!h._isStdio)h.unref()
 }
 if(scripts.length)for(const kind of ['newContext','newPage']){
   const open=browser[kind].bind(browser)
   browser[kind]=async settings=>{
     const target=await open(settings)
     // newPage creates its context internally; both routes stay idempotent.
     for(const script of scripts)await target.addInitScript(script)
     return target
   }
 }
 const probe=await browser.newPage()
 const renderer=await probe.evaluate(()=>{
   const gl=document.createElement('canvas').getContext('webgl2'),info=gl?.getExtension('WEBGL_debug_renderer_info')
   return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'none'
 })
 await probe.close()
 if(/swiftshader|llvmpipe|none/i.test(renderer)){await browser.close();throw Error('Hardware rendering unavailable: '+renderer)}
 console.log('Hardware',browser.version(),renderer,scripts.includes(hide)?'WebGL 2':'WebGPU')
 return browser
}
