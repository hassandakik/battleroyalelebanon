// Two packaged browser clients and six scripted clients share one real
// national worker. Every measured interval stays in the local timing gate.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {setTimeout as sleep} from 'node:timers/promises'
import {chromium} from 'playwright'
import {local} from '../server/local.js'

const area=Number(process.env.AREA||208),seconds=Number(process.env.DURATION||30)
assert.ok(Number.isFinite(seconds)&&seconds>=30)
const jitter=process.env.JITTER==='1'
const ticks=[],worker=[]
let impaired=0,dropped=0
let measuring=false,previous,bytes=0,polls=0
const server=local(0,interval=>{if(measuring)ticks.push(interval)},':memory:',{
 measureDistrict(_,frame){
   if(measuring&&previous)worker.push({from:previous.at,to:frame.at,t:frame.t})
   previous=frame
 }
})
await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port
let browser
async function post(data,count=false){
 const r=await fetch(base+'/match',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
 const body=await r.text()
 assert.equal(r.status,200,body.slice(0,140))
 if(count){polls++;bytes+=Buffer.byteLength(body)}
 return JSON.parse(body)
}
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
 const errors=[],browserState=new Map()
 async function join(){
   const page=await browser.newPage({hasTouch:true,viewport:{width:480,height:320},reducedMotion:'reduce'})
   const observed={polls:0,activePolls:0,landed:false}
   browserState.set(page,observed)
   page.on('request',request=>{
     if(!request.url().endsWith('/match')||request.method()!=='POST')return
     const data=request.postDataJSON()
     if(measuring&&data.op==='poll'&&data.duty?.commands?.length)observed.activePolls++
   })
   page.on('response',async response=>{
     if(!response.url().endsWith('/match')||!response.ok()||++observed.polls%10)return
     try{
       const data=(await response.json()).duty?.me
       if(data&&data.hp>0&&!data.falling&&!data.boarded)observed.landed=true
     }catch{} // Browser shutdown can cancel an observation.
   })
   page.on('pageerror',error=>errors.push(error.message))
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'})))
   await page.goto(base+'/Lebanon-Training.html?area='+area)
   await page.click('#online',{timeout:90000})
   return page
 }
 const [first,second]=await Promise.all([join(),join()])
 await first.selectOption('#squad','4')
 await first.click('#private')
 await first.waitForSelector('#launch:visible')
 const code=(await first.textContent('#roomCode')).split(' ').at(-1)
 await second.fill('#invite',code);await second.click('#join')
 await second.waitForSelector('#members:visible')
 const clients=await Promise.all(Array.from({length:6},()=>post({op:'hello'})))
 await Promise.all(clients.map(({key})=>post({op:'join',key,code,transport:true})))
 await first.click('#launch')
 await Promise.all([first,second].map(page=>page.waitForSelector('#bail:visible',{timeout:90000})))
 if(jitter)await second.route('**/match',async route=>{
   if(route.request().postDataJSON()?.op!=='poll')return route.continue()
   const n=++impaired
   if(n%11===0){dropped++;return route.abort()}
   await sleep([20,210,70,140][n%4])
   return route.continue()
 })
 await Promise.all([first,second].map(page=>page.keyboard.press('Space')))
 const begin=performance.now()
 measuring=true
 await Promise.all(clients.map(async({key,id},i)=>{
   let serial=0,ack=0,view=0,loot,prior=[],round,landed=false
   while(performance.now()-begin<seconds*1000){
     const next=Array.from({length:6},()=>({n:++serial,a:.18*Math.sin(serial/90+i),b:-.25,y:i*Math.PI/6,f:serial%120===1?2:0}))
     const reply=await post({op:'poll',key,round,duty:{commands:prior.concat(next),view,loot}},true)
     const d=reply.duty
     assert.ok(reply.code===code&&reply.id===id&&d&&d.players.length===40)
     assert.ok(d.t>=view&&d.me.ack>=ack&&d.me.ack<=serial&&d.me.at.every(Number.isFinite))
     round=reply.round;view=d.t;loot=d.lootVersion;ack=d.me.ack;prior=next;landed||=!d.me.falling
     await sleep(95)
   }
   assert.ok(landed,'scripted participant must reach ground')
 }))
 measuring=false
 const elapsed=(performance.now()-begin)/1000
 // Read historical landing observations. A survivor can be knocked
 // out after landing, so visibility of Fire at the end is not a proxy.
 const clientsObserved=[...browserState.values()]
 if(process.env.OUT)await second.screenshot({path:process.env.OUT+'/national-browser-load.jpg'})
 assert.deepEqual(errors,[])
 const p95=items=>items.toSorted((a,b)=>a-b)[Math.floor(items.length*.95)]
 const intervals=worker.map(row=>row.to-row.from)
 const hubDrift=ticks.reduce((sum,interval)=>sum+interval-50,0)
 const workerDrift=intervals.reduce((sum,interval)=>sum+interval-50,0)
 console.log(JSON.stringify({area,browserClients:2,scriptedClients:6,polls,seconds:elapsed,hubTicks:ticks.length,
   workerTicks:worker.length,hubP95:p95(ticks),workerP95:p95(intervals),hubDrift,workerDrift,
   scriptedResponseKBpsPerClient:bytes/elapsed/6/1000,clientsObserved,impaired,dropped}))
 if(jitter)assert.ok(impaired>=30&&dropped>=2,'insufficient impaired browser traffic')
 assert.ok(clientsObserved.every(c=>c.landed&&c.activePolls>=30),'browser participants did not land and send enough live orders')
 assert.ok(Math.abs(hubDrift)<50&&p95(ticks)<60,'existing clock gate')
 assert.ok(worker.length>=ticks.length-8&&worker.every((row,i)=>!i||row.t===worker[i-1].t+1),'incomplete worker trace')
 assert.ok(Math.abs(workerDrift)<50&&p95(intervals)<60,'worker clock gate')
}finally{
 await browser?.close()
 server.close();server.closeAllConnections()
}
