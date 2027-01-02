// Real browsers play a Free for all in one room through the local room server:
// the host opens the room, a guest walks in by invite, a third arrives while
// the match runs and takes a bot's place, somebody falls and comes back, the
// guest leaves, and the clock ends with the same final table for those who
// stayed. The host then starts the rematch. MODE=TDM3D plays Team deathmatch.
import {chromium} from 'playwright'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {local} from '../server/local.js'
import {placeOf} from '../src/region.js'
const server=local(0);await once(server,'listening')
const base='http://127.0.0.1:'+server.address().port+'/',out=process.env.OUT||tmpdir(),area=+(process.env.AREA||9)
const mode=process.env.MODE==='TDM3D'?'TDM3D':'FFA3D',team=mode==='TDM3D',title=team?'Team deathmatch':'Free for all'
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const errors=[]
async function open(host){
 const page=await (await browser.newContext({viewport:{width:480,height:300}})).newPage()
 page.on('pageerror',e=>errors.push(e.stack))
 page.on('console',m=>{if(m.type()==='error'&&!/400/.test(m.text()))errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({mode:'Auto',period:'Noon',quality:'Low',shadows:'Off'})))
 await page.goto(base+'Lebanon-Training.html?area='+area);await page.waitForSelector('#online:visible',{timeout:60000})
 if(host){await page.selectOption('#royaleMode',mode);await page.selectOption('#royaleClock','3')}
 await page.click('#online')
 return page
}
const status=(p,re,timeout=90000)=>p.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),re.source,{timeout,polling:200})
const text=(p,id)=>p.textContent(id)
const live=team?/^[0-3]:\d\d · \d+ – \d+ (level|ahead|behind)\nYou \d+ pts? · #\d+ of 10/:/^[0-3]:\d\d · \d+ pts? · #\d+ of 10\n/
const seconds=async p=>{const m=(await text(p,'#matchStatus')).match(/(\d):(\d\d)/);return +m[1]*60+ +m[2]}
// The board while O is held: every row without the mark for oneself.
async function board(p){
 await p.keyboard.down('o')
 await p.waitForFunction(head=>!document.querySelector('#scores').hidden&&document.querySelector('#scores').textContent.startsWith(head),title.toUpperCase()+' · ',{timeout:15000})
 const shown=await text(p,'#scores')
 await p.keyboard.up('o')
 return shown
}
const names=shown=>shown.split('\n').map(line=>line.match(/^[▸ ] ?\d+  (\S+)/)?.[1]).filter(Boolean)
try{
 // Only the host chose the mode and the length. The guests' pages learn both from the room.
 const [a,b]=await Promise.all([open(true),open(false)])
 assert.equal(await text(a,'#headline'),title+' rooms · '+placeOf(area).name)
 assert.equal(await a.isDisabled('#squad'),true);assert.ok(!await a.isVisible('#rankedQueue'))
 await a.click('#private')
 await a.waitForSelector('#members:visible')
 assert.match(await text(a,'#roomCode'),new RegExp('^'+placeOf(area).name+' · '+title+' · 3 min · Invite '))
 const code=(await text(a,'#roomCode')).split(' ').at(-1)
 await b.fill('#invite',code);await b.click('#join')
 await b.waitForSelector('#members:visible',{timeout:60000})
 assert.match(await text(b,'#roomCode'),new RegExp(title+' · 3 min'))
 const id=async p=>(await text(p,'#who')).match(/You are (P\d+)/)[1],ida=await id(a),idb=await id(b)
 await a.click('#launch')
 // No aircraft: both are on the ground with the kit before the clock starts, then the same clock runs for both.
 await Promise.all([a,b].map(p=>status(p,team?/^(Starts in \d|[23]:\d\d) · 0 – 0 level/:/^(Starts in \d|[23]:\d\d) · 0 pts · #\d+ of 10/)))
 // The kit is the room's: it shows as soon as the room has answered the first commands.
 const kit=p=>p.waitForFunction(()=>/^24 \/ 96 +CARBINE/.test(document.querySelector('#rounds').textContent)&&/HP 100 +\/ +ARM 50/.test(document.querySelector('#health').textContent),null,{timeout:20000,polling:100})
 for(const p of [a,b]){assert.ok(!await p.isVisible('#bail'));await kit(p)}
 await a.screenshot({path:out+'/skirmish-room-start.jpg'})
 await Promise.all([a,b].map(p=>status(p,live)))
 assert.ok(Math.abs(await seconds(a)-await seconds(b))<=2)
 // Everybody faces the middle of the area at the start, and walks into it: nobody sits a match out behind a wall.
 const advance=async p=>{await p.keyboard.down('w');await p.waitForTimeout(5000);await p.keyboard.up('w')}
 await Promise.all([a,b].map(advance))
 // Each reads the other on the scoreboard, among ten.
 for(const p of [a,b]){const list=names(await board(p));assert.equal(list.length,10);assert.ok(list.includes(ida)&&list.includes(idb),list.join())}
 // A third player arrives while the match runs, and is in it at once, in a bot's place.
 const c=await open(false)
 await c.fill('#invite',code);await c.click('#join')
 await status(c,live,120000)
 const idc=await id(c)
 await kit(c)
 assert.ok(Math.abs(await seconds(a)-await seconds(c))<=2)
 await advance(c)
 const roll=names(await board(a))
 assert.equal(roll.length,10);assert.ok(roll.includes(idb)&&roll.includes(idc),roll.join())
 assert.ok(names(await board(c)).includes(ida))
 await c.screenshot({path:out+'/skirmish-room-late.jpg'})
 // Somebody falls, waits, and is back on their feet with full health: the room did it, the browser shows it.
 const fallen=await Promise.any([a,b,c].map(p=>status(p,/\nBack in \d s/,150000).then(()=>p)))
 assert.ok(await seconds(fallen)>8,'the first fall came too late in the match to see the return')
 await fallen.screenshot({path:out+'/skirmish-room-waiting.jpg'})
 await fallen.waitForFunction(()=>!/Back in/.test(document.querySelector('#matchStatus').textContent)&&/HP 100 +\/ +ARM 50/.test(document.querySelector('#health').textContent)&&/^24 \/ 96/.test(document.querySelector('#rounds').textContent),null,{timeout:20000,polling:100})
 assert.ok(await fallen.isVisible('#hud'))
 // The guest leaves: a bot has the place, and the others play on.
 await b.keyboard.press('Escape');await b.click('#leaveRoom')
 await b.waitForSelector('#createOptions:visible')
 await a.waitForTimeout(1500);assert.ok(await a.isVisible('#hud'));assert.ok(await c.isVisible('#hud'))
 assert.equal(names(await board(a)).length,10)
 // The clock runs out for both who stayed, with the same final table.
 await Promise.all([a,c].map(p=>p.waitForSelector('#finalTable:visible',{timeout:400000})))
 const tables=await Promise.all([a,c].map(p=>text(p,'#finalTable')))
 for(const [i,p] of [a,c].entries()){
   assert.match(await text(p,'#headline'),team?new RegExp('^(Victory|Defeat) · '+title+' in .+ · \\d+ – \\d+ · you \\d+ pts?$'):new RegExp('^(Victory|Finished #\\d+ of 10) · '+title+' in .+ · \\d+ pts?'))
   assert.match(tables[i].split('\n')[1],new RegExp('^'+title.toUpperCase()+' · .+ · final$'))
 }
 // Place, name, points, times out and damage agree line by line; only the mark for oneself differs.
 const plain=shown=>shown.split('\n').slice(3).map(line=>line.slice(1)).filter(line=>/^ ?\d/.test(line))
 assert.deepEqual(plain(tables[0]),plain(tables[1]))
 assert.equal(plain(tables[0]).length,10)
 for(const [i,me] of [ida,idc].entries())assert.match(tables[i],new RegExp('\n▸ ?\\d+  '+me+' '))
 await a.screenshot({path:out+'/skirmish-room-result.jpg'})
 // Only the host starts the rematch, and both are in it with nothing on the board.
 assert.ok(await a.isVisible('#launch'));assert.ok(!await c.isVisible('#launch'))
 await a.click('#launch')
 await Promise.all([a,c].map(p=>status(p,team?/^(Starts in \d|[23]:\d\d) · 0 – 0 level/:/^(Starts in \d|[23]:\d\d) · 0 pts · #\d+ of 10/)))
 for(const p of [a,c])assert.ok(!await p.isVisible('#finalTable'))
 assert.deepEqual(errors,[])
 console.log(title+' room passed: invite, late arrival, elimination and return, leaver, '+tables[0].split('\n')[0]+', rematch')
}catch(e){console.log(errors);for(const [i,c] of browser.contexts().entries()){
 const p=c.pages()[0]
 console.log(await p.evaluate(()=>['roomError','matchStatus','headline','message'].map(id=>document.getElementById(id)?.textContent)))
 await p.screenshot({path:out+'/skirmish-room-fail'+i+'.jpg'})}throw e}
finally{await browser.close();server.close();server.closeAllConnections()}
