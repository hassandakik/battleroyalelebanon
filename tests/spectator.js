// Exercise the real match UI with an early elimination in a test-only Vite build.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'spectator-fixture',
 transform(code,id){
   if(id.endsWith('/src/main.js'))return code+'\nwindow.getGame=()=>game;window.getCamera=()=>camera;window.getSim=()=>sim;window.getInput=()=>input;seed=123'
 }
}]})
await server.listen()
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
 '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const errors=[]
 const p=await browser.newPage({viewport:{width:390,height:760},hasTouch:true})
 p.on('pageerror',e=>errors.push(e.message))
 await p.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',mode:'Touch'})))
 await p.goto(server.resolvedUrls.local[0]+'?area=0')
 await p.waitForSelector('#royale:enabled',{timeout:60000})
 await p.selectOption('#royaleSquad','4')
 await p.tap('#royale')
 await p.waitForSelector('#bail:visible')
 await p.tap('#bail')
 await p.waitForFunction(()=>/Free fall/.test(document.querySelector('#matchStatus').textContent))
 await p.waitForTimeout(200)
 const ids=await p.evaluate(()=>{
   const game=getGame(),fight=game.fight()
   game.notify('Before elimination')
   fight.me().hp=0
   Object.assign(game.combat.state,{eliminated:true,hp:0})
   return fight.mates().map(m=>m.id)
 })
 assert.equal(ids.length,3)
 async function check(id){
   await p.waitForFunction(id=>document.querySelector('#matchStatus').textContent.includes('Watching '+id+' ·'),id)
   const active=p.locator('#matchStatus b[aria-current=true]')
   assert.equal(await active.count(),1)
   assert.ok((await active.textContent()).startsWith(id+' '))
   const state=await p.evaluate(async()=>{
     const {geographic,places,plan}=await import('/src/geo.js')
     const site=plan(places[0]),q=getGame().fight().spectate().view
     return {address:document.querySelector('#address').textContent,
       expected:geographic(site.place,q.x+site.origin.x,q.z+site.origin.z).map(v=>v.toFixed(4)).join(' / ')}
   })
   assert.ok(state.address.endsWith(state.expected),JSON.stringify(state))
   for(const id of ['trigger','reticle','stick','jump','use','vitals'])assert.equal(await p.isVisible('#'+id),false,id)
 }
 await check(ids[0])
 await p.waitForFunction(()=>!document.querySelector('#message').textContent)
 await p.setViewportSize({width:760,height:390})
 await check(ids[0])
 await p.tap('#watchNext')
 await check(ids[1])
 await p.setViewportSize({width:390,height:760})
 await p.keyboard.press('y')
 await check(ids[2])
 // Force a steady parachute descent even on slow software renderers.
 await p.evaluate(()=>{
   const m=getGame().fight().spectate()
   m.air=true;m.chute=true;m.y=34;m.lean.x=m.lean.z=0
   delete m.view
 })
 const pose=await p.evaluate(async()=>{
   await new Promise(requestAnimationFrame)
   await new Promise(requestAnimationFrame)
   const m=getGame().fight().spectate(),q=m.view,c=getCamera()
   const project=h=>c.position.clone().set(q.x,q.y+h,q.z).project(c).y
   return {chute:m.chute,top:project(4.47),feet:project(0),pitch:c.rotation.x}
 })
 console.log(pose)
 await p.screenshot({path:(process.env.OUT||'/tmp')+'/watch'+gpu+'.png'})
 assert.ok(pose.chute&&pose.top<.95&&pose.feet>-.95&&pose.pitch>=-.31,'canopy and feet in view')
 await p.evaluate(()=>{
   const f=getGame().fight()
   f.mates().slice(1).forEach(m=>m.hp=0)
 })
 await check(ids[0])
 assert.ok(await p.isHidden('#watchNext'))
 // Keep the same eliminated local player. Freeze bot decisions while
 // exercising the actual chase camera, collision world and renderer.
 await p.evaluate(()=>{
   const f=getGame().fight()
   f.tick=()=>{}
   f.falling=false
   window.moveWatch=(x,y,z,angle,index=-1,duck=false)=>{
     const {cars}=getGame(),m=f.spectate()
     const ride=cars.cars[index]
     for(const v of cars.cars){v.crew.fill(null);Object.assign(v,v.spawn)}
     if(ride){
       Object.assign(ride,{x,y,z,yaw:angle})
       ride.crew[0]=m.id
     }
     cars.refresh()
     getSim().teleport({x:0,y:1,z:8})
     Object.assign(m,{x,y,z,ride,duck,air:false,chute:false})
     delete m.view
     getInput().face(0)
   }
 })
 async function watch(label,...pose){
   const data=await p.evaluate(async a=>{
     moveWatch(...a)
     for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)
     const m=getGame().fight().spectate(),v=m.ride,c=getCamera(),q=c.position
     const point=(y)=>q.clone().set(m.x,m.y+y,m.z).project(c).toArray()
     const back=v?(q.x-v.x)*Math.sin(v.yaw)+(q.z-v.z)*Math.cos(v.yaw):null
     return {eye:q.toArray(),back,centre:point(v?v.h*.5:.92),shown:m.shown}
   },pose)
   console.log(label,data)
   await p.screenshot({path:(process.env.OUT||'/tmp')+'/watch-'+label+gpu+'.jpg'})
   return data
 }
 const truck=await watch('truck',0,0,14,0,2)
 // A test-only collider represents a span with 46 cm of roof clearance.
 const span=await p.evaluate(async()=>{
   const deck=getSim().vehicle(14,.5,24),c=getCamera()
   const at={x:0,y:3.45,z:17}
   deck(at,0,true)
   await new Promise(requestAnimationFrame)
   await new Promise(requestAnimationFrame)
   const eye=c.position.toArray()
   deck(at,0,false)
   return eye
 })
 console.log('span',span)
 assert.ok(span[1]>2.74&&span[1]<3.04&&span[2]>17)
 const car=await watch('car',0,0,14,Math.PI/2,0)
 const bike=await watch('bike',0,0,14,Math.PI,1)
 // Turn through north, stop and exit to the side opposite the camera.
 // Sample at a fixed 60 Hz even when the software renderer is slower.
 const transition=await p.evaluate(async()=>{
   const f=getGame().fight(),m=f.spectate(),c=getCamera(),v=m.ride
   const draw=f.draw
   f.draw=(_,show,avatar)=>draw(1/60,show,avatar)
   const frame=()=>new Promise(requestAnimationFrame)
   let error=0
   for(let i=1;i<=6;i++){
     v.z=m.z=14+i*.12
     v.yaw=Math.PI+i*.02
     getGame().cars.refresh()
     await frame()
     const d=c.getWorldDirection(c.position.clone())
     error=Math.max(error,Math.abs(Math.atan2(-d.x,-d.z)-v.yaw+Math.PI*2))
   }
   v.crew.fill(null)
   m.ride=null
   m.x=v.x-Math.cos(v.yaw)*(v.w/2+.7)
   m.z=v.z+Math.sin(v.yaw)*(v.w/2+.7)
   await frame()
   const d=c.getWorldDirection(c.position.clone())
   const result={error,align:-d.x*Math.sin(v.yaw)-d.z*Math.cos(v.yaw),offset:Math.hypot(m.x-m.view.x,m.z-m.view.z)}
   f.draw=draw
   return result
 })
 console.log('dismount',transition)
 await p.screenshot({path:'/tmp/exit-bike'+gpu+'.jpg'})
 // A moving truck enters the camera path while the eliminated player's
 // physics controller stays idle. Do not teleport to refresh the queries.
 await watch('clear',0,0,14,0)
 const clearance=await p.evaluate(async()=>{
   const cars=getGame().cars,v=cars.cars[2],c=getCamera(),frame=()=>new Promise(requestAnimationFrame)
   const f=getGame().fight(),draw=f.draw
   f.draw=(_,show,avatar)=>draw(1/30,show,avatar)
   const clear=c.position.z
   Object.assign(v,{x:0,y:0,z:17,yaw:Math.PI/2})
   cars.refresh()
   await frame();await frame()
   const blocked=c.position.z
   Object.assign(v,v.spawn);cars.refresh()
   await frame()
   const easing=c.position.z
   for(let i=0;i<5;i++)await frame()
   f.draw=draw
   return {clear,blocked,easing,again:c.position.z}
 })
 console.log('clearance',clearance)
 // Both directions of a sloping 9 m Downtown road, using the district terrain.
 // The seeded match parks a car at the segment midpoint. Keep the
 // test vehicle and its chase lens clear of that car in each direction.
 for(const [name,yaw,index] of [['climb',2.91254346,1],['descent',2.91254346-Math.PI,2]]){
   const d=index===1?10:14,x=146.45-d*Math.sin(yaw),z=89.75-d*Math.cos(yaw)
   const y=await p.evaluate(async([x,z])=>{
     const {places,plan}=await import('/src/geo.js')
     return plan(places[0]).ground(x,z)
   },[x,z])
   const shot=await watch(name,x,y,z,yaw,index)
   const stats=await p.evaluate(async i=>{
     const {places,plan}=await import('/src/geo.js')
     const {ground}=plan(places[0]),eye=getCamera().position,v=getGame().cars.cars[i]
     const wheels=v.model.root.children.slice(1).map(w=>{
       const pos=w.getWorldPosition(eye.clone())
       return pos.y-ground(pos.x,pos.z)-.355
     })
     const clear=getGame().cars.cars.every(o=>o===v||Math.hypot(o.x-v.x,o.z-v.z)>5)
     return {pitch:v.model.root.rotation.x,height:eye.y-ground(eye.x,eye.z),wheels,clear}
   },index)
   console.log(name,stats)
   assert.ok(stats.clear&&shot.back>3&&Math.abs(shot.centre[1])<.9)
   assert.ok(stats.height>2&&stats.wheels.every(d=>Math.abs(d)<.08))
   assert.ok(index===1?stats.pitch>.14:stats.pitch<-.14)
 }
 const room=await watch('room',-4.9,3.2,1.6,0)
 const wall=await watch('wall',-4.9,3.2,2.55,0,-1,true)
 for(const v of [truck,car,bike]){
   assert.ok(v.back>3&&Math.abs(v.centre[0])<.1&&Math.abs(v.centre[1])<.9)
 }
 assert.ok(transition.error<.01&&transition.align>.9&&transition.offset<.01)
 assert.ok(clearance.clear>17&&clearance.blocked>14&&clearance.blocked<15.8&&clearance.again>17)
 assert.ok(clearance.easing>clearance.blocked&&clearance.easing<clearance.again)
 assert.ok(bike.shown&&!truck.shown&&!car.shown)
 assert.ok(room.eye[2]<2.8&&room.eye[2]>2.1)
 assert.ok(wall.eye[2]<2.8&&wall.eye[1]<4.6&&!wall.shown)
 await p.tap('#pause')
 await p.tap('#reset')
 await p.waitForSelector('#trigger:visible')
 assert.ok(await p.isVisible('#stick'))
 assert.equal(await p.locator('#matchStatus b[aria-current]').count(),0)
 assert.ok(await p.isHidden('#watchNext'))
 assert.deepEqual(errors,[])
 console.log('Spectator radar, touch and keyboard switching, survivor selection and restart passed',gpu)
}finally{await browser.close();await server.close()}
