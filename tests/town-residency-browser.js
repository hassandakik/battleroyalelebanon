import {createServer} from 'vite'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {mkdirSync} from 'node:fs'
const gpu=process.env.GPU==='1',out=(process.env.OUT||'/tmp')+'/town-'+(gpu?'gpu':'gl')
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
 page.on('console',m=>{if(m.type()==='error'||/validation error|invalid shader|failed to compile|destroyed (texture|buffer)|invalid_operation|deleted object/i.test(m.text()))errors.push(m.text())})
 await page.route('**/inspect.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
 await page.goto(server.resolvedUrls.local[0]+'inspect.html')
 assert.equal((await page.evaluate(async gpu=>(await import('/tests/studio.js')).inspect(gpu,-11,true,true),gpu)).gpu,gpu)
 let lastState
 async function capture(label,town,open=false,interact=false,reset=false){
   const state=await page.evaluate(o=>window.townView(o),{town,interact,reset})
   assert.deepEqual([state.open,state.visible,state.blocked],[open,!open,!open])
   assert.equal(state.colliders,state.props+state.tiles+state.doors+1)
   assert.ok(state.doors<=12)
   const shot=await page.screenshot({path:out+'/'+label+'.png'})
   assert.ok(shot.length>4000)
   lastState=state
   console.log(label,state)
   return shot
 }
 async function delta(a,b){
   return page.evaluate(async images=>{
     const cv=document.createElement('canvas'),g=cv.getContext('2d')
     cv.width=480;cv.height=300
     const frames=[]
     for(const src of images){
       const img=new Image();img.src='data:image/png;base64,'+src;await img.decode();g.drawImage(img,0,0)
       frames.push(g.getImageData(0,0,480,300).data)
     }
     let sum=0,changed=0
     for(let i=0;i<frames[0].length;i+=4){
       const d=[0,1,2].reduce((n,j)=>n+Math.abs(frames[0][i+j]-frames[1][i+j]),0)
       sum+=d;if(d>24)changed++
     }
     return {mean:sum/(480*300*3),changed}
   },[a,b].map(s=>s.toString('base64')))
 }
 const closed=await capture('closed',14)
 const opened=await capture('opened',14,true,true)
 assert.ok((await delta(closed,opened)).changed>100,'no visible door change')
 for(const i of [12,11,0,9,10,23])await capture('visit-'+i,i)
 const restored=await capture('return-open',14,true)
 const a=await delta(opened,restored)
 console.log('open return pixel difference',a)
 assert.ok(a.mean<.5&&a.changed<1440)
 await capture('away',9)
 const reset=await capture('return-reset',14,false,false,true)
 const b=await delta(closed,reset)
 console.log('reset return pixel difference',b)
 assert.ok(b.mean<.5&&b.changed<1440)
 // Warmed pool and rebuilt town should reach the same resource plateau.
 let plateau
 for(let n=0;n<3;n++){
   await capture('loop-away-'+n,9)
   const shot=await capture('loop-return-'+n,14)
   const {textures,geometries,grounds,doors,tiles,colliders}=lastState
   const counts={textures,geometries,grounds,doors,tiles,colliders}
   if(n)assert.deepEqual(counts,plateau)
   else plateau=counts
   assert.ok(shot.equals(reset),'repeated return changed the rendered district')
 }
 console.log('Repeated travel resource plateau',plateau)
 assert.deepEqual(errors,[])
 console.log('Town residency browser checks passed',browser.version())
}finally{await browser?.close();await server.close()}
