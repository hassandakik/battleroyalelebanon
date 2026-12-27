// Compare the real arena renderer with the exact preceding source tree.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const gpu=process.env.GPU==='1',old=process.env.BASELINE==='1'
const root=process.env.OUT||'/tmp/operator-pool'
const base=root+'/before-'+(gpu?'gpu':'gl'),out=old?base:root+'/after-'+(gpu?'gpu':'gl')
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const page=await browser.newPage({viewport:{width:768,height:480}})
 const errors=[],results=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/invalid shader|failed to compile|validation error|destroyed (texture|buffer)|invalid_operation/i.test(m.text()))errors.push(m.text())})
 await page.route('**/inspect.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'inspect.html')
 assert.equal((await page.evaluate(async gpu=>(await import('/tests/operator-pool-fixture.js')).crowd(gpu),gpu)).gpu,gpu)
 for(const phase of ['ground','air','reassign','return']){
   const state=await page.evaluate(phase=>window.crowdFrame(phase),phase)
   const shot=await page.screenshot({path:out+'/'+phase+'.png'})
   assert.ok(shot.length>4000)
   assert.equal(state.rigs,40);assert.equal(state.skeletons,40);assert.ok(state.calls>0&&state.triangles>0)
   if(!old)assert.ok(shot.equals(readFileSync(base+'/'+phase+'.png')),phase+' image changed')
   results.push({phase,...state})
 }
 assert.deepEqual(errors,[])
 if(!old){
   const before=JSON.parse(readFileSync(base+'/stats.json','utf8'))
   assert.equal(before.version,browser.version())
   for(const [i,s] of results.entries()){
     const b=before.results[i]
     assert.equal(s.phase,b.phase);assert.equal(s.visible,b.visible)
     assert.equal(s.calls,b.calls);assert.equal(s.triangles,b.triangles)
     assert.equal(s.shadowCalls,b.shadowCalls);assert.equal(s.shadowTriangles,b.shadowTriangles)
     assert.equal(s.geometries,3);assert.equal(s.materials,1)
     assert.ok(s.bytes<=b.bytes*.1)
   }
 }
 const report={gpu,version:browser.version(),results}
 writeFileSync(out+'/stats.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report,null,2))
}finally{await browser?.close();await server.close()}
