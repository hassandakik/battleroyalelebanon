import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
const gpu=process.env.GPU==='1',old=process.env.BASELINE==='1'
const out=(process.env.OUT||'/tmp')+'/'+(old?'before':'after')+'-'+(gpu?'gpu':'gl')
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/invalid shader|failed to compile|validation error|destroyed (texture|buffer)|invalid_operation/i.test(m.text()))errors.push(m.text())})
 await page.route('**/inspect.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'inspect.html')
 assert.equal((await page.evaluate(async gpu=>(await import('/tests/studio.js')).inspect(gpu,-11,true,true),gpu)).gpu,gpu)
 const scenes=[['home',8,'Low','Noon'],['mountain',14,'High','Sunset'],['baalbek',12,'Medium','Noon'],['tyre',10,'Low','Noon'],['home-return',8,'Low','Noon']]
 const results=[]
 for(const [label,town,tier,period] of scenes){
   const state=await page.evaluate(o=>window.fleetView(o),{town,tier,period})
   const shot=await page.screenshot({path:out+'/'+label+'.png'})
   assert.ok(shot.length>4000)
   if(old)assert.equal(state.roots,55)
   else{
     assert.ok(state.roots<=8&&state.roots>=2)
     assert.ok(state.uniqueGeometries<=6&&state.uniqueMaterials<=6)
     const previous=readFileSync((process.env.OUT||'/tmp')+'/before-'+(gpu?'gpu':'gl')+'/'+label+'.png')
     assert.ok(shot.equals(previous),label+' vehicle appearance changed from the same baseline camera')
   }
   results.push({label,...state})
 }
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({gpu,version:browser.version(),results},null,2))
}finally{await browser?.close();await server.close()}
