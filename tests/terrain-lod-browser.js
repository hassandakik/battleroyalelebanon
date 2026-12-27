import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
const gpu=process.env.GPU==='1',out=(process.env.OUT||'/tmp')+'/BRL-'+(gpu?'gpu':'gl')
const all=process.env.SOUTH!=='1',town=all?12:0
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'||/validation error|invalid shader|failed to compile|destroyed (texture|buffer)|invalid_operation|deleted object/i.test(m.text()))errors.push(m.text())})
 await page.route('**/inspect.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'inspect.html')
 const backend=await page.evaluate(async ([gpu,town,all])=>(await import('/tests/studio.js')).inspect(gpu,-3-town,true,all),[gpu,town,all])
 assert.equal(backend.gpu,gpu)
 const origin={east:1040,south:850,period:'Noon',altitude:130,heading:[180,150],tier:'Low'}
 async function capture(label,options){
   const state=await page.evaluate(o=>window.border(o),options)
   const shot=await page.screenshot({path:out+'/'+label+'.png'})
   assert.ok(shot.length>4000)
   return {shot,state}
 }
 async function pixels(...shots){
   return page.evaluate(async images=>{
     const cv=document.createElement('canvas'),g=cv.getContext('2d')
     cv.width=480;cv.height=300
     const frames=[]
     for(const b of images){
       const img=new Image();img.src='data:image/png;base64,'+b;await img.decode();g.drawImage(img,0,0)
       frames.push(g.getImageData(0,0,480,300).data)
     }
     let sum=0,changed=0,peak=0
     for(let i=0;i<frames[0].length;i+=4){
       const d=[0,1,2].map(j=>Math.abs(frames[0][i+j]-frames[1][i+j]))
       sum+=d[0]+d[1]+d[2];peak=Math.max(peak,...d)
       if(d[0]+d[1]+d[2]>24)changed++
     }
     return {mean:sum/(480*300*3),changed,peak}
   },shots.map(s=>s.toString('base64')))
 }
 for(const [name,view] of [['air',origin],['street',{...origin,altitude:2,heading:[160,30]}],['medium',{...origin,tier:'Medium',period:'Sunset',heading:[180,-150]}]]){
   const before=await capture(name+'-full',{...view,streamTier:'High'})
   const fast=await capture(name+'-lod',view)
   const delta=await pixels(before.shot,fast.shot)
   console.log(name,{full:before.state,lod:fast.state,delta})
   assert.ok(fast.state.reliefFaces<before.state.reliefFaces,'no terrain LOD reduction')
   if(name==='air')assert.ok(fast.state.triangles<before.state.triangles*.95,'airborne rendered triangle reduction')
   assert.ok(delta.mean<.5&&delta.changed<1440,'visible terrain LOD regression')
   assert.equal(fast.state.tiles,before.state.tiles)
   const restored=await capture(name+'-restored',{...view,streamTier:'High'})
   assert.ok(restored.shot.equals(before.shot),'full detail did not restore')
   assert.equal(restored.state.reliefFaces,before.state.reliefFaces)
   assert.ok(restored.state.geometries<=before.state.geometries,'geometry count increased after restoration')
   const repeat=await capture(name+'-repeat',{...view,streamTier:'High'})
   assert.equal(repeat.state.geometries,restored.state.geometries)
   assert.ok(repeat.shot.equals(restored.shot))
   assert.equal(restored.state.textures,before.state.textures)
 }
 // Leave the residency window, then return to the same world view.
 const first=await capture('first-low',origin)
 await capture('away',{...origin,east:3200,south:2600})
 const back=await capture('return-low',origin)
 assert.ok(back.shot.equals(first.shot),'relief or texture changed after eviction')
 assert.equal(back.state.count,first.state.count)
 assert.equal(back.state.reliefFaces,first.state.reliefFaces)
 assert.deepEqual(errors,[])
 console.log('Terrain LOD browser comparisons passed',browser.version())
}finally{await browser.close();await server.close()}
