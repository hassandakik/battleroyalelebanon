// Two browser contexts on distinct original districts, one featured queue.
// Set CHROME to an available Chromium executable for local software testing.
import {chromium} from 'playwright'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {local} from '../server/local.js'
import {placeOf} from '../src/region.js'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
let host,browser,time=0
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
 host=local(0,undefined,':memory:',{now:()=>time})
 await once(host,'listening')
 const root='http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html'
 const errors=[]
 async function open(area,mobile){
   const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{viewport:{width:1280,height:720}})
   const page=await context.newPage()
   page.setDefaultTimeout(90000)
   page.on('pageerror',e=>errors.push(String(e)))
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon',shadows:'Off'})))
   await page.goto(root+'?area='+area)
   await page.click('#online')
   await page.selectOption('#squad','2')
   await page.waitForFunction(()=>!document.getElementById('featuredQueue').disabled)
   assert.ok((await page.textContent('#featuredStatus')).includes(placeOf(200).name))
   assert.ok((await page.textContent('#featuredStatus')).includes('Next: '+placeOf(201).name))
   await page.screenshot({path:join(process.env.OUT||tmpdir(),'featured-'+area+'.jpg')})
   return page
 }
 const a=await open(9,false),b=await open(20,true)
 await a.click('#featuredQueue')
 await a.waitForURL(/area=200$/);await a.waitForSelector('#members:visible')
 assert.match(await a.textContent('#queueWait'),/Waiting for 3 more players/)
 await b.click('#featuredQueue')
 await b.waitForURL(/area=200$/);await b.waitForSelector('#members:visible')
 await a.waitForFunction(()=>document.getElementById('who').textContent.includes('2 connected'))
 await b.waitForFunction(()=>document.getElementById('queueWait').textContent.includes('2 more players'))
 time=1200000
 await b.click('#leaveRoom');await b.waitForSelector('#featuredQueue:enabled')
 await b.waitForFunction(name=>document.getElementById('featuredStatus').textContent.startsWith(name),placeOf(201).name)
 await b.click('#featuredQueue');await b.waitForURL(/area=201$/)
 await b.waitForSelector('#members:visible')
 assert.ok((await a.textContent('#roomCode')).startsWith(placeOf(200).name))
 assert.ok((await b.textContent('#roomCode')).startsWith(placeOf(201).name))
 assert.deepEqual(errors,[])
 console.log('Two context featured selection, mobile layout and boundary retention passed (software browser)')
}finally{await browser?.close();host?.close();host?.closeAllConnections()}
