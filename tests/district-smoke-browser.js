// Count district smoke matrix writes and inspect the rendered cloud in Chromium.
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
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
       window.smokeFrame=async(t,which)=>{
         writes=0;const version=attribute.version;fight.state.t=t;
         fight.state.clouds=which.map(i=>({...([first,second][i])}));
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
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period:'Noon',shadows:'Off'})))
 await page.goto(server.resolvedUrls.local[0]+'index.html?area=9')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.evaluate(()=>window.prepareSmoke())
 const frame=(t,...which)=>page.evaluate(([t,which])=>window.smokeFrame(t,which),[t,which])
 await frame(29)
 const clear=await page.screenshot()
 assert.ok((await frame(37,0)).scale<2,'initial growth')
 await frame(45,0)
 const grown=await frame(54,0)
 assert.equal(grown.count,5)
 assert.ok(grown.scale>3)
 assert.equal(grown.writes,5)
 const full=await page.screenshot(process.env.OUT?{path:process.env.OUT+'/district-smoke-'+Number(gpu)+'.png'}:{})
 assert.ok(!clear.equals(full),'smoke changes visible pixels')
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
 assert.deepEqual(errors,[])
 console.log('Sidon smoke growth, steady reuse, added cloud, fade, compaction and expiry passed',browser.version(),{gpu})
}finally{await browser?.close();await server.close()}
