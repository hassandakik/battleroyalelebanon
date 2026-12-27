// Real browser regression for frame counters reset between RAF callbacks.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-webgpu']})
try{
 const page=await browser.newPage({viewport:{width:360,height:240}})
 page.on('pageerror',e=>console.log(e.message))
 page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low'})))
 await page.goto(pathToFileURL(process.env.COUNTER_PAGE||'dist/Lebanon-Training.html').href+'#webgl')
 await page.waitForSelector('#device:enabled,#start:enabled')
 console.log(await page.innerText('#info'),await page.textContent('#start'))
 await page.click('#device')
 await page.click('#quick')
 await page.waitForSelector('#testStatus:visible')
 await page.waitForTimeout(11000)
 await page.keyboard.press('Escape')
 const download=page.waitForEvent('download')
 await page.click('#export')
 const file=join(process.env.OUT||tmpdir(),'interrupted-check.json')
 await (await download).saveAs(file)
 const report=JSON.parse(readFileSync(file))
 console.log(report.build,report.resources)
 assert.equal(report.complete,false)
 assert.ok(report.resources.length>=3)
 for(const r of report.resources){
   assert.ok(r.draws>0&&r.triangles>0,'Missing completed frame counts')
   assert.ok(r.draws<1000&&r.triangles<1000000,'Counts accumulated across frames')
 }
}finally{await browser.close()}
