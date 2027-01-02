// Plays Sabotage 3D from the packaged district page in a browser, with keys and
// with touch: start the mode, buy during buy time, watch a round end and the
// score change, stand up again for the next round, the scoreboard and a
// restart. FULL=1 waits for the result of the whole match.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
const areas=(process.env.AREA||'0').split(','),kinds=process.env.PHONE==='1'?[true]:process.env.PHONE==='0'?[false]:[false,true]
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
try{
 for(const area of areas)for(const phone of kinds){
   const page=await browser.newPage(phone?{viewport:{width:390,height:760},hasTouch:true}:{viewport:{width:900,height:540}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.stack))
   page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))errors.push(m.text())})
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',fieldVolume:'5'})))
   // Touch arrives by the address a test may use; keys choose it in the menu.
   await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area='+area+(phone?'&mode=Sabotage3D':''))
   await page.waitForSelector('#royale:enabled',{timeout:90000})
   const shot=name=>page.screenshot({path:(process.env.OUT||tmpdir())+'/sabotage3d-'+area+(phone?'-phone-':'-')+name+'.jpg'})
   const text=id=>page.textContent(id),status=()=>text('#matchStatus')
   const waitStatus=(pattern,timeout=60000)=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),pattern,{timeout})
   const press=sel=>phone?page.tap(sel):page.click(sel)
   if(!phone){
     assert.doesNotMatch(await text('#royale'),/Sabotage/)
     assert.equal(await page.isDisabled('#royaleSquad'),false)
     await page.selectOption('#royaleMode','Sabotage3D')
   }
   assert.match(await text('#royale'),/^Sabotage 3D · 5 v 5/)
   assert.equal(await page.isDisabled('#royaleSquad'),true)
   await shot('menu')
   await press('#royale')
   // No aircraft: on the ground at one's own end, with the buy clock running.
   await waitStatus('^(Attack|Defend) · 0 – 0 · Round 1\\nBuy 0:\\d\\d · \\$\\d+')
   assert.ok(!await page.isVisible('#bail'))
   const role=(await status()).split(' ')[0]
   await page.waitForFunction(()=>document.querySelector('#opening').classList.contains('on'))
   assert.match(await text('#opening'),new RegExp('^Round 1 · '+role))
   assert.match(await text('#rounds'),/PISTOL/)
   const cash=async()=>+(await text('#rounds')).match(/\$(\d+)/)[1],start=await cash()
   assert.equal(+(await status()).match(/\$(\d+)/)[1],start)
   // Four team mates are listed, all well.
   assert.equal(await page.locator('#matchStatus b').count(),4)
   await shot('buy-time')
   // Walking off during buy time goes no further than the edge of one's end, where buying stays open.
   if(!phone){
     await page.keyboard.down('w');await page.waitForTimeout(1500);await page.keyboard.up('w')
     await page.waitForTimeout(200)
     const [line,hint]=await page.evaluate(()=>[document.querySelector('#matchStatus').textContent,document.querySelector('#message').textContent])
     assert.match(line,/Round 1\nBuy/);assert.match(hint,/F · Buy/)
   }
   // The existing Use input opens the buy panel anywhere at one's end.
   const use='#footActions [data-do="take"]'
   if(phone){assert.equal(await text(use),'Buy');await page.tap(use)}else await page.keyboard.press('f')
   await page.waitForSelector('#shop:visible')
   assert.match(await text('#shop .packLabel'),/Buy time/)
   const ware=page.locator('#shopList button:visible',{hasText:/^SMG/}),price=+(await ware.textContent()).match(/\$(\d+)/)[1]
   assert.ok(price>0&&price<=start)
   // Nobody is bought back in this mode.
   assert.equal(await page.locator('#shopList button:visible',{hasText:/squad mate/i}).count(),0)
   await shot('buy-panel')
   if(phone)await ware.tap();else await ware.click()
   await page.waitForFunction(()=>/SMG/.test(document.querySelector('#rounds').textContent))
   assert.equal(await cash(),start-price)
   await press('#packDone')
   await page.waitForSelector('#pack',{state:'hidden'})
   // The round goes live, and ends one way or another with a point for one side.
   await waitStatus('Round 1\\n(Watching \\w+ · )?\\d:\\d\\d · \\d v \\d · ',120000)
   await shot('live')
   // The scoreboard lists both teams, with money for one's own only.
   if(phone){await page.tap('#actions [data-do="pack"], #footActions [data-do="pack"]');await page.tap('#pack [data-do="scores"]')}else await page.keyboard.down('o')
   await page.waitForFunction(()=>/SABOTAGE 3D · Round 1/.test(document.querySelector('#scores').textContent)&&!document.querySelector('#scores').hidden)
   const board=await text('#scores'),[ours,theirs]=board.split('\n\n').slice(1)
   assert.match(ours,/Your team/);assert.equal(ours.split('\n').length,6);assert.equal((ours.match(/\$\d+/g)||[]).length,5)
   assert.match(theirs,/Rivals/);assert.equal(theirs.split('\n').length,6);assert.doesNotMatch(theirs,/\$/)
   assert.match(ours,new RegExp('You +0 kills +\\$'+(start-price)))
   await shot('scores')
   if(phone)await page.tap('#scores');else await page.keyboard.up('o')
   await waitStatus(' · (1 – 0|0 – 1) · Round 1\\n',600000)
   const won=/ · 1 – 0 · /.test(await status())
   await page.waitForFunction(()=>document.querySelector('#opening').classList.contains('on')&&/^Round (won|lost)/.test(document.querySelector('#opening').textContent))
   assert.match(await text('#opening'),new RegExp('^Round '+(won?'won':'lost')+'\\n.* · '+(won?'1 – 0':'0 – 1')+'$'))
   await shot('round-end')
   // Everybody is back for the next round, whoever fell.
   await waitStatus('^'+role+' · (1 – 0|0 – 1) · Round 2\\nBuy 0:\\d\\d · \\$\\d+',60000)
   await page.waitForFunction(()=>/HP 100/.test(document.querySelector('#health').textContent))
   assert.equal(await page.locator('#matchStatus b').count(),4)
   for(const b of await page.locator('#matchStatus b').allTextContents())assert.match(b,/ 100$/)
   // The money went up by the round's pay.
   assert.ok(await cash()>start-price)
   await shot('round-2')
   await page.keyboard.press('Escape')
   await page.waitForSelector('#reset:visible')
   assert.equal(await text('#reset'),'Restart battle')
   await press('#reset')
   await waitStatus('^(Attack|Defend) · 0 – 0 · Round 1\\nBuy')
   assert.match(await text('#rounds'),/PISTOL/);assert.equal(await cash(),start)
   if(process.env.FULL==='1'){
     await page.waitForSelector('#summary:visible',{timeout:2400000})
     console.log(await text('#summary'))
     assert.match(await text('#summary'),/^(Victory|Defeat) · Sabotage 3D in .+ · (4 – [0-3]|[0-3] – 4) · \d+ kills?$/)
     await shot('result')
     assert.match(await text('#royale'),/Play again/)
     await press('#royale')
     await waitStatus('· 0 – 0 · Round 1\\nBuy')
   }
   await page.keyboard.press('Escape');await press('#exit')
   assert.ok(await page.isVisible('#royale'))
   assert.ok(!await page.isVisible('#matchStatus'))
   assert.ok(!await page.evaluate(()=>document.querySelector('#opening').classList.contains('on')))
   assert.equal(await text(use),'Loot')
   // A battle royale from the same page still starts in the aircraft.
   if(!phone){
     await page.selectOption('#royaleMode','')
     assert.equal(await page.isDisabled('#royaleSquad'),false)
     await page.click('#royale')
     await page.waitForSelector('#bail:visible')
     await page.keyboard.press('Space')
     await waitStatus('20 alive')
     await page.keyboard.press('Escape');await page.click('#exit')
   }
   assert.deepEqual(errors,[])
   console.log('Sabotage 3D '+area+(phone?' touch':' keys')+' passed · first round '+(won?'won':'lost'))
   await page.close()
 }
}finally{await browser.close()}
