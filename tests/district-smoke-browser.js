// Count district smoke matrix writes and inspect the rendered cloud in Chromium.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const period=process.env.PERIOD||'Noon',weather=process.env.WEATHER||'Clear'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'district-smoke-fixture',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code+`
     window.prepareSmoke=()=>{
       cancelAnimationFrame(loop);
       game.begin({seed:10,skill:0,size:1});
       const fight=game.fight();
       fight.boarded=fight.falling=false;
       sim.reset();input.clear(true);
       const {x,y,z}=sim.position();
       const first={x,y:y-1,z:z-8,t:30,until:330};
       const second={x:x+6,y:y-1,z:z-11,t:60,until:360};
       const haze=scene.getObjectsByProperty('isInstancedMesh',true).find(o=>o.material.opacity===.94);
       const {instanceMatrix:attribute}=haze,device=renderer.backend.device;
       const write=haze.setMatrixAt.bind(haze);
       let writes=0;
       haze.setMatrixAt=(...args)=>{writes++;write(...args)};
       const inside=()=>({x:camera.position.x,y:camera.position.y-1.6,z:camera.position.z,t:30,until:330});
       window.smokeFrame=async(t,which)=>{
         writes=0;const version=attribute.version;fight.state.t=t;
         fight.state.clouds=which.map(i=>i===2?inside():{...[first,second][i]});
         render();
         if(device)await device.queue.onSubmittedWorkDone();
         return {count:haze.count,writes,revisions:attribute.version-version,scale:attribute.array[0]};
       };
     };
   `
 }
}]})
let browser
try{
 await server.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:640,height:430},hasTouch:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(/validation error|invalid shader/i.test(m.text()))errors.push(m.text())})
 await page.addInitScript(({period,weather})=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period,weather,shadows:'Off'})),
   {period,weather})
 await page.goto(server.resolvedUrls.local[0]+'index.html?area=9')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.evaluate(()=>window.prepareSmoke())
 const frame=(t,...which)=>page.evaluate(([t,which])=>window.smokeFrame(t,which),[t,which])
 const capture=name=>page.screenshot(process.env.OUT?{path:process.env.OUT+'/district-smoke-'+name+'-'+Number(gpu)+'.png'}:{})
 await frame(29)
 assert.ok((await frame(37,0)).scale<2,'initial growth')
 await frame(45,0)
 const grown=await frame(54,0)
 assert.equal(grown.count,5)
 assert.ok(grown.scale>3)
 assert.equal(grown.writes,5)
 const full=await capture('full')
 await frame(54)
 const clear=await capture('clear')
 assert.ok(!clear.equals(full),'smoke changes visible pixels at the same match tick')
 if(period==='Noon'&&weather==='Clear'){
   // Sample the left silhouette against the same storefront without smoke.
   const edge=await page.evaluate(async images=>{
     const width=79,height=42,canvas=document.createElement('canvas')
     canvas.width=width;canvas.height=height
     const ctx=canvas.getContext('2d',{willReadFrequently:true})
     const pixels=[]
     for(const png of images){
       const bitmap=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob(),132,188,width,height)
       ctx.drawImage(bitmap,0,0);bitmap.close()
       pixels.push(ctx.getImageData(0,0,width,height).data)
     }
     const [smoke,clear]=pixels,peaks=[]
     for(let y=0;y<height;y++){
       const delta=Array.from({length:width},(_,x)=>{
         const i=(y*width+x)*4
         return Math.max(...[0,1,2].map(c=>Math.abs(smoke[i+c]-clear[i+c])))
       })
       const edge=delta.findIndex(v=>v>=5)
       if(edge<1)continue
       let peak=0
       for(let x=edge-1;x<Math.min(edge+8,width-1);x++)peak=Math.max(peak,Math.abs(delta[x]-delta[x+1]))
       peaks.push(peak)
     }
     peaks.sort((a,b)=>a-b)
     return {rows:peaks.length,median:(peaks[Math.floor((peaks.length-1)/2)]+peaks[Math.floor(peaks.length/2)])/2}
   },[full,clear].map(png=>png.toString('base64')))
   console.log('Sidon smoke edge',edge,{gpu})
   assert.ok(edge.rows>=35&&edge.median<=60,'the smoke silhouette should blend gradually against the storefront')
 }
 await frame(54,0)
 const steady=await frame(55,0)
 console.log('Steady smoke in Sidon',steady,{gpu})
 assert.deepEqual(steady,{...grown,writes:0,revisions:0})
 for(let i=56;i<60;i++)assert.deepEqual(await frame(i,0),steady)
 assert.ok(full.equals(await page.screenshot()),'steady smoke has identical pixels across frames')
 const newCloud=await frame(65,0,1)
 assert.equal(newCloud.count,10)
 assert.equal(newCloud.writes,5,'only the new group changes')
 const fade=await frame(320,0,1)
 assert.equal(fade.count,10)
 assert.ok(fade.scale<1&&fade.writes>0)
 const shifted=await frame(330,1)
 assert.equal(shifted.count,5)
 assert.equal(shifted.writes,5,'the survivor fills the first slot')
 const empty=await frame(360)
 assert.deepEqual([empty.count,empty.writes,empty.revisions],[0,0,0])
 const interior=await frame(54,2)
 assert.equal(interior.count,5)
 assert.ok(!clear.equals(await capture('inside')),'smoke remains visible from inside a puff')
 assert.deepEqual(errors,[])
 console.log('Sidon smoke growth, steady reuse, added cloud, fade, compaction and expiry passed',browser.version(),{gpu})
}finally{await browser?.close();await server.close()}
