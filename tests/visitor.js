// A first-time visitor on the deployed site: lobby, rooftop round with bots
// and a district battle. Works against any URL, including production:
//   URL=https://battleroyalelebanon.pages.dev/ CHROME=... node tests/visitor.js
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const url=process.env.URL||'http://localhost:4173/',out=process.env.OUT
const browser=await chromium.launch({executablePath:process.env.CHROME})
try{
 await Promise.all([[1280,800],[390,844]].map(async([width,height])=>{
   const phone=width<800,name=phone?'phone':'desktop'
   const context=await browser.newContext({viewport:{width,height},hasTouch:phone})
   const page=await context.newPage(),errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{
     // The static site has no room server; its status probe is expected to fail.
     if(m.type()==='error'&&!m.location().url.endsWith('/lobby-status'))errors.push(m.text())
   })
   const shot=async stage=>{if(out)await page.screenshot({path:out+'/visitor-'+name+'-'+stage+'.jpg'})}
   await page.goto(url);await page.waitForSelector('#offline:enabled')
   const build=await page.getAttribute('meta[name=build]','content')
   await shot('lobby')
   let began=Date.now()
   await page.click('#offline')
   await page.waitForSelector('#solo:visible',{timeout:60000})
   const arena=Date.now()-began
   await page.click('#solo');await page.waitForSelector('#combatHUD:visible')
   await page.waitForTimeout(2500);await shot('arena')
   assert.match(await page.textContent('#roundStatus'),/alive/)
   await page.goto(url);await page.selectOption('#area','0')
   began=Date.now()
   await page.click('#offline')
   await page.waitForSelector('#royale:enabled',{timeout:90000})
   const district=Date.now()-began
   await page.click('#royale')
   await page.waitForFunction(()=>/20 alive/.test(document.querySelector('#matchStatus').textContent),null,{timeout:30000})
   await page.waitForTimeout(2500);await shot('district')
   assert.deepEqual(errors,[])
   console.log(name,'build',build,'lobby to arena',arena+' ms','lobby to district',district+' ms','passed')
   await context.close()
 }))
}finally{await Promise.race([browser.close(),new Promise(r=>setTimeout(r,3000))])}
process.exit(process.exitCode||0)
