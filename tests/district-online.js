// Two real browsers join one online district match through the room server.
import {chromium} from 'playwright'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {local} from '../server/local.js'
import {placeOf} from '../src/region.js'
const server=local(0);await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/',out=process.env.OUT||tmpdir()
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const errors=[]
const bailButton=process.env.BAIL_BUTTON==='1'
const [host,guest]=(process.env.AREAS||'9,20').split(',').map(Number),total=host>=100?40:20
async function open(area){
 // Separate contexts keep session storage and focus apart.
 const page=await (await browser.newContext({viewport:{width:480,height:300}})).newPage()
 // Record transport failures without logging session tokens or player data.
 let lastFailure
 page.on('response',async r=>{
   if(!r.url().endsWith('/match')||r.ok())return
   const status=r.status()
   if(status!==lastFailure)console.log('HTTP failure',area,status)
   lastFailure=status
 })
 if(process.env.BRL_TRACE==='1'){
   page.on('requestfailed',r=>{if(r.url().endsWith('/match'))console.log(area,r.failure()?.errorText)})
   page.on('console',m=>{if(m.text().startsWith('Room trace'))console.log(area,m.text())})
   await page.addInitScript(()=>{
     const fetch=window.fetch
     let previous=''
     window.fetch=async(...args)=>{
       const res=await fetch(...args)
       if(args[0]==='/match'){
         const {op}=JSON.parse(args[1].body)
         const data=await res.clone().json()
         const change=[op,!!data.code,!!data.duty,!!data.loading,data.error].join('/')
         if(previous!==change)console.log('Room trace',Math.round(performance.now()),change,data.tick)
         previous=change
       }
       return res
     }
   })
 }
 page.on('pageerror',e=>errors.push(e.stack))
 page.on('console',m=>{if(m.type()==='error'&&!/400/.test(m.text()))errors.push(m.text())})
 // Touch mode leaves the cursor free to use HUD buttons. Desktop mode takes pointer lock.
 await page.addInitScript(mode=>localStorage.setItem('brl.preferences.1',JSON.stringify({mode,period:'Noon',quality:'Low',shadows:'Off'})),bailButton?'Touch':'Auto')
 await page.goto(base+(area>=100&&area<200?'Lebanon-South.html':'Lebanon-Training.html')+'?area='+area);await page.waitForSelector('#online:visible',{timeout:60000});await page.click('#online')
 return page
}
const status=(p,re,timeout=90000)=>p.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),re.source,{timeout,polling:200})
try{
 // The guest starts on another town. The invite must bring them to the right one.
 const [a,b]=await Promise.all([open(host),open(guest)])
 await a.selectOption('#squad','2')
 // Keep the clients alive long enough to check room behavior on software renderers.
 await a.selectOption('#skill','Easy');await a.click('#private')
 await a.waitForSelector('#members:visible')
 const code=(await a.textContent('#roomCode')).split(' ').at(-1)
 assert.ok((await a.textContent('#roomCode')).startsWith(placeOf(host).name))
 // Optional one-shot fault on the destination page, after the join succeeded.
 if(process.env.DROP_RESUME==='1')await b.addInitScript(()=>{
   const request=window.fetch
   window.fetch=(url,opts)=>{
     if(url==='/match'&&JSON.parse(opts.body).op==='poll'){
       window.fetch=request
       window.droppedResume=true
       return Promise.reject(new DOMException('test interruption','TimeoutError'))
     }
     return request(url,opts)
   }
 })
 await b.fill('#invite',code);await b.click('#join')
 await b.waitForURL(new RegExp('area='+host+'$'),{timeout:20000})
 await b.waitForSelector('#members:visible',{timeout:60000})
 if(process.env.DROP_RESUME==='1')assert.ok(await b.evaluate(()=>window.droppedResume))
 assert.ok((await b.textContent('#roomCode')).endsWith(code))
 await a.check('#pingOpt');await b.check('#pingOpt')
 await a.click('#launch')
 await Promise.all([a,b].map(p=>p.waitForSelector('#bail:visible',{timeout:90000})))
 await a.screenshot({path:out+'/online-transport.jpg'})
 if(bailButton)await a.click('#bail')
 else await a.keyboard.press('Space')
 // Guest stays aboard until the shared deadline.
 await Promise.all([a,b].map(p=>status(p,new RegExp(total+' alive[^]*(Free fall|Parachute)[^]*P\\d+ 100'))))
 await a.screenshot({path:out+'/online-fall.jpg'})
 await Promise.all([a,b].map(p=>status(p,/Ring clos/,120000)))
 // The guest sees the host move and shoot.
 await a.keyboard.press('j')
 await a.waitForFunction(()=>/^(2[0-3]) \//.test(document.querySelector('#rounds').textContent),null,{timeout:30000})
 // Arm before the keypress. Damage can replace the ping text before
 // Playwright returns control to the test driver on a busy renderer.
 await b.evaluate(()=>{
   const message=document.querySelector('#message')
   const observer=new MutationObserver(()=>{
     if(/marked a spot/.test(message.textContent)){
       window.receivedSpot=message.textContent
       observer.disconnect()
     }
   })
   observer.observe(message,{childList:true,subtree:true,characterData:true})
 })
 await a.keyboard.press('p')
 await b.waitForFunction(()=>!!window.receivedSpot,null,{timeout:10000,polling:50})
 console.log('Guest saw',await b.evaluate(()=>window.receivedSpot))
 await b.screenshot({path:out+'/online-land'+host+'.jpg'})
 // A quick call goes through the room server to the squad mate.
 await b.evaluate(()=>{
   const message=document.querySelector('#message')
   const observer=new MutationObserver(()=>{
     if(/Follow me/.test(message.textContent)){
       window.receivedCall=message.textContent
       observer.disconnect()
     }
   })
   observer.observe(message,{childList:true,subtree:true,characterData:true})
 })
 await a.keyboard.press('7')
 await b.waitForFunction(()=>!!window.receivedCall,null,{timeout:10000,polling:50})
 assert.equal(await b.evaluate(()=>window.receivedCall),'P1 · Follow me')
 console.log('Guest saw',await b.evaluate(()=>window.receivedCall))
 // The squad marker set on the big map reaches the squad mate: a message, and
 // pink on their radar until it is taken away again.
 await b.evaluate(()=>{
   const message=document.querySelector('#message')
   window.markerNews=[]
   new MutationObserver(()=>{
     if(/squad marker/.test(message.textContent)&&window.markerNews.at(-1)!==message.textContent)window.markerNews.push(message.textContent)
   }).observe(message,{childList:true,subtree:true,characterData:true})
   const proto=CanvasRenderingContext2D.prototype,fill=proto.fill
   proto.fill=function(...args){
     if(this.canvas.id==='radar')window.pinned=this.fillStyle==='#ff62d2'||window.pinned
     return fill.apply(this,args)
   }
 })
 // The room takes one ping a second from each person.
 await a.waitForTimeout(1100)
 await a.keyboard.press('m')
 await a.waitForSelector('#bigMap:not([hidden])')
 await a.keyboard.press('Enter')
 assert.match(await a.textContent('#bigMapNote'),/^Marker set/)
 await b.waitForFunction(()=>window.markerNews[0]==='P1 set the squad marker'&&window.pinned===true,null,{timeout:10000,polling:50})
 await b.screenshot({path:out+'/online-marker.jpg'})
 await a.keyboard.press('Enter')
 assert.equal(await a.textContent('#bigMapNote'),'Marker removed')
 await b.waitForFunction(()=>window.markerNews[1]==='P1 removed the squad marker',null,{timeout:10000,polling:50})
 await a.keyboard.press('m')
 assert.equal(await a.isHidden('#bigMap'),true)
 console.log('Guest saw',await b.evaluate(()=>window.markerNews.join(', then ')))
 // Pausing leaves the match running and lets the player return.
 await b.keyboard.press('Escape')
 await b.waitForSelector('#continue:visible');assert.equal(await b.textContent('#headline'),'Match continues')
 await b.screenshot({path:out+'/online-pause.jpg'})
 await b.click('#continue');await status(b,/alive/)
 // Leaving hands the place to a bot. The other player carries on.
 await b.keyboard.press('Escape');await b.click('#leaveRoom')
 await b.waitForSelector('#createOptions:visible')
 await a.waitForTimeout(1500);assert.ok(await a.isVisible('#hud'))
 if(process.env.FULL==='1'){
   await a.waitForSelector('#lobby:visible',{timeout:500000})
   console.log(await a.textContent('#headline'));assert.match(await a.textContent('#headline'),/Victory|#\d+ of 10 squads/)
   await a.screenshot({path:out+'/online-result.jpg'})
   await a.waitForSelector('#launch:visible',{timeout:400000});await a.click('#launch');await status(a,new RegExp(total+' alive'))
 }
 assert.deepEqual(errors,[])
 console.log('Online district match passed: invite to another town, squad drop, shot, ping, quick call, squad marker, pause, leave')
}catch(e){console.log(errors);for(const [i,c] of browser.contexts().entries()){
 const p=c.pages()[0]
 console.log(await p.evaluate(()=>['roomError','matchStatus','headline'].map(id=>document.getElementById(id)?.textContent)))
 await p.screenshot({path:out+'/online-fail'+i+'.jpg'})}throw e}
finally{await browser.close();server.close();server.closeAllConnections()}
