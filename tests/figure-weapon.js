// Render close combat poses using the actual figure loader and both game
// weapon meshes. BASELINE=1 measures the earlier visual attachment path
// without requiring the new shared anchor to exist in that checkout.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',baseline=process.env.BASELINE==='1',out=process.env.OUT||tmpdir()+'/figure-weapon'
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
 for(const [name,id,pitch,speed,crouch,yaw,eye,lying=0,forward=1,side=0] of [
   ['remote-side','carbine',0,0,false,-Math.PI/2,[0,1.55,4.4]],
   ['remote-front','sniper',0,2,false,Math.PI,[0,1.5,4.9]],
   ['own-up','carbine',.8,0,false,-Math.PI/2,[0,1.55,4.7]],
   ['own-down','battle',-.8,2,true,-Math.PI/2,[0,1.45,4.7]],
   ['own-steep','carbine',-1.45,0,false,-Math.PI/2,[0,1.45,4.6]],
   ['sprint-up','carbine',1.45,6,false,-Math.PI/2,[0,1.55,4.7]],
   ['strafe-down','carbine',-.8,3,false,Math.PI,[0,1.55,4.7],0,0,1],
   ['crouch-steep-up','carbine',1.45,2,true,-Math.PI/2,[0,1.45,4.7]],
   ['sidearm-front','hush',0,0,false,Math.PI,[0,1.5,4.4]],
   ['sidearm-crouch','revolver',.8,0,true,-Math.PI/2,[0,1.45,4.4]],
   ['grip-ready','carbine',0,0,false,-Math.PI/2,[0,1.55,4.4]],
   ['grip-crouch','lmg',-.8,2,true,Math.PI,[0,1.45,4.7]],
   ['grip-raise','bolt',1.45,6,false,-Math.PI/2,[0,1.55,4.7]],
   ['prone','carbine',null,.6,true,-Math.PI/2,[0,1.5,7.1],1],
   ['prone-front','carbine',0,0,true,Math.PI,[0,1.5,6.1],1],
   ['prone-lowered','bolt',-1.25,1.1,true,-Math.PI/2,[0,1.5,7.1],1],
   ['grip-prone','lmg',.8,.8,true,Math.PI,[0,1.5,6.1],1],
   ['prone-sidearm','revolver',0,0,true,-Math.PI/2,[0,1.5,7.1],1],
   ['slumped','carbine',null,0,true,-Math.PI/2,[0,1.5,7.1],2]
 ]){
   const cells=[0,3,4,1].map((kind,i)=>({kind,plain:i===2,pooled:i===3,
     outfit:['Coast','Dune','Cedar','Orchard'][i],args:[1/60,speed,false,forward,side,null,1,crouch,pitch,false,false,lying],
     steps:36+i,gun:id,own:!name.startsWith('remote'),grip:name.startsWith('grip'),optic:name==='grip-ready',x:(i-1.5)*(lying?yaw===Math.PI?1.55:2.35:1.28),yaw}))
   const info=await page.evaluate(([c,e,l])=>window.shoot(c,e,l),[cells,eye,[0,lying?.42:1,0]])
   assert.equal(info.realistic,2,name);assert.equal(info.weaponPalms.length,4)
   const right=Math.max(...info.weaponPalms.map(g=>g[0])),left=Math.max(...info.weaponPalms.map(g=>g[1]))
   if(!baseline){
     assert.ok(right<1e-6,name+' right '+right)
     if(lying!==2)assert.ok(left<.045,name+' left '+left)
   }
   const shot=await page.screenshot({path:out+'/'+name+'.png'})
   assert.ok(shot.length>30000,name+' blank')
   results.push({name,right,left,triangles:info.triangles,calls:info.calls})
 }
 assert.deepEqual(errors,[])
 const report={gpu,baseline,version:browser.version(),results}
 writeFileSync(out+'/stats.json',JSON.stringify(report,null,2))
 console.log(JSON.stringify(report,null,2))
}finally{await browser?.close();await server.close()}
