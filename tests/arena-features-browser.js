import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {local} from '../server/local.js'

const mode=['FFA','Relay'].includes(process.env.MODE)?process.env.MODE:'Control'
let browser,host
try{
 browser=await chromium.launch({
   executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']
 })
 host=local()
 await once(host,'listening')
 const url='http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html'
 const errors=[]
 async function open(touch){
   const page=await browser.newPage({hasTouch:touch,viewport:touch?{width:390,height:800}:{width:1180,height:760}})
   page.on('pageerror',error=>errors.push(error.message))
   await page.goto(url)
   await page.locator('#battle').click()
   await page.selectOption('#format',mode)
   if(mode!=='FFA')await page.selectOption('#squad','2')
   return page
 }
 const a=await open(false),b=await open(true)
 await a.locator('#accountName').click()
 await a.locator('#signIn').click()
 await a.locator('#pass summary').click()
 await a.waitForSelector('#missions li:visible')
 assert.equal(await a.locator('#missions li').count(),3)
 await a.locator('#queue').click()
 await a.locator('#launch').click()
 await a.waitForSelector('#combatHUD:visible')
 await b.locator('#joinLive').click()
 await b.waitForSelector('#combatHUD:visible')
 assert.match(await b.textContent('#roundStatus'),mode==='FFA'?/First to 12/:/First to 30/)
 assert.deepEqual(errors,[])
 console.log(browser.version(),'pass UI, '+mode+' and live join passed in two browser contexts')
}finally{
 await browser?.close()
 host?.close()
 host?.closeAllConnections()
}
