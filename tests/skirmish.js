// Plays Free for all and Team deathmatch from the packaged district page in a
// browser, each from the menu to the result screen: Free for all with keys on
// a desktop window, Team deathmatch with touch on an 844 x 390 phone. Along
// the way: the clock, the points and the place on the HUD, the announcer, the
// scoreboard sorted by points, an elimination with the wait and the
// protection that firing ends, the final table and a rematch. The HUD, the
// scoreboard and the result are then measured at 568 x 320 and 390 x 760.
// MODE=FFA3D or MODE=TDM3D plays that mode on both; PHONE=1 or PHONE=0 runs one of the two.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
const area=process.env.AREA||'9',kinds=process.env.PHONE==='1'?[true]:process.env.PHONE==='0'?[false]:[false,true]
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
// The rows of a scoreboard or final table: [place, name, points, times out, damage], and the two sides' totals.
function rows(text){
 const players=[],totals=[]
 for(const line of text.split('\n')){
   const p=line.match(/^[▸ ] ?(\d+)  (.+?) +(\d+) +(\d+) +(\d+)$/),t=line.match(/^[▸ ] (Your side|Other side) +(\d+)$/)
   if(p)players.push({mine:line[0]==='▸',place:+p[1],name:p[2].replace(/ ✕$/,''),points:+p[3],out:+p[4],side:totals.length-1})
   else if(t)totals.push({mine:line[0]==='▸',points:+t[2]})
 }
 return {players,totals}
}
function sorted(text,team){
 const {players,totals}=rows(text)
 assert.equal(players.length,10,text);assert.equal(players.filter(p=>p.mine).length,1,text)
 assert.equal(players.find(p=>p.mine).name,'You')
 if(!team){
   assert.deepEqual(players.map(p=>p.place),[1,2,3,4,5,6,7,8,9,10])
   for(let i=1;i<10;i++)assert.ok(players[i-1].points>=players[i].points,text)
   return {players}
 }
 assert.equal(totals.length,2,text);assert.equal(totals.filter(t=>t.mine).length,1)
 for(const side of [0,1]){
   const list=players.filter(p=>p.side===side)
   assert.deepEqual(list.map(p=>p.place),[1,2,3,4,5]);assert.equal(list.reduce((n,p)=>n+p.points,0),totals[side].points,text)
   for(let i=1;i<5;i++)assert.ok(list[i-1].points>=list[i].points,text)
 }
 assert.ok(totals[0].points>=totals[1].points,text)
 assert.equal(players.find(p=>p.mine).side,totals.findIndex(t=>t.mine))
 return {players,totals}
}
let again=0
try{
 for(const phone of kinds){
   const team=process.env.MODE?process.env.MODE==='TDM3D':phone,mode=team?'TDM3D':'FFA3D',title=team?'Team deathmatch':'Free for all',size=phone?{width:844,height:390}:{width:900,height:540}
   const page=await browser.newPage(phone?{viewport:size,hasTouch:true}:{viewport:size})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.stack))
   page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text()))errors.push(m.text())})
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',fieldVolume:'5'})))
   // Touch arrives by the address a test may use; keys choose it in the menu.
   await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area='+area+(phone?'&mode='+mode:''))
   await page.waitForSelector('#royale:enabled',{timeout:90000})
   // Every notice as it is written: the next one may take its place at once.
   await page.evaluate(()=>{window.told=[];new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)told.push(n.data)}).observe(document.querySelector('#message'),{childList:true})})
   const shot=name=>page.screenshot({path:(process.env.OUT||tmpdir())+'/skirmish-'+(phone?'phone-':'desktop-')+name+'.jpg'})
   const text=id=>page.textContent(id),status=()=>text('#matchStatus')
   const waitStatus=(pattern,timeout=60000)=>page.waitForFunction(s=>new RegExp(s).test(document.querySelector('#matchStatus').textContent),pattern,{timeout})
   const press=sel=>phone?page.tap(sel):page.click(sel)
   // Whole and inside the window, on every side.
   const within=async(sel,what)=>{
     const box=await page.locator(sel).boundingBox(),view=page.viewportSize()
     assert.ok(box&&box.x>=-.5&&box.y>=-.5&&box.x+box.width<=view.width+.5&&box.y+box.height<=view.height+.5,what+' '+sel+' '+JSON.stringify(box)+' in '+JSON.stringify(view))
   }
   if(!phone){
     assert.doesNotMatch(await text('#royale'),/Free for all|deathmatch/)
     assert.ok(!await page.isVisible('#royaleClockLabel'))
     const hint=await text('#hint')
     await page.selectOption('#royaleMode',mode)
     assert.notEqual(await text('#hint'),hint);assert.match(await text('#hint'),/Most points when the clock ends/)
   }
   // Five minutes unless another length is chosen.
   assert.equal(await text('#royale'),title+' · 5 min →')
   assert.ok(await page.isVisible('#royaleClockLabel'));assert.equal(await page.isDisabled('#royaleSquad'),true)
   assert.deepEqual(await page.locator('#royaleClock option').allTextContents(),['3 minutes','5 minutes','8 minutes'])
   await page.selectOption('#royaleClock','3')
   assert.equal(await text('#royale'),title+' · 3 min →')
   await shot('menu')
   if(phone){
     // The two choices, the match length and the start button can be reached whole on the smallest landscape phone and on a portrait one.
     for(const [width,height] of [[568,320],[390,760]]){
       await page.setViewportSize({width,height});await page.waitForTimeout(300)
       for(const sel of ['#royaleMode','#royaleClock','#royale']){await page.locator(sel).scrollIntoViewIfNeeded();await within(sel,'menu '+width+'x'+height)}
       assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'menu '+width+'x'+height)
       await page.screenshot({path:(process.env.OUT||tmpdir())+'/skirmish-menu-'+width+'x'+height+'.jpg'})
     }
     await page.setViewportSize(size);await page.waitForTimeout(300)
   }
   await press('#royale')
   // No aircraft and no ring: on the ground with the starting kit, three seconds before the clock starts.
   await waitStatus(team?'^Starts in \\d · 0 – 0 level\\nYou 0 pts · #\\d+ of 10':'^Starts in \\d · 0 pts · #\\d+ of 10\\n')
   assert.ok(!await page.isVisible('#bail'))
   await page.waitForFunction(()=>document.querySelector('#opening').classList.contains('on'))
   assert.match(await text('#opening'),new RegExp('^'+title+'\\n'))
   assert.match(await text('#rounds'),/^24 \/ 96 +CARBINE/);assert.match(await text('#health'),/HP 100 +\/ +ARM 50/)
   // The announcer calls the start.
   await page.waitForFunction(line=>document.querySelector('#message').textContent===line,team?'Two sides, one clock. Go!':'Everyone for themselves. Go!',{timeout:5000})
   await shot('start')
   await waitStatus(team?'^[23]:\\d\\d · \\d+ – \\d+ (level|ahead|behind)\\nYou \\d+ pts? · #\\d+ of 10':'^[23]:\\d\\d · \\d+ pts? · #\\d+ of 10\\n(Leader \\w+ \\d+|You lead)')
   // Four team mates are listed on a team, nobody in a free for all.
   assert.equal(await page.locator('#matchStatus b').count(),team?4:0)
   await within('#matchStatus','HUD');await within('#rounds','HUD')
   // The clock runs down.
   const clock=async()=>{const m=(await status()).match(/(\d):(\d\d)/);return +m[1]*60+ +m[2]}
   const before=await clock()
   await page.waitForTimeout(2500)
   assert.ok(await clock()<before)
   // The scoreboard lists everybody by points.
   const board=async check=>{
     if(phone){await page.tap('#footActions [data-do="pack"]');await page.tap('#pack [data-do="scores"]')}else await page.keyboard.down('o')
     await page.waitForFunction(head=>!document.querySelector('#scores').hidden&&document.querySelector('#scores').textContent.startsWith(head),title.toUpperCase()+' · ')
     const shown=await text('#scores')
     await check(shown)
     if(phone)await page.tap('#scores');else await page.keyboard.up('o')
     await page.waitForFunction(()=>document.querySelector('#scores').hidden)
     return shown
   }
   await board(async shown=>{
     assert.match(shown.split('\n')[0],new RegExp('^'+title.toUpperCase()+' · .+ · [0-3]:\\d\\d left$'))
     assert.equal(shown.split('\n')[1],'  #  Player        Pts  Out   Dmg')
     sorted(shown,team)
     await within('#scores','scoreboard')
     await shot('scores')
   })
   // Towards the middle, where the others are.
   if(!phone){await page.keyboard.down('w');await page.waitForTimeout(3000);await page.keyboard.up('w')}
   // Play to the end of the clock. An elimination is followed by the wait, then by protection that a shot ends.
   let falls=0,ended=0,extra=false,waited=''
   const fire=async()=>{if(phone)await page.tap('#trigger');else{await page.keyboard.down('j');await page.waitForTimeout(250);await page.keyboard.up('j')}}
   for(const start=Date.now();!await page.isVisible('#summary');){
     assert.ok(Date.now()-start<420000,'the match ends on its clock')
     const line=await page.evaluate(()=>document.querySelector('#matchStatus').textContent+'\n'+document.querySelector('#message').textContent)
     if(/^Extra /.test(line))extra=true
     if(/\nBack in \d s/.test(line)&&!waited){
       waited=line.split('\n')[1];falls++
       if(falls===1)await shot('waiting')
       // Nothing can be done while waiting, and the match goes on.
       assert.ok(!await page.isVisible('#summary'))
     }else if(waited&&/\nProtected [23] s · firing ends it/.test(line)){
       waited=''
       if(!ended){
         // One shot, and the protection is gone while at least a second of it was left.
         await fire()
         await page.waitForFunction(()=>!/Protected/.test(document.querySelector('#matchStatus').textContent),null,{timeout:900})
         assert.match(await text('#rounds'),/^2[0-3] \/ 96 +CARBINE/);assert.match(await text('#health'),/HP \d+ +\/ +ARM \d+/)
         ended++
       }else{
         // Back with the full kit.
         assert.match(await text('#rounds'),/^24 \/ 96 +CARBINE/)
         if(ended===1){await shot('protected');ended++}
       }
     }else if(waited&&!/\nBack in/.test(line))waited=''
     await page.waitForTimeout(200)
   }
   // Nine bots usually find somebody standing still two or three times in three
   // minutes, but in about one match in ten nobody does (the seed is the clock).
   // Play again then: an elimination has to be seen within three matches.
   if(!team&&!(falls&&ended)&&again++<2){
     console.log(title,'again: eliminated',falls,'protection ended',ended)
     assert.deepEqual(errors,[]);await page.close();kinds.push(phone);continue
   }
   if(!team)assert.ok(falls>=1&&ended>=1,'eliminated '+falls+', protection ended '+ended)
   const told=await page.evaluate(()=>window.told)
   assert.equal(told.filter(t=>t==='One minute left!').length,1,'the last minute is announced once: '+told.join(' | '))
   // The result: where this player finished, the final table over the rematch button, and the announcer's last word.
   const summary=await text('#summary')
   assert.match(summary,team?/^(Victory|Defeat) · Team deathmatch in .+ · \d+ – \d+ · you \d+ pts?$/:/^(Victory|Finished #\d+ of 10) · Free for all in .+ · \d+ pts?( · \w+ won with \d+)?$/)
   assert.ok(await page.isVisible('#finalTable'))
   const final=await text('#finalTable'),won=/^Victory/.test(summary)
   assert.match(final.split('\n')[0],team?/^(Victory|Defeat) · \d+ – \d+$/:/^(Victory|Finished #\d+ of 10) · \d+ pts?$/)
   assert.match(final.split('\n')[1],new RegExp('^'+title.toUpperCase()+' · .+ · final$'))
   const table=sorted(final,team),me=table.players.find(p=>p.mine)
   // A fall in the last moment may not have been read off the HUD before the result came up.
   assert.ok(me.out===falls||me.out===falls+1,'out '+me.out+', seen '+falls)
   if(team){
     const [ours,theirs]=summary.match(/(\d+) – (\d+)/).slice(1).map(Number)
     assert.equal(table.totals.find(t=>t.mine).points,ours);assert.equal(table.totals.find(t=>!t.mine).points,theirs)
     assert.equal(won,table.totals[0].mine)
   }else{
     assert.equal(won,me.place===1)
     if(!won)assert.equal(+summary.match(/#(\d+) of 10/)[1],me.place)
   }
   assert.equal(await text('#royale'),'Rematch →')
   await within('#finalTable','result');await within('#royale','result')
   await page.waitForFunction(lines=>lines.includes(document.querySelector('#announce').textContent),
     team?['Time! Your side takes it.','Time! The other side takes it.']:['Time! You finish on top.','Time! '+table.players[0].name+' takes the match.'],{timeout:5000})
   await shot('result')
   if(phone){
     // The same result on the smallest landscape phone and on a portrait one: nothing wider than the screen, the rematch one tap away.
     for(const [width,height] of [[568,320],[390,760]]){
       await page.setViewportSize({width,height});await page.waitForTimeout(300)
       await page.evaluate(()=>document.querySelector('#finalTable').scrollIntoView({block:'start'}))
       const fit=await page.evaluate(()=>{
         const r=id=>document.querySelector(id).getBoundingClientRect(),t=r('#finalTable'),b=r('#royale'),el=document.querySelector('#finalTable')
         return {left:Math.min(t.left,b.left),right:Math.max(t.right,b.right),wide:innerWidth,high:innerHeight,top:t.top,button:b.bottom,scroll:el.scrollWidth-el.clientWidth,page:document.documentElement.scrollWidth}
       })
       assert.ok(fit.left>=0&&fit.right<=fit.wide&&fit.page<=fit.wide,width+'x'+height+' '+JSON.stringify(fit))
       // The table needs no sideways scrolling, and the button under it is on the screen with it.
       assert.ok(fit.scroll<=1&&fit.top>=-1&&fit.button<=fit.high+1,width+'x'+height+' '+JSON.stringify(fit))
       await page.screenshot({path:(process.env.OUT||tmpdir())+'/skirmish-result-'+width+'x'+height+'.jpg'})
     }
     await page.setViewportSize(size);await page.waitForTimeout(300)
   }
   // The rematch starts from nothing.
   await press('#royale')
   await waitStatus(team?'^Starts in \\d · 0 – 0 level\\nYou 0 pts':'^Starts in \\d · 0 pts · #\\d+ of 10')
   assert.ok(!await page.isVisible('#finalTable'));assert.ok(!await page.isVisible('#summary'))
   await waitStatus('^[23]:\\d\\d · ')
   if(phone){
     // The running match on the same two screens: the clock line, the ammunition line and the scoreboard stay whole.
     for(const [width,height] of [[568,320],[390,760]]){
       await page.setViewportSize({width,height});await page.waitForTimeout(600)
       await within('#matchStatus',width+'x'+height);await within('#rounds',width+'x'+height);await within('#trigger',width+'x'+height)
       await board(async shown=>{
         sorted(shown,team);await within('#scores',width+'x'+height)
         // All of it is on the screen: the board cannot be scrolled while it is held open.
         assert.ok(await page.evaluate(()=>{const el=document.querySelector('#scores');return el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1}),width+'x'+height)
       })
       await page.screenshot({path:(process.env.OUT||tmpdir())+'/skirmish-live-'+width+'x'+height+'.jpg'})
     }
     await page.setViewportSize(size);await page.waitForTimeout(300)
   }
   await page.keyboard.press('Escape')
   await page.waitForSelector('#reset:visible')
   assert.equal(await text('#reset'),'Restart battle')
   await press('#exit')
   assert.ok(await page.isVisible('#royale'));assert.ok(!await page.isVisible('#matchStatus'));assert.ok(!await page.isVisible('#finalTable'))
   assert.ok(!await page.evaluate(()=>document.querySelector('#opening').classList.contains('on')))
   // A battle royale from the same page still starts in the aircraft, with its own button and no clock to choose.
   if(!phone){
     await page.selectOption('#royaleMode','')
     assert.equal(await page.isDisabled('#royaleSquad'),false);assert.ok(!await page.isVisible('#royaleClockLabel'))
     assert.doesNotMatch(await text('#royale'),/Free for all|min/)
     await page.click('#royale')
     await page.waitForSelector('#bail:visible')
     await page.keyboard.press('Space')
     await waitStatus('20 alive')
     await page.keyboard.press('Escape');await page.click('#exit')
   }
   assert.deepEqual(errors,[])
   console.log(title+(phone?' touch 844x390':' keys 900x540')+' passed · '+summary+' · eliminated '+falls+' · '+(extra?'extra time':'no extra time'))
   await page.close()
 }
}finally{await browser.close()}
