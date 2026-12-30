import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const gpu=process.env.GPU==='1',old=process.env.BASELINE==='1',work=process.env.WORK==='1'
const reuse=process.env.REUSE==='1'
const root=process.env.OUT||'/tmp/shadow-review'
const base=root+'/before-'+(gpu?'gpu':'gl'),out=old?base:root+'/after-'+(gpu?'gpu':'gl')
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[],results=[],cpu=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/invalid shader|failed to compile|validation error|destroyed (texture|buffer)|invalid_operation/i.test(m.text()))errors.push(m.text())})
 await page.route('**/inspect.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 const open=async area=>{
   await page.goto(server.resolvedUrls.local[0]+'inspect.html')
   assert.equal((await page.evaluate(async ({gpu,area})=>(await import('/tests/studio.js')).inspect(gpu,area,true,true),{gpu,area})).gpu,gpu)
 }
 async function sample(label,opts,national=false){
   const state=await page.evaluate(({opts,national})=>national?window.nationalShadow(opts):window.shadowView(opts),{opts,national})
   const shot=await page.screenshot({path:out+'/'+label+'.png'})
   assert.ok(shot.length>4000)
   if(!old)assert.ok(shot.equals(readFileSync(base+'/'+label+'.png')),label+' shadows changed from baseline')
   results.push({label,...state})
 }
 async function sampleWork(area){
   if(!work&&!reuse)return
   const pan=await page.evaluate(()=>window.shadowWork())
   const steady=reuse?await page.evaluate(()=>window.shadowWork(0)):undefined
   cpu.push({area,...pan,steady})
 }
 await open(0)
 for(const period of ['Noon','Dawn','Sunset','Night']){
   const opts={eye:[9,5.4,16],target:[-3,3,0],tier:'High',period,contact:false}
   await sample('downtown-'+period,opts)
 }
 await sample('downtown-low',{eye:[9,5.4,16],target:[-3,3,0],tier:'Low',period:'Noon',contact:false})
 await sample('downtown-restored',{eye:[9,5.4,16],target:[-3,3,0],tier:'High',period:'Noon',contact:false})
 await sampleWork('Downtown')
 await open(-11)
 for(const [label,town,dx,dz,height,period,tier,weather] of [
   ['tripoli',8,0,12,3,'Noon','High','Clear'],
   ['mountain',14,0,12,3,'Sunset','High','Clear'],
   ['baalbek',12,0,12,3,'Dawn','Medium','Clear'],
   ['baalbek-air',12,0,12,60,'Noon','High','Clear'],
   ['tyre-rain',10,0,12,3,'Noon','Medium','Rain'],
   ['tripoli-return',8,0,12,3,'Noon','High','Clear']
 ])await sample(label,{town,dx,dz,height,period,tier,weather},true)
 await sampleWork('Tripoli')
 assert.deepEqual(errors,[])
 if(!old){
   const before=JSON.parse(readFileSync(base+'/stats.json','utf8'))
   let removed=0,initial=0
   for(const [i,s] of results.entries()){
     const b=before.results[i]
     assert.equal(s.label,b.label)
     if(work||reuse){assert.equal(s.chunkCalls,b.chunkCalls);assert.equal(s.chunkTriangles,b.chunkTriangles)}
     else assert.ok(s.chunkCalls<=b.chunkCalls&&s.chunkTriangles<=b.chunkTriangles)
     // All non-chunk casters are left to the original renderer.
     assert.equal(s.calls-s.chunkCalls,b.calls-b.chunkCalls)
     assert.equal(s.triangles-s.chunkTriangles,b.triangles-b.chunkTriangles)
     removed+=b.chunkTriangles-s.chunkTriangles;initial+=b.chunkTriangles
   }
   if(work||reuse){
     assert.equal(before.version,browser.version())
     assert.equal(removed,0,'CPU-only optimization must preserve shadow submissions')
     assert.equal(cpu.length,before.cpu.length)
     for(const [i,s] of cpu.entries()){
       const b=before.cpu[i]
       assert.equal(s.area,b.area);assert.equal(s.sceneNodes,b.sceneNodes);assert.equal(s.chunks,b.chunks)
       if(work)assert.ok(s.visits<b.visits*.5,'excessive nested scene traversal')
       if(reuse){
         assert.ok(b.steady.queries>0)
         assert.equal(s.steady.queries,0,'unchanged shadow projection repeated a box query')
         assert.ok(s.queries<b.queries,'sub-texel movement should reuse some shadow culling')
       }
       assert.equal(s.transforms,0,'steady scenery must reuse transformed boxes')
     }
   }else assert.ok(initial>0&&removed>0,'no actual reduction in shadow submissions')
   console.log({initial,removed,percent:100*removed/initial})
 }
 const report={gpu,version:browser.version(),results,...(work||reuse?{cpu}:{})}
 writeFileSync(out+'/stats.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report,null,2))
}finally{await browser?.close();await server.close()}
