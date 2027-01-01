// Packaged Rooftops page: carry the charge with a scripted controller, plant
// with the touch button and the keyboard, then play the match to a result.
// With --rooms two browsers share one server-run Sabotage round instead.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {local} from '../server/local.js'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const errors=[]
const shot=(page,name)=>process.env.OUT&&page.screenshot({path:process.env.OUT+'/sabotage-'+name+'.png'})
const status=(page,pattern,timeout=120000)=>page.waitForFunction(source=>new RegExp(source).test(document.querySelector('#roundStatus').textContent),pattern.source,{timeout})
async function open(url,touch){
 const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:touch})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(mode=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',mode})),touch?'Touch':'Keyboard')
 return page
}
let host
try{
 if(process.argv.includes('--rooms')){
   host=local()
   await once(host,'listening')
   const url='http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html'
   const a=await open(url,false),b=await open(url,true)
   for(const page of [a,b]){await page.goto(url);await page.click('#battle')}
   await a.selectOption('#format','Sabotage')
   assert.equal(await a.isVisible('#joinLive'),false,'elimination rounds have no live seat')
   await a.click('#private')
   await a.waitForSelector('#roomCode')
   assert.match(await a.innerText('#roomCode'),/^Sabotage · Invite /)
   await b.fill('#invite',(await a.innerText('#roomCode')).split(' ').at(-1));await b.click('#join')
   await a.waitForFunction(()=>document.querySelector('#who').textContent.includes('2 connected'))
   for(const page of [a,b])await page.evaluate(()=>{
     window.roundResults=[]
     const status=document.querySelector('#roundStatus')
     new MutationObserver(()=>{
       if(status.textContent.includes('Round lost')||status.textContent.includes('Round won'))window.roundResults.push(status.textContent)
     }).observe(status,{childList:true,characterData:true,subtree:true})
   })
   await a.click('#launch')
   await Promise.all([a,b].map(page=>page.waitForSelector('#combatHUD')))
   await status(a,/^Attack 0 – 0 · Round 1\nPlant at A or B · \d+s$/)
   await status(b,/^Defend 0 – 0 · Round 1\nDefend A and B · \d+s$/)
   assert.equal(await b.isVisible('#arenaUse'),false)
   await Promise.all([shot(a,'room-attack'),shot(b,'room-defend')])
   // Nobody plants: the server's round timer gives the defenders the round
   // and starts the next one for both browsers.
   const result=(page,pattern)=>page.waitForFunction(source=>window.roundResults.some(text=>new RegExp(source).test(text)),pattern.source,{timeout:120000})
   await Promise.all([result(a,/^Attack 0 – 1 · Round 1\nRound lost · time ran out$/),result(b,/^Defend 1 – 0 · Round 1\nRound won · time ran out$/)])
   await Promise.all([status(a,/^Attack 0 – 1 · Round 2\n/),status(b,/^Defend 1 – 0 · Round 2\n/)])
   for(const page of [b,a]){await page.click('#roundPause');await page.click('#leaveRoom');await page.waitForSelector('#createOptions')}
   console.log('Sabotage rooms: two browsers, opposite sides, server round timer, result and next round passed',browser.version())
 }else{
   const page=await open(null,true)
   // A standard controller that follows a fixed route, one step per input
   // poll: west to the lane beside site A, north into the site, firing on
   // the way. It does not hold Use. The real touch and key presses do.
   await page.addInitScript(()=>{
     // The controller must initialize at neutral before the route starts.
     window.padPolls=-1
     const button=pressed=>({pressed,value:+pressed})
     navigator.getGamepads=()=>{
       const t=window.padPolls++
       return [{connected:true,mapping:'standard',axes:[t>=0&&t<29?-1:0,t>=29&&t<118?-1:0,0,0],buttons:Array.from({length:17},(_,i)=>button(i===7&&t>=0&&t<111))}]
     }
   })
   await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
   await page.waitForSelector('#start:enabled')
   await page.click('#battle')
   await page.selectOption('#format','Sabotage');await page.selectOption('#skill','Easy')
   assert.match(await page.innerText('#practiceStats'),/^Sabotage · 0 played/)
   assert.match(await page.innerText('#rules'),/hold E \/ Plant \/ controller A/)
   await page.evaluate(()=>{
     window.lines=[];window.feeds=[];window.widest=0
     const watch=(id,list)=>new MutationObserver(()=>{
       const rows=document.getElementById(id).textContent.split('\n'),text=rows.at(-1).replace(/\d+/g,'#')
       if(id==='roundStatus')window.widest=Math.max(window.widest,...rows.map(row=>row.length))
       if(text&&list.at(-1)!==text)list.push(text)
     }).observe(document.getElementById(id),{childList:true,characterData:true,subtree:true})
     watch('roundStatus',window.lines);watch('feed',window.feeds)
   })
   await page.click('#solo')
   await status(page,/^Attack 0 – 0 · Round 1\nPlant at A or B · \d+s$/)
   assert.equal(await page.isVisible('#arenaUse'),false)
   await shot(page,'carry')
   // Inside site A the Plant button and its prompt appear.
   const use=page.locator('#arenaUse')
   await use.waitFor({state:'visible',timeout:120000})
   assert.equal(await use.innerText(),'Plant')
   await status(page,/\nHold Plant · \d+s$/)
   assert.ok(await page.evaluate(()=>window.padPolls)>=111)
   const box=await use.boundingBox(),session=await page.context().newCDPSession(page)
   const touch=(type,...touchPoints)=>session.send('Input.dispatchTouchEvent',{type,touchPoints})
   // Freeze the first displayed planting frame so screenshot latency cannot
   // complete the three-second hold before the test releases its finger.
   await page.evaluate(()=>{
     const request=window.requestAnimationFrame.bind(window)
     let paused
     window.requestAnimationFrame=callback=>request(now=>{
       if(window.resumePlantFrame&&document.querySelector('#roundStatus').textContent.includes('\nPlanting '))paused=callback
       else callback(now)
     })
     window.resumePlantFrame=()=>{
       window.requestAnimationFrame=request
       delete window.resumePlantFrame
       if(paused)request(paused)
     }
   })
   await touch('touchStart',{x:box.x+box.width/2,y:box.y+box.height/2,id:4})
   await status(page,/\nPlanting \d+% · \d+s$/)
   await shot(page,'planting')
   // Letting go loses the progress. Holding E plants.
   await touch('touchEnd')
   await page.evaluate(()=>window.resumePlantFrame())
   await status(page,/\nHold Plant · \d+s$/)
   await page.keyboard.down('e')
   await status(page,/\nPlanting \d+% · \d+s$/)
   await status(page,/\n.* · Fuse \d+s$/)
   await page.keyboard.up('e')
   await page.waitForFunction(()=>window.feeds.includes('You planted at A'))
   assert.equal(await use.isVisible(),false)
   await status(page,/^Attack 0 – 0 · Round 1\nGuard site A · Fuse \d+s$/)
   await shot(page,'planted')
   // Run the rest of the bot match at the catch-up limit.
   await page.evaluate(()=>{
     const request=requestAnimationFrame.bind(window)
     let time=performance.now()
     window.requestAnimationFrame=callback=>request(now=>{
       if(document.getElementById('panel').hidden){time=Math.max(time+250,now);callback(time)}
       else callback(now)
     })
   })
   await page.waitForFunction(()=>window.lines.some(text=>/^Round (won|lost) · /.test(text)),null,{timeout:300000})
   await status(page,/ · Round 2\n/,300000)
   await shot(page,'round2')
   await page.waitForFunction(()=>/Victory|Defeat/.test(document.querySelector('#headline').textContent),null,{timeout:900000})
   const headline=await page.innerText('#headline'),lines=await page.evaluate(()=>window.lines)
   assert.match(headline,/^(Victory 4 – [0-3]|Defeat [0-3] – 4) · \d+ kills?$/)
   await page.waitForFunction(()=>/^Sabotage · 1 played/.test(document.querySelector('#practiceStats').textContent))
   assert.match(await page.textContent('#recent'),/^Sabotage · (Win|Loss) · /)
   const results=lines.filter(text=>/^Round (won|lost) · /.test(text))
   assert.ok(results.length>=3&&results.length<=6,'a first-to-four match shows three to six results before the last one')
   assert.ok(lines.some(text=>/^Defend A and B/.test(text)),'the sides swap after three rounds')
   const widest=await page.evaluate(()=>window.widest)
   assert.ok(widest>20&&widest<=27,'status lines stay within the narrow-phone width: '+widest)
   await shot(page,'result')
   console.log('Sabotage browser: controller route, touch and keyboard plant, fuse, rounds and result passed',browser.version(),headline,[...new Set(results)])
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();host?.close();host?.closeAllConnections()}
