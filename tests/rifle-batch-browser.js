// Compare actual rifle submissions and images with the preceding source tree.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const gpu=process.env.GPU==='1',old=process.env.BASELINE==='1'
const root=process.env.OUT||'/tmp/rifle-batch'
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
   if(!old){
     const prior=readFileSync(base+'/'+phase+'.png')
     const diff=await page.evaluate(async ([before,after])=>{
       const read=async png=>{
         const image=new Image();image.src='data:image/png;base64,'+png;await image.decode()
         const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height
         const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0)
         return ctx.getImageData(0,0,image.width,image.height).data
       }
       const [a,b]=await Promise.all([read(before),read(after)])
       let pixels=0,delta=0,max=0
       for(let i=0;i<a.length;i+=4){
         let changed=false
         for(let j=0;j<3;j++){
           const d=Math.abs(a[i+j]-b[i+j]);delta+=d;max=Math.max(max,d);changed||=d!==0
         }
         pixels+=+changed
       }
       return {pixels,max,mean:delta/(a.length*.75)}
     },[prior.toString('base64'),shot.toString('base64')])
     // GPU instance transforms can round differently at raster edges.
     // Permit only isolated pixel-level differences, never a missing rifle.
     assert.ok(diff.pixels<=12&&diff.mean<=.001,phase+' instance raster differs: '+JSON.stringify(diff))
     if(phase==='air')assert.equal(diff.pixels,0)
     state.diff=diff
   }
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
     assert.equal(s.bytes,b.bytes)
     assert.equal(s.rifleTriangles,b.rifleTriangles)
     assert.equal(s.rifleShadowTriangles,b.rifleShadowTriangles)
     assert.equal(s.rifleCalls,s.phase==='air'?0:2)
     assert.equal(s.rifleShadowCalls,s.phase==='air'?0:1)
     if(s.phase!=='air')assert.ok(s.rifleCalls<b.rifleCalls)
     else assert.equal(b.rifleCalls,0)
   }
 }
 const report={gpu,version:browser.version(),results}
 writeFileSync(out+'/stats.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report,null,2))
}finally{await browser?.close();await server.close()}
