// Two separate browser contexts drive full rounds against the normal loopback clock.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {local} from '../server/local.js'
const host=local()
await once(host,'listening')
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
const errors=[]
const jitter=process.argv.includes('--jitter')
let impaired=0,dropped=0
async function participant(){
 const page=await browser.newPage({viewport:{width:480,height:320}})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low'})))
 await page.goto('http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html')
 await page.click('#battle')
 return page
}
try{
 const a=await participant(),b=await participant()
 const squads=process.argv.includes('--squads')
 if(!squads)for(const page of [a,b]){
   await page.click('#accountName')
   await page.click('#signIn')
   await page.waitForSelector('#signOut')
 }
 const cases=(jitter||process.argv.includes('--reconnect'))?[['Royale',2]]:squads?[1,3,4,5].map(size=>['Royale',size]):[['FFA',1],['TDM',2],['Royale',2]]
 for(const [mode,size] of cases){
   await a.selectOption('#format',mode)
   if(mode!=='FFA')await a.selectOption('#squad',String(size))
   await a.click('#private')
   await a.waitForSelector('#roomCode')
   const code=(await a.innerText('#roomCode')).split(' ').at(-1)
   await b.fill('#invite',code);await b.click('#join')
   await a.waitForFunction(()=>document.querySelector('#who').textContent.includes('2 connected'))
   if(squads&&size>1){
     await a.click('#party')
     await b.waitForFunction(()=>document.querySelector('#roomCode').textContent.includes('Public queue'))
   }
   await a.click('#launch')
   await Promise.all([a,b].map(page=>page.waitForSelector('#combatHUD')))
   // Impair only the second client. Continue the same route across the
   // result and rematch, including the receipt of the new round.
   if(jitter)await b.route('**/match',async route=>{
     const data=route.request().postDataJSON()
     if(data?.op!=='poll')return route.continue()
     const n=++impaired
     if(n%11===0){dropped++;return route.abort()}
     await new Promise(done=>setTimeout(done,[20,210,70,140][n%4]))
     return route.continue()
   })
   await a.keyboard.down('j')
   if(mode==='Royale'&&size===2){
     const originalRoom=await b.innerText('#roomCode')
     await b.context().setOffline(true)
     await b.waitForFunction(()=>document.querySelector('#roomError').dataset.offline==='yes')
     await b.waitForTimeout(3800)
     assert.equal(await b.textContent('#roomError'),'Connection interrupted · retrying')
     await b.context().setOffline(false)
     await b.waitForFunction(()=>document.querySelector('#roomError').textContent==='Reconnected')
     assert.equal(await b.innerText('#roomCode'),originalRoom)
     assert.equal(await b.isChecked('#voiceOpt'),false)
     console.log('Room identity preserved across interruption')
   }
   await Promise.all([a,b].map(page=>page.waitForFunction(()=>/Victory|Defeat|Draw/.test(document.querySelector('#headline').textContent),null,{timeout:160000})))
   await a.keyboard.up('j')
   const result=await Promise.all([a,b].map(page=>page.innerText('#headline')))
   console.log(mode,size,result)
   if(mode==='FFA'||size===1)assert.ok(result.some(t=>t.includes('Victory'))&&result.some(t=>t.includes('Defeat')))
   else assert.equal(result[0].split(' ')[0],result[1].split(' ')[0])
   if(mode==='Royale'&&size===2){
     const original=await b.textContent('#roomCode')
     const before=impaired,lossBefore=dropped
     await a.click('#launch')
     await Promise.all([a,b].map(page=>page.waitForSelector('#combatHUD')))
     assert.equal(await b.textContent('#roomCode'),original)
     if(jitter){
       for(let i=0;i<200&&impaired-before<30;i++)await b.waitForTimeout(100)
       assert.ok(impaired-before>=30&&dropped-lossBefore>=2)
       assert.ok(await a.isVisible('#combatHUD')&&await b.isVisible('#combatHUD'))
       console.log('Rematch preserved both clients under jitter',JSON.stringify({impaired,dropped,rematchPolls:impaired-before}))
       await b.unroute('**/match')
     }
     await Promise.all([a,b].map(page=>page.click('#roundPause')))
   }
   for(const p of [b,a]){await p.click('#leaveRoom');await p.waitForSelector('#createOptions')}
   if(mode==='FFA'){
     for(const page of [a,b]){
       await page.waitForFunction(()=>document.querySelector('#accountStats').textContent.includes('1 played'))
       assert.equal(await page.locator('#standings li').count(),2)
       assert.match(await page.innerText('#practiceStats'),/0 played/)
     }
     const name=await a.innerText('#accountName'),stats=await a.innerText('#accountStats')
     await a.locator('#accounts').screenshot({path:(process.env.OUT||'/tmp')+'/accounts.jpg'})
     await a.click('#signOut');await a.waitForSelector('#signIn')
     assert.equal(await a.innerText('#accountName'),'Guest · unranked')
     await a.reload();await a.click('#battle');await a.click('#accountName')
     await a.click('#signIn');await a.waitForSelector('#signOut')
     assert.equal(await a.innerText('#accountName'),name)
     assert.equal(await a.innerText('#accountStats'),stats)
     console.log('Authenticated standings, guest switch and reload passed')
   }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close();host.close()}
