// Preload for running the browser suites on a real GPU:
//   node --import ./tests/hardware.js tests/play.js
// The suites were written for software-rendered Linux. Desktop Chrome on macOS
// ignores --disable-webgpu, and GPU=1 suites request SwiftShader. Keep each
// suite's requested backend, but let the installed browser use its hardware.
import {chromium} from 'playwright'
const software=/^--(enable-unsafe-swiftshader|use-angle=swiftshader|enable-features=Vulkan|disable-vulkan-surface|disable-webgpu)/
const hide=()=>{delete Navigator.prototype.gpu}
const launch=chromium.launch.bind(chromium)
chromium.launch=async(options={})=>{
 const args=options.args||[],webgl=args.includes('--disable-webgpu')
 const browser=await launch({...options,args:args.filter(a=>!software.test(a))})
 if(webgl){
   const context=browser.newContext.bind(browser)
   browser.newContext=async settings=>{const c=await context(settings);await c.addInitScript(hide);return c}
   const page=browser.newPage.bind(browser)
   browser.newPage=async settings=>{const p=await page(settings);await p.addInitScript(hide);return p}
 }
 const probe=await browser.newPage()
 const renderer=await probe.evaluate(()=>{
   const gl=document.createElement('canvas').getContext('webgl2'),info=gl?.getExtension('WEBGL_debug_renderer_info')
   return info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'none'
 })
 await probe.close()
 if(/swiftshader|llvmpipe|none/i.test(renderer)){await browser.close();throw Error('Hardware rendering unavailable: '+renderer)}
 console.log('Hardware',browser.version(),renderer,webgl?'WebGL 2':'WebGPU')
 return browser
}
