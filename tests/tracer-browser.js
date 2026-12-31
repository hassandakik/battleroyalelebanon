import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1',baseline=process.env.BASELINE==='1'
const path=(process.env.OUT||'/tmp/tracers')+'/'+(gpu?'gpu':'gl')
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('console',message=>{if(message.type()==='error'||/validation error|failed to compile|invalid shader/i.test(message.text()))errors.push(message.text())})
 await page.route('**/tracers.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'tracers.html')
 assert.equal(await page.evaluate(async gpu=>(await import('/tests/tracer-fixture.js')).prepareTracers(gpu),gpu),gpu)
 await page.evaluate(()=>window.tracerFrame([0,1,2,3,4,5]))
 mkdirSync(path+'/'+(baseline?'parent':'candidate'),{recursive:true})
 for(const [name,active] of [['offscreen',[5]],['grow',[1,3,5]],['empty',[]],['return',[0,2]]]){
   const result=await page.evaluate(active=>window.tracerFrame(active),active)
   assert.equal(result.count,active.length*2)
   assert.equal(result.transferred,active.length?(baseline?4800:active.length*48):0)
   const shot=await page.screenshot({path:path+'/'+(baseline?'parent':'candidate')+'/'+name+'.png'})
   if(!baseline)assert.ok(shot.equals(readFileSync(path+'/parent/'+name+'.png')),name+' differs from parent')
   console.log(name,result)
 }
 assert.deepEqual(errors,[])
 console.log(browser.version(),{gpu,baseline})
}finally{await browser?.close();await server.close()}
