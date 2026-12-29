// Packaged client, real hub and connected national simulation, loopback only.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
import {districtGame} from '../server/district-game.js'
import {hub} from '../server/hub.js'

const area=208
let game,id,vehicle,defeat,jitter=false,requests=0,dropped=0
const sent=[]
const clock=[]
const rooms=hub(null,{
 known:a=>a===area,count:()=>2,
 start(cfg){
   id=cfg.ids[0]
   // Start the fixture on the ground beside a parked car, before the client
   // sees any snapshot. All subsequent driving goes through normal commands.
   game=districtGame({...cfg,seed:8,transport:false})
   for(let i=0;i<450&&game.report(id).me.falling;i++)game.step()
   assert.equal(game.report(id).me.falling,false)
   vehicle=game.state.vehicles[0]
   const {x,y,z,yaw}=vehicle
   game.people.get(id).sim.teleport({x:x+Math.cos(yaw)*1.9,y:y+.92,z:z-Math.sin(yaw)*1.9})
   for(let i=0;i<5;i++)game.step()
   return game
 }
})
const html=readFileSync('dist/Lebanon-Training.html','utf8').replace('name="rooms" content="off"','name="rooms" content="on"')
const map=readFileSync('public/lebanon.bin')
const server=createServer(async(req,res)=>{
 const path=req.url.split('?')[0]
 if(path==='/Lebanon-Training.html')return res.writeHead(200,{'Content-Type':'text/html'}).end(html)
 if(path==='/lebanon.bin')return res.end(map)
 if(path!=='/match')return res.writeHead(404).end()
 let body=''
 for await(const chunk of req)body+=chunk
 const data=JSON.parse(body)
 const impaired=jitter&&data.op==='poll'
 const n=impaired?++requests:0
 if(n&&n%11===0){dropped++;return res.destroy()}
 try{
   if(data.op==='poll')sent.push(...(data.duty?.commands??[]))
   const reply=rooms.request(data)
   // Fill the other squad with a test member so the round stays live.
   if(data.op==='create'){
     const guest=rooms.request({op:'hello'})
     rooms.request({op:'join',key:guest.key,code:reply.code,transport:true})
   }
   if(reply.id===id&&reply.duty?.me.hp===0&&!defeat)defeat=reply.duty.me
   const json=JSON.stringify(reply)
   if(n)setTimeout(()=>res.end(json),[20,210,70,140][n%4])
   else res.end(json)
 }catch(error){res.writeHead(400).end(JSON.stringify({error:error.message}))}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
let last=performance.now()
const timer=setInterval(()=>{
 const t=performance.now()
 if(jitter)clock.push(t-last)
 last=t
 rooms.advance()
},50)
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:720,height:420},hasTouch:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
 await page.goto('http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html?area='+area)
 await page.click('#online',{timeout:90000})
 await page.selectOption('#squad','1')
 await page.click('#private')
 await page.waitForSelector('#launch:visible')
 await page.click('#launch')
 await page.waitForSelector('#quickRide:visible',{timeout:90000})
 await page.tap('#quickRide')
 const driving=()=>page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Driver'))
 await driving()
 async function until(pred,label){
   const end=performance.now()+10000
   while(!pred()&&performance.now()<end)await page.waitForTimeout(50)
   assert.ok(pred(),label)
 }
 await until(()=>game.report(id).me.ride?.[1]===0,'server granted the driver seat')
 const room=await page.textContent('#roomCode')
 await page.keyboard.down('w')
 await until(()=>Math.abs(vehicle.speed)>2,'fresh throttle moved the vehicle')
 const cdp=await page.context().newCDPSession(page)
 const {x,y,width,height}=await page.locator('#trigger').boundingBox()
 const thumb={x:x+width/2,y:y+height/2,id:1}
 const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
 await touch('touchStart',thumb)
 await until(()=>sent.slice(-24).some(c=>c.f&8),'touch brake reached the server')
 await page.context().setOffline(true)
 await page.waitForSelector('#roomError[data-offline]',{state:'attached'})
 await until(()=>vehicle.speed===0,'authority stopped the silent car')
 // Authority may have changed the vehicle during loss. Make a known
 // condition visible in the HUD without modifying the browser or its wire.
 vehicle.hp=67
 const restored=sent.length
 jitter=true
 await page.context().setOffline(false)
 await page.waitForFunction(()=>document.querySelector('#roomError').textContent==='Reconnected')
 await driving()
 await touch('touchMove',{...thumb,x:thumb.x+8})
 await page.evaluate(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'KeyW',repeat:true})))
 await page.waitForFunction(()=>/ 0 km\/h[^]*67%/.test(document.querySelector('#health').textContent))
 await page.waitForTimeout(4500)
 const resumed=sent.slice(restored)
 assert.ok(resumed.length>=20,'neutral commands continued during jitter')
 assert.ok(resumed.every(c=>!c.a&&!c.b&&!(c.f&8)),'old throttle or brake crossed reconnect')
 assert.equal(await page.textContent('#roomCode'),room)
 assert.deepEqual(game.report(id).me.ride,[0,0])
 await touch('touchEnd')
 await page.keyboard.up('w')
 await page.keyboard.down('w')
 await until(()=>Math.abs(vehicle.speed)>2,'fresh throttle resumed on the same seat')
 await page.keyboard.up('w')
 await touch('touchStart',thumb)
 await until(()=>vehicle.speed===0,'fresh brake stopped the car')
 await touch('touchEnd')
 if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/vehicle-reconnect.jpg'})
 // Inject lethal loadout damage at the same boundary as a vehicle impact.
 // Publish and consume the result through the ordinary room poll path.
 game.people.get(id).state.hurt(100)
 await page.waitForFunction(()=>document.querySelector('#headline').textContent.startsWith('Eliminated'))
 assert.ok(defeat)
 assert.equal(defeat.ride,null)
 assert.equal(defeat.car,undefined)
 assert.equal(vehicle.crew[0],null)
 if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/vehicle-eliminated.jpg'})
 assert.ok(requests>=30&&dropped>=2)
 assert.deepEqual(errors,[])
 const sorted=clock.toSorted((a,b)=>a-b)
 console.log('National vehicle reconnect passed',JSON.stringify({requests,dropped,neutralCommands:new Set(resumed.map(c=>c.n)).size,intervals:clock.length,p95ms:+sorted[Math.ceil(sorted.length*.95)-1].toFixed(2)}))
}finally{
 clearInterval(timer)
 await browser?.close()
 server.close();server.closeAllConnections()
 game?.close()
}
