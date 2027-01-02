// Play the packaged client against the real room hub and district simulation.
// Loopback HTTP with controlled eliminations and intentionally late replies.
import {createServer} from 'node:http'
import {once} from 'node:events'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {hub} from '../server/hub.js'
import {districtGame} from '../server/district-game.js'
let count=20
const rooms=hub(null,{known:id=>id===0,count:()=>count,start:districtGame})
const html=readFileSync('dist/Lebanon-Training.html','utf8').replace('name="rooms" content="off"','name="rooms" content="on"')
let polls=0,hold=null,pings=0
const server=createServer(async(req,res)=>{
 if(/^\/(Lebanon-Training\.html)?\?area=0$/.test(req.url))return res.writeHead(200,{'Content-Type':'text/html'}).end(html)
 if(req.url!=='/match'||req.method!=='POST')return res.writeHead(404).end()
 let body=''
 for await(const chunk of req)body+=chunk
 const data=JSON.parse(body)
 try{
   const json=JSON.stringify(rooms.request(data))
   if(data.op==='poll'){
     polls++
     if(hold){
       const resolve=hold
       hold=null
       return resolve(()=>res.writeHead(200,{'X-Delayed':'yes'}).end(json))
     }
   }
   res.end(json)
 }catch(error){res.writeHead(400).end(JSON.stringify({error:error.message}))}
})
server.listen(0,'127.0.0.1')
await once(server,'listening')
const guests=[]
let ticks=0
const timer=setInterval(()=>{
 if(++ticks%100===0)for(const key of guests)rooms.request({op:'poll',key})
 rooms.advance()
},50)
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:760,height:390},hasTouch:true})
 const errors=[]
 page.on('request',r=>{if(r.method()==='POST'&&r.postDataJSON().op==='pings')pings++})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',mode:'Touch',quality:'Low'})))
 await page.goto('http://127.0.0.1:'+server.address().port+'/Lebanon-Training.html?area=0')
 await page.click('#online')
 await page.selectOption('#squad','2')
 await page.click('#private')
 await page.waitForSelector('#launch:visible')
 const [room]=rooms.rooms.values()
 const join=()=>{
   const {key,id}=rooms.request({op:'hello'})
   guests.push(key)
   rooms.request({op:'join',code:room.code,key,transport:true})
   return id
 }
 const ally=join(),other=join(),rival=join()
 const delayPoll=async()=>{
   const release=await new Promise((resolve,reject)=>{
     const timeout=setTimeout(()=>reject(Error('No poll to delay')),5000)
     hold=send=>{clearTimeout(timeout);resolve(send)}
   })
   const delayed=page.waitForResponse(r=>r.headers()['x-delayed']==='yes',{timeout:5000})
   return async()=>{release();await (await delayed).finished()}
 }
 const launch=async()=>{
   await page.click('#launch')
   await page.waitForSelector('#trigger:visible')
   await page.waitForFunction(n=>document.querySelector('#matchStatus').textContent.includes(n+' alive'),count)
 }
 const pause=async()=>{
   await page.tap('#pause')
   await page.waitForSelector('#continue:visible')
 }
 const defeat=id=>{
   room.game.people.get(id).hurt(1000)
   rooms.advance()
   // In a squad the first fall is a knockdown while a mate still stands.
   if(room.game.report(id).me.down){
     room.game.people.get(id).hurt(1000)
     rooms.advance()
   }
   assert.equal(room.game.report(id).me.hp,0)
 }
 const headline=async text=>{
   await page.waitForFunction(s=>document.querySelector('#headline').textContent.startsWith(s),text,{timeout:8000})
   console.log(await page.innerText('#headline'))
 }
 const enabled=page.waitForResponse(r=>r.request().postDataJSON()?.op==='prefs')
 await page.check('#chatOpt')
 await enabled
 await page.check('#pingOpt')
 rooms.request({op:'prefs',key:guests[0],text:true})
 await launch()
 await pause()
 defeat(room.host)
 await page.waitForFunction(id=>document.querySelector('#continue').textContent.includes(id),ally,{timeout:8000})
 await page.tap('#continue')
 await page.waitForFunction(id=>document.querySelector('#matchStatus').textContent.includes('Watching '+id),ally)
 assert.ok(await page.isHidden('#trigger'))
 // The ping button is hidden. Its keyboard equivalent must be inert too.
 await page.keyboard.press('p')
 // Disconnect only the client. The hub and other members continue at 20 Hz.
 await page.context().setOffline(true)
 await page.waitForSelector('#roomError[data-offline]',{state:'attached',timeout:5000})
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Reconnecting'),null,{timeout:5000})
 await page.screenshot({path:'/tmp/connection'+gpu+'.jpg'})
 room.game.people.get(ally).hurt(12)
 rooms.advance()
 const hp=room.game.report(ally).me.hp
 assert.ok(hp>0&&hp<100)
 await page.context().setOffline(false)
 await page.waitForFunction(({ally,hp})=>{
   const text=document.querySelector('#matchStatus').textContent
   return text.includes('Watching '+ally+' · '+hp+' HP')&&!text.includes('Reconnecting')
 },{ally,hp},{timeout:8000})
 assert.ok(await page.isHidden('#trigger'))
 assert.equal(pings,0,'spectator tried to mark the map')
 console.log('Reconnected to',ally,hp)
 await pause()
 // This one-use message is in an older snapshot than the squad result.
 rooms.request({op:'text',key:guests[0],body:'See you next round'})
 const deliverChat=await delayPoll()
 defeat(ally)
 assert.equal(room.game.state.winner,null)
 // The place is the squads still standing plus this one: bots elsewhere on
 // the map may already have finished a fight of their own.
 const standing=new Set(room.game.state.players.filter(p=>p.hp>0).map(p=>p.team)).size
 const lost='Eliminated · #'+(standing+1)+' of 10 squads'
 assert.ok(standing>=7&&standing<=9,lost)
 await headline(lost)
 await deliverChat()
 await page.waitForFunction(()=>document.querySelector('#log').textContent.includes('See you next round'),null,{timeout:5000})
 assert.equal(await page.locator('#log div').count(),1)
 assert.ok(await page.isHidden('#continue'))
 await page.screenshot({path:(process.env.OUT||'/tmp')+'/squad-result'+gpu+'.png'})
 // Neither subsequent polls nor the global result may reopen a lost squad.
 const start=polls,deadline=Date.now()+5000
 while(polls<start+3&&Date.now()<deadline)await page.waitForTimeout(80)
 assert.ok(polls>=start+3)
 assert.ok(await page.isHidden('#continue'))
 assert.ok(await page.isHidden('#launch'))
 defeat(rival)
 defeat(other)
 await page.waitForSelector('#launch:visible')
 await headline(lost)
 // Use two complete human squads for a short, deterministic winning round.
 count=4
 await launch()
 await pause()
 assert.equal(await page.textContent('#continue'),'Return to battle')
 defeat(other)
 defeat(rival)
 assert.equal(room.game.state.winner,0)
 await headline('Victory · Last squad in Downtown')
 assert.ok(await page.isHidden('#continue'))
 await launch()
 await pause()
 assert.equal(await page.textContent('#continue'),'Return to battle')
 // A late response from before Leave must never send us back into battle.
 const deliver=await delayPoll()
 await page.click('#leaveRoom')
 await page.waitForSelector('#createOptions:visible')
 await deliver()
 await page.waitForTimeout(350)
 assert.ok(await page.isVisible('#createOptions'))
 assert.ok(await page.isHidden('#trigger'))
 assert.deepEqual(errors,[])
 console.log('Paused knockout, spectate, placement, victory, rematch and exit passed',gpu)
}finally{
 clearInterval(timer)
 server.close();server.closeAllConnections()
 for(const r of rooms.rooms.values())r.game?.close()
 await browser.close()
}
