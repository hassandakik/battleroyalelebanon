// Exercise real model/loading/instance render paths with the same slung
// guns in close rear and side views. OUT retains the review images.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',baseline=process.env.BASELINE==='1',out=process.env.OUT||tmpdir()+'/figure-sling'
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
let browser
try{
 browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 page.setDefaultTimeout(60000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text())||/invalid shader|failed to compile|validation error|invalid_operation|invalid renderpipeline|invalid commandbuffer|arraystride|while validating/i.test(m.text()))errors.push(m.text())})
 await page.route('**/stage.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'stage.html')
 const ready=await page.evaluate(async gpu=>(await import('/tests/figure-fixture.js')).stage(gpu),gpu)
 assert.equal(ready.figures,6);assert.equal(ready.gpu,gpu)
 const results=[]
 for(const [name,speed,crouch,forward,side,air,chute,yaw] of [
   ['stand',0,false,1,0,false,false,0],
   ['sprint',6,false,1,0,false,false,.6],
   ['crouch',2,true,1,0,false,false,-.9],
   ['strafe',3,false,0,1,false,false,0],
   ['chute',0,false,1,0,true,true,.45]
 ]){
   const cells=[0,3,5,0,1].map((kind,i)=>({kind,plain:i===3,pooled:i===4,
     outfit:['Coast','Dune','Cedar','Orchard','Dune'][i],args:[1/60,speed,air,forward,side,null,air?2:1,crouch,air?null:0,false,chute],
     steps:36+i,gun:air?false:'hush',stowed:['carbine','bolt','bolt','lmg','carbine'][i],
     own:i===0,x:(i-2)*1.35,y:air?.4:0,yaw}))
   const info=await page.evaluate(async c=>window.shoot(c,[0,1.65,6.7],[0,1.05,0]),cells)
   assert.equal(info.realistic,3,name)
   assert.equal(info.stowed,5,name);assert.equal(info.stowBatches,3,name+' one batch per weapon type');assert.equal(info.strapCount,baseline?0:5,name+' one loop instance per spare')
   const shot=await page.screenshot({path:out+'/'+name+'.png'})
   assert.ok(shot.length>30000,name+' blank')
   results.push({name,stowed:info.stowed,batches:info.stowBatches,straps:info.strapCount,triangles:info.triangles,calls:info.calls})
 }
 const cleared=await page.evaluate(()=>window.shoot([{plain:true,gun:'carbine',args:[0,0,false]}],[0,1.5,4],[0,1,0]))
 assert.equal(cleared.stowed,0);assert.equal(cleared.strapCount,0)
 assert.deepEqual(errors,[])
 const report={gpu,baseline,version:browser.version(),results}
 writeFileSync(out+'/stats.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report,null,2))
}finally{await browser?.close();await server.close()}
