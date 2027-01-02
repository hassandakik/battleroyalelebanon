// Draws the realistic figures in a real browser through the game's own
// loader: every figure in every posture beside the built-in soldier, then
// the same stage with the character pack missing and damaged, where only
// the built-in soldier may appear. OUT=folder keeps the pictures.
// Prints what ten figures cost a frame against ten built-in soldiers.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',out=process.env.OUT||tmpdir()+'/figures'
mkdirSync(out,{recursive:true})
const server=await createServer({server:{host:'127.0.0.1',port:0},optimizeDeps:{include:['three/webgpu','three/tsl']}})
await server.listen()
const N=null,side=-Math.PI/2
const states={
 stand:[.033,0,false,1,0,N,1,false,N],aim:[.033,0,false,1,0,N,1,false,0],walk:[.033,1.4,false,1,0,N,1,false,0],
 run:[.033,6,false,1,0,N,1,false,0],crouch:[.033,0,false,1,0,N,1,true,0],prone:[.033,.6,false,1,0,N,1,true,N,false,false,1],
 knocked:[.033,0,false,1,0,N,1,true,N,false,false,2],fall:[.033,0,true,1,0,N,9,false,N],chute:[.033,0,true,1,0,N,9,false,N,false,true],
 saddle:[0,0,false,1,0,N,0,true,N,true]
}
const armed=name=>!['knocked','fall','chute','saddle'].includes(name)
// Row by row: each figure through the postures, then the built-in soldier.
const sheet=[]
for(let row=0;row<7;row++)for(const [i,[name,args]] of Object.entries(states).entries())
 sheet.push({kind:row,plain:row===6,outfit:['Coast','Dune','Cedar','Orchard'][row%4],args,steps:33+i,x:-7.2+i*1.6,z:-row*2.2,
   y:name==='fall'||name==='chute'?.5:0,yaw:side,gun:armed(name)&&(row===2?'pistol':true)})
const ten=plain=>Array.from({length:10},(_,i)=>({kind:i,plain,pooled:plain,outfit:i%2?'Dune':'Coast',args:states[i%3?'run':'aim'],steps:20+i,x:-4.5+i,z:-(i%3),yaw:side,gun:true}))
let browser
try{
 browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const pack=readFileSync('public/cast.bin'),damaged=Buffer.from(pack)
 damaged[damaged.length>>1]^=1
 async function open(name,answer){
   const page=await browser.newPage({viewport:{width:1280,height:720}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text())||/invalid shader|failed to compile|validation error|invalid_operation|invalid renderpipeline|invalid commandbuffer|arraystride|while validating/i.test(m.text()))errors.push(m.text())})
   await page.route('**/stage.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}))
   let asked=0
   await page.route('**/cast.bin',r=>{asked++;return answer?answer(r):r.continue()})
   await page.goto(server.resolvedUrls.local[0]+'stage.html')
   const ready=await page.evaluate(async gpu=>(await import('/tests/figure-fixture.js')).stage(gpu),gpu)
   assert.equal(ready.gpu,gpu)
   assert.equal(asked,1,name+' asks for the pack once')
   return {page,errors,ready}
 }
 const {page,errors,ready}=await open('whole')
 assert.equal(ready.figures,6)
 assert.deepEqual(ready.names,['Military_Male_01','Military_Male_03','Military_Male_04','Military_Female_01','Military_Male_02','Military_Male_05'])
 const all=await page.evaluate(([c,e,l])=>window.shoot(c,e,l),[sheet,[0,4.5,10.5],[0,.6,-6]])
 assert.equal(all.realistic,60)
 assert.ok(all.triangles>500000&&all.calls>=70)
 const picture=await page.screenshot({path:out+'/sheet.png'})
 assert.ok(picture.length>60000,'The sheet is not blank')
 // Close up, so a wrong picture or a torn skin would show as an error.
 const close=await page.evaluate(([c,e,l])=>window.shoot(c,e,l),[[0,3,4].map((kind,i)=>({kind,outfit:['Coast','Dune','Cedar'][i],args:states.aim,steps:20,x:-.9+i*.9,yaw:[.7,-Math.PI/2,2.6][i],gun:true})),[0,1.45,-2.6],[0,1.1,0]])
 assert.equal(close.realistic,3)
 await page.screenshot({path:out+'/close.png'})
 // What the realistic figures cost: the same ten people both ways, turn
 // about so the machine's other work falls on both alike.
 const cost={plain:[],realistic:[]}
 for(let round=0;round<3;round++)for(const kind of ['plain','realistic']){
   const info=await page.evaluate(([c,e,l])=>window.shoot(c,e,l),[ten(kind==='plain'),[0,2.2,9],[0,.9,-1]])
   assert.equal(info.realistic,kind==='plain'?0:10)
   cost[kind].push(await page.evaluate(()=>window.pace(12)))
   cost[kind+'Triangles']=info.triangles
 }
 const best=list=>+Math.min(...list).toFixed(1)
 console.log('Ten built-in soldiers',{ms:best(cost.plain),triangles:cost.plainTriangles},'ten realistic figures',{ms:best(cost.realistic),triangles:cost.realisticTriangles})
 assert.deepEqual(errors,[])
 await page.close()
 // Without the pack, or with a damaged one, the stage still draws: only
 // the built-in soldier.
 for(const [name,answer] of [['missing',r=>r.fulfill({status:404,body:'Not found'})],['refused',r=>r.abort()],
   ['page',r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>Home</title>'})],
   ['damaged',r=>r.fulfill({status:200,contentType:'application/octet-stream',body:damaged})],
   ['short',r=>r.fulfill({status:200,contentType:'application/octet-stream',body:pack.subarray(0,pack.length>>1)})]]){
   const bare=await open(name,answer)
   assert.equal(bare.ready.figures,0,name)
   const info=await bare.page.evaluate(([c,e,l])=>window.shoot(c,e,l),[sheet.slice(0,10),[0,2.2,9],[0,.9,-1]])
   assert.equal(info.realistic,0,name)
   assert.ok(info.triangles>0&&info.calls>0,name)
   assert.ok((await bare.page.screenshot({path:out+'/'+name+'.png'})).length>8000,name)
   assert.deepEqual(bare.errors,[],name)
   await bare.page.close()
 }
 console.log('Realistic figures passed',{gpu,out})
}finally{
 await browser?.close()
 await server.close()
}
