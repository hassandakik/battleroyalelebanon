// The lobby's server list in a real local browser, against the local room
// server only: browse, refresh, join by keyboard and by touch, the host's
// opt-in, and no list at all on a page that is not a room server's.
// Software Chromium at desktop and phone sizes is not hardware.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {local} from '../server/local.js'
let host,browser
const shots=process.env.SHOTS
try{
 host=local();await once(host,'listening')
 const root='http://127.0.0.1:'+host.address().port+'/'
 async function post(data){
   const r=await fetch(root+'match',{method:'POST',headers:{'Content-Type':'application/json',Origin:root.slice(0,-1)},body:JSON.stringify(data)})
   const v=await r.json()
   if(!r.ok)throw Error(v.error)
   return v
 }
 // Room members kept alive from here, the way an open game page would.
 const held=new Set()
 async function person(){const {key,id}=await post({op:'hello'});held.add(key);return Object.assign((op,data={})=>post({key,op,...data}),{id,key})}
 const keep=setInterval(()=>{for(const key of held)post({key,op:'poll'}).catch(()=>{})},5000)
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 const errors=[]
 async function open(viewport,prepare){
   const page=await browser.newPage({viewport,hasTouch:viewport.width<1000,reducedMotion:'reduce'})
   page.on('pageerror',e=>errors.push(e.message))
   page.requests=[];page.on('request',r=>page.requests.push(r.url()))
   await prepare?.(page)
   await page.goto(root)
   return page
 }
 const desktop={width:1280,height:800},phone={width:390,height:844}
 // An empty server: the card is there and says so, without asking for a session.
 const first=await open(desktop)
 await first.waitForSelector('#serverList')
 await first.getByText('Nobody is in a room right now.',{exact:false}).waitFor()
 assert.equal(await first.locator('#listRows li').count(),0)
 assert.ok(first.requests.every(u=>new URL(u).origin===new URL(root).origin),'Only this server is contacted')
 // One invite room (never listed), one listed room and one open queue.
 const hidden=await person(),lister=await person(),waiter=await person()
 const secret=await hidden('create',{mode:'District',size:2,cap:16,area:2,skill:1,transport:true})
 const shown=await lister('create',{mode:'District',size:2,cap:16,area:6,skill:1,transport:true})
 await lister('listing',{listed:true})
 await waiter('queue',{mode:'Control',size:2,cap:10})
 // Keyboard: focus Refresh and press Enter.
 await first.focus('#listRefresh');await first.keyboard.press('Enter')
 await first.waitForFunction(()=>document.querySelectorAll('#listRows li').length===2)
 const text=await first.textContent('#listRows')
 assert.match(text,/Jounieh · Battle royale · Duo · 1 of 16 people · Open room/)
 assert.match(text,/Beirut rooftops · Control · Duo · 1 of 10 people · Waiting in queue/)
 assert.ok(!text.includes(secret.code)&&!text.includes(shown.code)&&!text.includes(lister.id)&&!/P\d/.test(text))
 assert.equal(await first.locator('#listRows button:enabled').count(),2)
 assert.equal(await first.evaluate(()=>document.documentElement.scrollWidth),desktop.width)
 if(shots)await first.screenshot({path:shots+'/list-desktop.png',fullPage:true})
 // Keyboard: Tab from Refresh reaches the first Join; Enter takes it.
 await first.focus('#listRefresh');await first.keyboard.press('Tab')
 const label=await first.evaluate(()=>document.activeElement.getAttribute('aria-label'))
 assert.match(label,/^Join .* · Open room/)
 await first.keyboard.press('Enter')
 await first.waitForSelector('#members:visible',{timeout:120000})
 assert.match(await first.textContent('#roomCode'),new RegExp('Jounieh · Invite '+shown.code))
 assert.equal(await first.locator('#listRow').isVisible(),false,'Only the host sees the listing choice')
 assert.equal((await lister('poll',{roster:true})).roster.length,2)
 assert.equal(await first.evaluate(()=>sessionStorage.getItem('brl.enter.1')),null)
 await first.click('#leaveRoom');await first.waitForSelector('#queue:visible')
 await first.close()
 // Phone width, touch: the same list, and a tap joins the queue.
 const touch=await open(phone)
 await touch.waitForFunction(()=>document.querySelectorAll('#listRows li').length===2,null,{timeout:20000})
 assert.equal(await touch.evaluate(()=>document.documentElement.scrollWidth),phone.width)
 const sizes=await touch.locator('#serverList button').evaluateAll(list=>list.map(b=>b.getBoundingClientRect().height))
 assert.ok(sizes.every(h=>h>=44),'Touch targets: '+sizes)
 if(shots)await touch.screenshot({path:shots+'/list-phone.png',fullPage:true})
 await touch.getByRole('button',{name:/^Join Beirut rooftops · Control/}).tap()
 await touch.waitForSelector('#members:visible',{timeout:120000})
 assert.match(await touch.textContent('#roomCode'),/Control · Public queue/)
 assert.equal((await waiter('poll',{roster:true})).roster.length,2)
 await touch.click('#leaveRoom');await touch.waitForSelector('#queue:visible')
 // Leaving the lobby another way never carries an old choice along.
 await touch.goto(root);await touch.waitForFunction(()=>document.querySelectorAll('#listRows li').length===2,null,{timeout:20000})
 await touch.evaluate(()=>sessionStorage.setItem('brl.enter.1','{"kind":"queue","mode":"Control","size":2,"cap":10}'))
 await touch.selectOption('#gameMode','Control');await touch.click('#matchmaking')
 await touch.waitForSelector('#queue:visible',{timeout:120000})
 assert.equal(await touch.locator('#members').isVisible(),false)
 // The host's own switch, in the room panel of the game page.
 await touch.click('#private');await touch.waitForSelector('#listRow:visible')
 assert.equal(await touch.isChecked('#listRoom'),false)
 const watcher=await person()
 const before=(await watcher('list')).rooms.length
 await touch.check('#listRoom')
 await touch.waitForTimeout(1500)
 const after=(await watcher('list')).rooms
 assert.equal(after.length,before+1)
 assert.equal(await touch.isChecked('#listRoom'),true)
 await touch.uncheck('#listRoom');await touch.waitForTimeout(1500)
 assert.equal((await watcher('list')).rooms.length,before)
 await touch.click('#leaveRoom');await touch.close()
 // A full room and a running match are shown but cannot be entered.
 const a=await person(),b=await person(),cfg={mode:'Royale',size:1,cap:8}
 await a('queue',cfg);await b('queue',cfg);await a('start')
 const busy=await open(desktop)
 await busy.waitForFunction(()=>[...document.querySelectorAll('#listRows li')].some(li=>li.textContent.includes('Match running')),null,{timeout:20000})
 const row=busy.locator('#listRows li',{hasText:'Match running'})
 assert.equal(await row.locator('button').isDisabled(),true)
 assert.equal(await row.locator('button').textContent(),'In progress')
 await busy.close()
 // Not a room server's page: the same lobby with its rooms mark left off
 // never asks for the extras, whatever answers at /lobby-status.
 const plain=await open(phone,page=>page.route(root,async route=>{
   const reply=await route.fetch()
   await route.fulfill({response:reply,body:(await reply.text()).replace('name="rooms" content="on"','name="rooms" content="off"')})
 }))
 await plain.waitForSelector('#matchmaking:enabled')
 await plain.waitForTimeout(1500)
 assert.equal(await plain.locator('#serverList').count(),0)
 assert.ok(plain.requests.every(u=>!u.includes('lobby-online')))
 await plain.close()
 // No room server at all, as on the hosted static site.
 const offline=await open(phone,page=>page.route('**/lobby-status',route=>route.abort()))
 await offline.getByText('Solo and squads with bots',{exact:true}).waitFor()
 await offline.waitForTimeout(1000)
 assert.equal(await offline.locator('#serverList').count(),0)
 assert.ok(offline.requests.every(u=>!u.includes('lobby-online')))
 assert.equal(await offline.locator('#matchmaking').isDisabled(),true)
 await offline.close()
 clearInterval(keep)
 assert.deepEqual(errors,[])
 console.log('Server list: empty state, refresh and join by keyboard, join by touch at phone width, host listing switch, stale choice dropped, running match closed, absent without a room server')
}finally{await browser?.close();host?.close();host?.closeAllConnections()}
