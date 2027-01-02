// Review rider/vehicle contact on both native renderer paths. This is a
// software browser fixture, not a physical GPU or controller qualification.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',out=process.env.OUT||tmpdir()+'/figure-rider'
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
let browser
try{
 browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const page=await browser.newPage({viewport:{width:960,height:640}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(process.env.TRACE)console.log(m.type(),m.text());if(m.type()==='error'&&!/Failed to load resource/.test(m.text())||/invalid shader|failed to compile|validation error|invalid_operation|invalid renderpipeline|invalid commandbuffer|arraystride|while validating/i.test(m.text()))errors.push(m.text())})
 await page.route('**/stage.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'stage.html')
 const ready=await page.evaluate(async gpu=>(await import('/tests/figure-fixture.js')).stage(gpu),gpu)
 assert.equal(ready.gpu,gpu);assert.equal(ready.figures,6)
 const args=[0,0,false,1,0,null,0,true,null,true],checks=[],boots=[]
 for(const ride of ['Bike','Quad','Boat']){
   const cells=[0,3].map((kind,i)=>({kind,ride,args,steps:1,x:(i-.5)*3,z:0,yaw:i?-.6:.5,bank:i?-.13:.17,slope:i?.08:-.06,outfit:i?'Dune':'Coast'}))
   const info=await page.evaluate(([cells])=>window.shoot(cells,[0,3,-6],[0,1.3,0]),[cells])
   assert.equal(info.realistic,2)
   assert.equal(info.palms.length,4);assert.equal(info.soles.length,4)
   const shot=await page.screenshot({path:out+'/'+ride+'.png'})
   assert.ok(shot.length>15000,'Blank rider frame '+ride)
   console.log(ride,JSON.stringify(info),errors)
   assert.ok(info.calls>0&&info.triangles>0)
   checks.push(...info.palms);boots.push(...info.soles)
   // An elevated side view exposes the deck and footrests instead of
   // hiding the feet behind the hull. One rider keeps both seats readable.
   const detail=await page.evaluate(([cell,ride])=>window.shoot([{...cell,x:0,yaw:0,bank:0,slope:0}],ride==='Boat'?[3.7,4,-1.1]:[3.4,2,-1.5],[0,1.14,ride==='Boat'?.65:0]),[cells[0],ride])
   assert.equal(detail.soles.length,2);boots.push(...detail.soles);checks.push(...detail.palms)
   await page.screenshot({path:out+'/'+ride+'-side.png'})
   const fallback=await page.evaluate(cells=>window.shoot(cells,[0,3,-6],[0,1.3,0]),cells.map((c,i)=>({...c,plain:!i,pooled:!!i})))
   assert.equal(fallback.realistic,0);assert.equal(fallback.palms.length,4);assert.equal(fallback.soles.length,4)
   boots.push(...fallback.soles);checks.push(...fallback.palms)
   console.log(ride+' fallback',JSON.stringify(fallback),errors)
   await page.screenshot({path:out+'/'+ride+'-fallback.png'})
 }
 assert.deepEqual(errors,[])
 assert.ok(Math.max(...checks)<.01,'Palm contact drifts by '+Math.max(...checks)+' metres')
 assert.ok(Math.max(...boots)<.01,'Boot contact drifts by '+Math.max(...boots)+' metres')
 console.log('Rider contact passed, worst sole',Math.max(...boots),gpu?'WebGPU':'WebGL 2',out)
}finally{await browser?.close();await server.close()}
