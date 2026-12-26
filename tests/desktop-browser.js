// Negative test only. A software adapter and an interrupted session must both fail.
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {existsSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {capture,checkGPU} from '../tools/desktop.js'

const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
const dir=mkdtempSync(join(tmpdir(),'brl-partial-'))
try{
 const page=await browser.newPage({viewport:{width:640,height:400}})
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'#webgl')
 await page.waitForSelector('#device:enabled')
 const {gpu}=await (await browser.newBrowserCDPSession()).send('SystemInfo.getInfo')
 assert.match(gpu.auxAttributes.glRenderer,/swiftshader/i)
 assert.throws(()=>checkGPU(gpu,'WebGL 2'),/unconfirmed/)
 for(const id of ['quick','long']){
   const rejection=assert.rejects(capture(page,id,dir,30000),/interrupted/)
   for(let i=0;i<200&&!existsSync(join(dir,id+'.png'));i++)await page.waitForTimeout(100)
   assert.ok(readFileSync(join(dir,id+'.png')).length>5000)
   await page.keyboard.press('Escape')
   await rejection
   const data=JSON.parse(readFileSync(join(dir,id+'.json'),'utf8'))
   assert.equal(data.complete,false)
   assert.equal(data.backend,'WebGL 2')
 }
 console.log('Software adapter and both interrupted downloads rejected')
}finally{await browser.close();rmSync(dir,{recursive:true,force:true})}
