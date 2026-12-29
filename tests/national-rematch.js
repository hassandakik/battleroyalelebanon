// Two packaged web clients, the real room hub and connected map simulation.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {chromium} from 'playwright'
import {districtGame} from '../server/district-game.js'
import {hub} from '../server/hub.js'

const area=208
let started=0,ready=true,guestKey,guestId,oldReply
let impaired=0,dropped=0
const rooms=hub(null,{
 known:value=>value===area,count:()=>2,
 start(cfg){
   if(++started===2)ready=false
   const game=districtGame(cfg)
   return {...game,step(){if(ready)game.step()},report(id,loot){if(ready)return game.report(id,loot)}}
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
 try{
   const impairedPoll=data.key===guestKey&&data.op==='poll'&&started
   if(impairedPoll&&++impaired%11===0){dropped++;res.destroy();return}
   const reply=rooms.request(data)
   if(data.op==='join'){guestKey=data.key;guestId=reply.id}
   const json=JSON.stringify(reply)
   if(impairedPoll&&started===1&&reply.duty?.winner===0&&!oldReply){
     oldReply=()=>res.writeHead(200,{'X-Old-Round':'yes'}).end(json)
     return
   }
   if(impairedPoll)setTimeout(()=>res.end(json),[20,210,70,140][impaired%4])
   else res.end(json)
 }catch(error){res.writeHead(400).end(JSON.stringify({error:error.message}))}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const timer=setInterval(()=>rooms.advance(),50)
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 const errors=[]
 async function open(){
   const page=await browser.newPage({viewport:{width:540,height:360},hasTouch:true,reducedMotion:'reduce'})
   page.on('pageerror',error=>errors.push(error.message))
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'})))
   await page.goto('http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html?area='+area)
   await page.click('#online',{timeout:90000})
   return page
 }
 const [host,guest]=await Promise.all([open(),open()])
 await host.selectOption('#squad','1')
 await host.click('#private')
 await host.waitForSelector('#launch:visible')
 const [room]=rooms.rooms.values()
 await guest.fill('#invite',room.code)
 await guest.click('#join')
 await guest.waitForSelector('#members:visible')
 await host.click('#launch')
 const aboard=()=>Promise.all([host,guest].map(page=>page.waitForSelector('#bail:visible',{timeout:90000})))
 await aboard()
 const original=room.round
 room.game.people.get(guestId).hurt(1000)
 const headline=(page,prefix)=>page.waitForFunction(s=>document.querySelector('#headline').textContent.startsWith(s),prefix,{timeout:10000})
 await Promise.all([headline(host,'Victory'),headline(guest,'Eliminated')])
 assert.ok(oldReply,'server held a final result from the first round')
 const roundBefore=impaired
 await host.click('#launch')
 await headline(guest,'Preparing the district…')
 const received=guest.waitForResponse(r=>r.headers()['x-old-round']==='yes')
 oldReply()
 assert.equal(await (await received).finished(),null)
 await guest.waitForTimeout(300)
 assert.equal(await guest.textContent('#headline'),'Preparing the district…')
 ready=true
 await aboard()
 assert.notEqual(room.round,original)
 // Gather actual impaired attempts during round two rather than relying on
 // how long the first round took. Keep the guests in the same room.
 for(let i=0;i<150&&impaired-roundBefore<30;i++)await guest.waitForTimeout(100)
 assert.ok(impaired-roundBefore>=30&&dropped>=2)
 await guest.tap('#pause')
 await guest.waitForSelector('#continue:visible')
 assert.match(await guest.textContent('#roomCode'),new RegExp(room.code+'$'))
 await guest.tap('#continue')
 if(process.env.OUT)await guest.screenshot({path:process.env.OUT+'/national-rematch.jpg'})
 assert.deepEqual(errors,[])
 console.log('Connected-map rematch passed',JSON.stringify({impaired,dropped,roundTwoPolls:impaired-roundBefore}))
}finally{
 clearInterval(timer)
 await browser?.close()
 server.close();server.closeAllConnections()
 for(const room of rooms.rooms.values())room.game?.close()
}
