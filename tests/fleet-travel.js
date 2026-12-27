// Exercise live render integration; teleport is a test-only setup, not a game action.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {join} from 'node:path'
const gpu=process.env.GPU==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'fleet-travel-fixture',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code.replace('game=actions(level,sim,input,camera,()=>playing&&!test,touch,()=>tier)','game=actions(level,sim,input,camera,()=>playing&&!test,touch,()=>tier);window.driver=()=>({game,level,sim,scene,camera,avatar})')
 }
}]})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:[
   '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
 ]})
 const p=await browser.newPage({viewport:{width:720,height:440}})
 p.setDefaultTimeout(90000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(m.type()==='error'||/invalid shader|failed to compile|validation error|destroyed (texture|buffer)/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',mode:'Keyboard'})))
 await p.goto(server.resolvedUrls.local[0]+'?area=208')
 await p.waitForSelector('#start:enabled')
 assert.match(await p.textContent('#info'),gpu?/WebGPU/:/WebGL 2/)
 await p.click('#start')
 await p.waitForFunction(()=>driver().game.cars.cars[0].model.root.parent===driver().scene)
 const depart=await p.evaluate(()=>{
   const {game,level,sim,scene}=driver(),cars=game.cars.cars,home=cars[0],town=level.site.region.spots[12],o=level.site.where()
   home.hp=71
   const bike=cars.find(v=>v.kind==='Bike'&&Math.hypot(v.x+o.x-town.x,v.z+o.z-town.z)<30)
   if(!bike)throw Error('No parked bike')
   window.bikeIndex=cars.indexOf(bike)
   const active=cars.filter(v=>v.model.root.parent===scene).length
   const z=bike.z+bike.l/2+.7
   sim.teleport({x:bike.x,y:level.ground(bike.x,z)+1,z})
   return {active,index:window.bikeIndex}
 })
 assert.ok(depart.active<=5)
 await p.waitForFunction(()=>{
   const {game,sim,scene}=driver(),cars=game.cars
   return sim.grounded()&&cars.nearby()===cars.cars[bikeIndex]&&!cars.cars[0].model.root.parent&&cars.cars[bikeIndex].model.root.parent===scene
 })
 await p.keyboard.press('t')
 await p.waitForFunction(()=>driver().game.driving()===driver().game.cars.cars[bikeIndex]&&driver().avatar.rig.visible)
 const riding=await p.evaluate(()=>{
   const {game,scene,avatar}=driver(),v=game.driving()
   const seat=v.model.root.localToWorld(avatar.rig.position.clone().set(0,.28,0))
   return {kind:v.kind,active:game.cars.cars.filter(v=>v.model.root.parent===scene).length,gap:seat.distanceTo(avatar.rig.position)}
 })
 assert.ok(riding.kind==='Bike'&&riding.active<=8&&riding.gap<1e-6)
 await p.screenshot({path:join(process.env.OUT||'/tmp','fleet-live-ride-'+gpu+'.png')})
 await p.keyboard.press('t')
 await p.waitForFunction(()=>!driver().game.driving()&&driver().sim.grounded())
 await p.keyboard.press('Escape')
 await p.waitForSelector('#reset:visible')
 await p.click('#reset')
 await p.waitForFunction(()=>{
   const {game,level,scene}=driver(),v=game.cars.cars[0],o=level.site.where(),t=level.site.region.spots[8]
   return v.hp===100&&v.model.root.parent===scene&&o.x===t.x&&o.z===t.z
 })
 const returned=await p.evaluate(()=>{
   const {game,scene}=driver(),cars=game.cars.cars
   return {active:cars.filter(v=>v.model.root.parent===scene).length,home:cars[0].hp,remote:!!cars[bikeIndex].model.root.parent}
 })
 assert.ok(returned.active<=5&&returned.home===100&&!returned.remote)
 assert.deepEqual(errors,[])
 console.log({gpu,depart,riding,returned})
}finally{await browser?.close();await server.close()}
