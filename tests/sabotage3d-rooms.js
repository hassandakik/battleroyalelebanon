// Two real browsers play Sabotage 3D in one room through the local room server:
// the host opens the room, the guest walks in by invite, both stand on one team,
// one buys, a round ends with the same score for both, and both are back for
// the next round.
import {chromium} from 'playwright'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {local} from '../server/local.js'
import {placeOf} from '../src/region.js'
const server=local(0);await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/',out=process.env.OUT||tmpdir(),area=+(process.env.AREA||9)
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const errors=[]
async function open(plant){
 const page=await (await browser.newContext({viewport:{width:480,height:300}})).newPage()
 page.on('pageerror',e=>errors.push(e.stack))
 page.on('console',m=>{if(m.type()==='error'&&!/400/.test(m.text()))errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Auto',period:'Noon',quality:'Low',shadows:'Off'})))
 await page.goto(base+'Lebanon-Training.html?area='+area);await page.waitForSelector('#online:visible',{timeout:60000})
 if(plant)await page.selectOption('#royaleMode','Sabotage3D')
 await page.click('#online')
 return page
}
const status=(p,re,timeout=90000)=>p.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),re.source,{timeout,polling:200})
const text=(p,id)=>p.textContent(id)
try{
 // Only the host chose the mode. The guest's page learns it from the room.
 const [a,b]=await Promise.all([open(true),open(false)])
 assert.equal(await text(a,'#headline'),'Sabotage 3D rooms · '+placeOf(area).name)
 assert.equal(await a.isDisabled('#squad'),true)
 await a.selectOption('#skill','Easy');await a.click('#private')
 await a.waitForSelector('#members:visible')
 assert.match(await text(a,'#roomCode'),new RegExp('^'+placeOf(area).name+' · Sabotage 3D · Invite '))
 const code=(await text(a,'#roomCode')).split(' ').at(-1)
 await b.fill('#invite',code);await b.click('#join')
 await b.waitForSelector('#members:visible',{timeout:60000})
 assert.match(await text(b,'#roomCode'),/Sabotage 3D/)
 await a.click('#launch')
 // No aircraft: both stand at the same end in buy time, each with the other in the squad line.
 await Promise.all([a,b].map(p=>status(p,/^(Attack|Defend) · 0 – 0 · Round 1\nBuy 0:\d\d · \$\d+[^]*P\d+ 100/)))
 const role=(await text(a,'#matchStatus')).split(' ')[0]
 assert.equal((await text(b,'#matchStatus')).split(' ')[0],role)
 for(const p of [a,b]){assert.ok(!await p.isVisible('#bail'));assert.equal(await p.locator('#matchStatus b').count(),4)}
 await a.screenshot({path:out+'/sabotage3d-room-buy.jpg'})
 // The host buys through the room.
 const cash=async p=>+(await text(p,'#rounds')).match(/\$(\d+)/)[1],start=await cash(a)
 await a.keyboard.press('f')
 await a.waitForSelector('#shop:visible')
 const ware=a.locator('#shopList button:visible',{hasText:/^SMG/}),price=+(await ware.textContent()).match(/\$(\d+)/)[1]
 await ware.click()
 await a.waitForFunction(()=>/SMG/.test(document.querySelector('#rounds').textContent),null,{timeout:15000})
 assert.equal(await cash(a),start-price)
 await a.click('#packDone')
 // The guest reads the host's money on the scoreboard, as a team mate.
 await b.keyboard.down('o')
 await b.waitForFunction(n=>new RegExp('P\\d+ +0 kills +\\$'+n+'\\b').test(document.querySelector('#scores').textContent),start-price,{timeout:15000})
 assert.match(await text(b,'#scores'),/Your team[^]*Rivals/)
 await b.keyboard.up('o')
 await Promise.all([a,b].map(p=>status(p,/Round 1\n(Watching \w+ · )?\d:\d\d · \d v \d · /,120000)))
 await b.screenshot({path:out+'/sabotage3d-room-live.jpg'})
 // The round ends for both with the same score.
 await Promise.all([a,b].map(p=>status(p,/ · (1 – 0|0 – 1) · Round 1\n/,600000)))
 const score=(await text(a,'#matchStatus')).match(/\d – \d/)[0]
 assert.equal((await text(b,'#matchStatus')).match(/\d – \d/)[0],score)
 await a.waitForFunction(()=>/^Round (won|lost)/.test(document.querySelector('#opening').textContent))
 await a.screenshot({path:out+'/sabotage3d-room-round-end.jpg'})
 // Both are on their feet for the next round, whoever fell.
 await Promise.all([a,b].map(p=>status(p,/Round 2\nBuy 0:\d\d · \$\d+/,60000)))
 for(const p of [a,b])await p.waitForFunction(()=>/HP 100/.test(document.querySelector('#health').textContent),null,{timeout:15000})
 assert.ok(await cash(a)>start-price)
 await b.screenshot({path:out+'/sabotage3d-room-round-2.jpg'})
 // Leaving hands the place to a bot, and the other plays on.
 await b.keyboard.press('Escape');await b.click('#leaveRoom')
 await b.waitForSelector('#createOptions:visible')
 await a.waitForTimeout(1500);assert.ok(await a.isVisible('#hud'))
 assert.deepEqual(errors,[])
 console.log('Sabotage 3D room passed: invite, one team, buy, round '+score+', next round, leave')
}catch(e){console.log(errors);for(const [i,c] of browser.contexts().entries()){
 const p=c.pages()[0]
 console.log(await p.evaluate(()=>['roomError','matchStatus','headline','message'].map(id=>document.getElementById(id)?.textContent)))
 await p.screenshot({path:out+'/sabotage3d-room-fail'+i+'.jpg'})}throw e}
finally{await browser.close();server.close();server.closeAllConnections()}
