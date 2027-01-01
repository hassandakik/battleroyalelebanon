import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0}})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:480,height:300}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.on('console',m=>{if(m.type()==='error'||/validation error|invalid shader/i.test(m.text()))errors.push(m.text())})
 await page.route('**/training-tracers.html',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0}</style>'}))
 await page.goto(server.resolvedUrls.local[0]+'training-tracers.html')
 const backend=await page.evaluate(async gpu=>{
   const {range}=await import('/src/range.js')
   const {Scene,Vector3,PerspectiveCamera,HemisphereLight,Color,WebGPURenderer}=await import('/node_modules/three/build/three.webgpu.js')
   const renderer=new WebGPURenderer({forceWebGL:!gpu})
   await renderer.init()
   renderer.setSize(480,300)
   document.body.append(renderer.domElement)
   const scene=new Scene(),player=new Vector3(-3,1.4,1)
   scene.add(new HemisphereLight(0xffede0,0x8495ac,2))
   scene.background=new Color(0x182733)
   const camera=new PerspectiveCamera(50,1.6,.05,60)
   camera.position.set(0,4,7);camera.lookAt(0,1,0)
   const sim={position:()=>player,ray:()=>Infinity,vaulting:()=>false}
   const training=range(scene,sim,false,()=>{})
   const trace=scene.getObjectByName('Drone return fire')
   const {position}=trace.geometry.attributes
   const device=renderer.backend.device
   const writer=gpu?device.queue:renderer.backend.gl,name=gpu?'writeBuffer':'bufferSubData'
   const write=writer[name].bind(writer)
   let bytes=0
   writer[name]=(buffer,offset,data,start=0,count)=>{
     if(data===position.array)bytes+=(count??data.length-start)*data.BYTES_PER_ELEMENT
     return count===undefined?write(buffer,offset,data,start):write(buffer,offset,data,start,count)
   }
   window.trainingTraceFrame=async(action)=>{
     bytes=0
     if(action==='fire'){training.targets[0].timer=1;training.tick(camera,false,false)}
     if(action==='expire')for(let i=0;i<8;i++)training.tick(camera,false,false)
     training.render(camera,null,true)
     renderer.render(scene,camera)
     if(gpu)await device.queue.onSubmittedWorkDone()
     return {bytes,vertices:trace.geometry.drawRange.count}
   }
   return !!renderer.backend.isWebGPUBackend
 },gpu)
 assert.equal(backend,gpu)
 const frame=action=>page.evaluate(action=>window.trainingTraceFrame(action),action)
 await frame('fire') // The first draw initializes the GPU buffer.
 await frame('expire')
 const clear=await page.screenshot()
 assert.deepEqual(await frame('fire'),{bytes:24,vertices:2})
 const visible=await page.screenshot(process.env.OUT?{path:process.env.OUT+'/training-tracer-'+gpu+'.png'}:{})
 assert.ok(!visible.equals(clear))
 for(let i=0;i<12;i++)assert.deepEqual(await frame('steady'),{bytes:0,vertices:2})
 assert.ok(visible.equals(await page.screenshot()))
 assert.deepEqual(await frame('expire'),{bytes:0,vertices:0})
 assert.ok(clear.equals(await page.screenshot()))
 assert.deepEqual(errors,[])
 console.log('One 24-byte tracer update, 12 unchanged frames and cleared pixels',browser.version(),{gpu})
}finally{await browser?.close();await server.close()}
