// Place the player and bike on the Downtown grade. Use the live controls,
// world colliders, camera and rider after setup. No fixture in the game build.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1',figure=process.env.FIGURE==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'grade-ride',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code.replace('renderer.render(scene,camera)','renderer.render(scene,camera);window.onPaint?.()')+'\nwindow.driver=()=>({game,camera,sim,avatar})'
 }
}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME,args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(/invalid renderpipeline|invalid commandbuffer|arraystride|while validating|invalid shader|failed to compile|validation error/i.test(m.text()))errors.push(m.text())})
 await page.addInitScript(quality=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality,mode:'Touch'})),figure?'Medium':'Low')
 await page.goto(server.resolvedUrls.local[0]+'?area=0')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.textContent('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.waitForSelector('#vitals')
 if(figure)await page.waitForFunction(()=>driver().avatar.figure===true,null,{timeout:120000})
 for(const direction of [1,-1]){
   await page.evaluate(async sign=>{
     const {places,plan}=await import('/src/geo.js')
     const {ground}=plan(places[0]),{game,sim}=driver()
     const x=146.45,z=89.75,yaw=2.91254346+(sign===1?0:-Math.PI)
     const v=game.cars.cars[1]
     Object.assign(v,{x,y:ground(x,z),z,yaw})
     game.cars.refresh()
     sim.teleport({x:x+1.2,y:v.y+1.4,z})
     // The tap changes the seat immediately. A third-person avatar can
     // still be visible from the previous frame. Inspect the first rendered
     // bike frame unconditionally, even if the rider is hidden or misplaced.
     window.firstRide=null
     window.onPaint=()=>{
       if(!game.driving()||window.firstRide)return
       const {camera,avatar}=driver(),root=v.model.root,eye=camera.position
       const seat=root.localToWorld(eye.clone().set(0,.28,0))
       const palms=[],soles=[]
       for(const [s,side] of [[-1,'L'],[1,'R']]){
         const hand=avatar.model.skeleton.getBoneByName(avatar.figure?'hand'+side:'glove'+s)
         const palm=hand.localToWorld(avatar.figure?eye.clone().set(-s*.028,-.08,0):eye.clone().set(0,-.045,0))
         palms.push(palm.distanceTo(root.localToWorld(eye.clone().set(s*.31,1.11,-.5))))
         const boot=avatar.model.skeleton.getBoneByName(avatar.figure?'foot'+side:'boot'+s)
         const sole=boot.localToWorld(avatar.figure?eye.clone().set(0,-.105,-.065):eye.clone().set(0,-.093,-.055))
         soles.push(sole.distanceTo(root.localToWorld(eye.clone().set(s*.32,.49,.06))))
       }
       window.firstRide={kind:game.driving().kind,visible:avatar.rig.visible,palms,soles,
         pitch:root.rotation.x,gap:avatar.rig.position.distanceTo(seat),
         angle:avatar.rig.quaternion.angleTo(root.quaternion),clearance:eye.y-ground(eye.x,eye.z)}
     }
   },direction)
   await page.waitForFunction(()=>driver().sim.grounded()&&driver().game.cars.nearby()?.kind==='Bike')
   await page.tap('#quickRide')
   await page.waitForFunction(()=>window.firstRide!==null)
   const sample=await page.evaluate(()=>window.firstRide)
   assert.ok(sample.kind==='Bike'&&sample.visible)
   console.log({gpu,direction,...sample})
   await page.screenshot({path:join(process.env.OUT||tmpdir(),'ride-'+direction+'-'+gpu+'.jpg')})
   assert.ok(sample.pitch*direction>.14&&sample.clearance>2)
   assert.ok(sample.gap<1e-6&&sample.angle<1e-6)
   assert.equal(sample.palms.length,2);assert.ok(Math.max(...sample.palms)<.01);assert.equal(sample.soles.length,2);assert.ok(Math.max(...sample.soles)<.01)
   await page.keyboard.press('t')
   await page.waitForFunction(()=>!driver().game.driving()&&driver().sim.grounded())
   assert.ok(await page.evaluate(()=>{
     const {avatar,sim}=driver()
     return sim.free(sim.position())&&avatar.rig.rotation.x===0&&avatar.rig.rotation.z===0
   }))
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
