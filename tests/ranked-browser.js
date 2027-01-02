// Ranked play in a real local browser against the local room server: the
// lobby's rank card, the ranked queue, a rated match on a real district
// thread, the result of leaving it, and the leaderboard. Two more signed-in
// people are plain HTTP clients with their own device keys.
// Software Chromium is not hardware, and one short match is not a season.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {generateKeyPairSync,sign} from 'node:crypto'
import {local} from '../server/local.js'
import {RATING_START,BOT_RATING,RATED_MIN_SQUADS,change,tier} from '../server/rating.js'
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
 const held=new Set()
 async function person(){
   const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'})
   const pub=publicKey.export({type:'spki',format:'der'}).subarray(-65).toString('hex')
   const {key}=await post({op:'hello'}),act=(op,data={})=>post({key,op,...data})
   const {nonce}=await act('challenge')
   act.account=(await act('identify',{pub,proof:sign('sha256',Buffer.from(nonce),{key:privateKey,dsaEncoding:'ieee-p1363'}).toString('hex')})).self.id
   held.add(act);return act
 }
 const keep=setInterval(()=>{for(const act of held)act('poll').catch(()=>{})},2000)
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 const errors=[]
 const page=await (await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce'})).newPage()
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Auto',period:'Noon',quality:'Low',shadows:'Off'})))
 await page.goto(root)
 // A guest sees the card and cannot queue.
 await page.waitForSelector('#rankCard')
 assert.equal(await page.textContent('#rankName'),'Sign in to play ranked')
 assert.equal(await page.isDisabled('#rankFind'),true)
 await page.click('#signIn');await page.waitForSelector('#missions li:visible')
 await page.waitForFunction(()=>document.querySelector('#rankName').textContent.startsWith('Unplaced'))
 assert.equal(await page.textContent('#rankName'),'Unplaced · starts at '+RATING_START)
 assert.match(await page.textContent('#rankDetail'),/Play a ranked match to be placed · Season 1 ends \d{4}-\d\d-\d\d UTC/)
 const name=await page.textContent('#accountName')
 // Ranked is battle royale on a map: the rooftops are refused here, by the page.
 await page.click('[data-scope="arena"]');await page.click('#rankFind')
 assert.match(await page.textContent('#rankNote'),/Choose a District/)
 await page.locator('#rankBoard summary').click()
 await page.getByText('Nobody has finished a ranked match this season.',{exact:false}).waitFor()
 if(shots)await page.screenshot({path:shots+'/rank-unplaced.png',fullPage:true})
 // Keyboard: choose a district, focus the button and press Enter.
 await page.click('[data-scope="district"]')
 await page.focus('#rankFind');await page.keyboard.press('Enter')
 await page.waitForSelector('#members:visible',{timeout:120000})
 assert.equal(await page.textContent('#roomCode'),'Downtown · Ranked queue')
 await page.waitForFunction(n=>document.querySelector('#queueWait').textContent==='Waiting for '+n+' more players',RATED_MIN_SQUADS-1)
 assert.equal(await page.isVisible('#rankNote'),false)
 // Two more signed-in people arrive; the server launches a rated match.
 const cfg={mode:'District',size:1,cap:16,area:0,skill:1,transport:true,ladder:true}
 const b=await person(),c=await person()
 const joined=await b('queue',cfg);await c('queue',cfg)
 assert.equal(joined.ladder,true)
 await page.waitForSelector('#bail:visible',{timeout:180000})
 const live=await b('poll')
 assert.equal(live.rated,true);assert.equal(live.rank,undefined)
 // The room panel says what leaving means.
 await page.keyboard.press('Escape')
 await page.waitForSelector('#continue:visible')
 await page.waitForSelector('#rankNote:visible')
 assert.equal(await page.textContent('#rankNote'),'Ranked match · leaving counts as your squad going out')
 if(shots)await page.screenshot({path:shots+'/rank-room.png'})
 // Leaving a running rated match: the squad counts as the next one out.
 assert.ok((await b('poll',{roster:true})).duty.teams>15,'Most squads are still alive')
 await page.click('#leaveRoom')
 await page.waitForSelector('#createOptions:visible')
 const field=(2*RATING_START+17*BOT_RATING)/19
 const worst=change({games:0,own:RATING_START,field,place:20,squads:20,kills:0})
 await page.locator('#accounts summary').first().click()
 await page.waitForSelector('#rankLine:visible')
 const line=await page.textContent('#rankLine'),now=+line.match(/· (\d+) · 1 played$/)[1]
 assert.ok(now>=RATING_START+worst&&now<RATING_START,line)
 assert.equal(line,'Ranked · '+tier(now)+' · '+now+' · 1 played')
 if(shots)await page.screenshot({path:shots+'/rank-after-leave.png'})
 // The other two are still in their match and have no result yet.
 assert.equal((await c('poll')).rank,undefined)
 // Back in the lobby: the standing, the last change and the leaderboard.
 // The lobby signs in again by itself while, with people on the server, its
 // server list asks for rows. Holding the greeting back makes both requests
 // wait on it: they must share one session, or the sign-in would be finished
 // on a session that never saw its challenge.
 let greetings=0
 await page.route('**/match',async route=>{
   if(JSON.parse(route.request().postData()||'{}').op!=='hello')return route.continue()
   greetings++
   await new Promise(done=>setTimeout(done,1500))
   await route.continue()
 })
 await page.goto(root)
 await page.waitForFunction(()=>!document.querySelector('#signOut').hidden||!document.querySelector('#signIn').disabled,null,{timeout:30000})
 assert.equal(greetings,1,'one session for the lobby and its extras')
 await page.unroute('**/match')
 // On a busy machine the sign-in request itself can time out, which leaves
 // the lobby signed out as it always did. Anything else is a fault.
 if(await page.isVisible('#signIn')){
   const why=await page.textContent('#profileMessage')
   assert.notEqual(why,'Challenge expired')
   console.log('Lobby sign-in repeated after',why);await page.click('#signIn')
 }
 await page.waitForFunction(()=>/ · \d+$/.test(document.querySelector('#rankName').textContent),null,{timeout:30000}).catch(async e=>{
   console.log(await page.evaluate(()=>['rankName','rankDetail','accountName','profileMessage','presence'].map(id=>document.getElementById(id)?.textContent)));throw e})
 assert.equal(await page.textContent('#rankName'),tier(now)+' · '+now)
 assert.match(await page.textContent('#rankDetail'),new RegExp('^1 ranked match · last match −'+(RATING_START-now)+' · season best '+RATING_START+' · Season 1 ends'))
 await page.locator('#rankBoard summary').click()
 await page.waitForFunction(()=>document.querySelectorAll('#rankTop li').length===1)
 assert.equal(await page.textContent('#rankTop li'),name.split(' · ')[0]+' · '+now+' · '+tier(now)+' · 1 match')
 assert.equal(await page.textContent('#rankSelf'),'Your place: 1 · '+name.split(' · ')[0])
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),1280)
 if(shots)await page.screenshot({path:shots+'/rank-desktop.png',fullPage:true})
 // The ranked queue is in the server list for others, marked as such.
 await b('leave');await c('leave')
 const d=await person();await d('queue',cfg)
 await page.click('#listRefresh')
 await page.getByText(/Downtown · Ranked battle royale · Solo · 1 of 16 people · Waiting in queue/).waitFor({timeout:20000})
 // Phone width, touch: the card fits and the leaderboard opens with a tap.
 const phone=await (await browser.newContext({viewport:{width:390,height:844},hasTouch:true,reducedMotion:'reduce'})).newPage()
 phone.on('pageerror',e=>errors.push(e.message))
 await phone.goto(root);await phone.waitForSelector('#rankCard')
 await phone.locator('#rankBoard summary').tap()
 await phone.waitForFunction(()=>document.querySelectorAll('#rankTop li').length===3,null,{timeout:20000})
 assert.equal(await phone.textContent('#rankSelf'),'Sign in to see your own place.')
 assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),390)
 assert.ok((await phone.locator('#rankFind').boundingBox()).height>=44)
 const rows=await phone.locator('#rankTop li').allTextContents()
 assert.ok(rows.every(r=>/^Cedar \d+ · \d+ · \w+ · 1 match$/.test(r)),rows.join(' / '))
 if(shots)await phone.screenshot({path:shots+'/rank-phone.png',fullPage:true})
 clearInterval(keep)
 assert.deepEqual(errors,[])
 console.log('Ranked play: guest card, device sign-in, ranked queue by keyboard, rated match on a district thread, leaving scored as next out ('+(now-RATING_START)+'), lobby standing, leaderboard at desktop and phone width')
}finally{await browser?.close();host?.close();host?.closeAllConnections()}
