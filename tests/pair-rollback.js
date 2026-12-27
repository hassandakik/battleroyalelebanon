// Offline drill. Supply the old folder and both sets of trusted hashes,
// Training then South. Never overwrite the active installation.
import {stagePair,inspect} from '../tools/recovery.js'
import {mkdtempSync,rmSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'

const [old,...hashes]=process.argv.slice(2)
assert.ok(old&&hashes.length===4&&hashes.every(h=>/^[a-f0-9]{64}$/.test(h)))
const dir=mkdtempSync(join(tmpdir(),'brl-rollback-'))
let browser
try{
 const previous=stagePair(old,dir,...hashes.slice(0,2))
 const current=stagePair('dist',dir,...hashes.slice(2))
 assert.notEqual(previous,current)
 assert.throws(()=>stagePair('dist',dir,...hashes.slice(0,2)),/checksum/)
 assert.equal(readdirSync(dir).length,2)
 browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
   args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
 for(const folder of [previous,current,previous]){
   const page=await browser.newPage({offline:true,viewport:{width:640,height:400}})
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
   await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low'})))
   const url=role=>pathToFileURL(join(folder,'Lebanon-'+role+'.html')).href
   const check=async role=>{
     const {build,sha256}=inspect(join(folder,'Lebanon-'+role+'.html'))
     assert.equal(sha256,hashes[(folder===previous?0:2)+(role==='South'?1:0)])
     await page.waitForSelector('#start:enabled',{timeout:90000})
     assert.equal(await page.getAttribute('meta[name=build]','content'),build)
     assert.notEqual(await page.textContent('#start'),'Reload')
     assert.equal(await page.locator('#view canvas').count(),1)
     return build
   }
   await page.goto(url('Training'))
   const build=await check('Training')
   await page.click('#south')
   await page.waitForURL(url('South')+'?area=100')
   assert.equal(await check('South'),build)
   await page.click('#start')
   await page.waitForSelector('#radar:visible')
   await page.keyboard.press('Escape')
   await page.click('#exit')
   await page.click('#course')
   await page.waitForURL(url('Training'))
   assert.equal(await check('Training'),build)
   await page.click('#start')
   await page.waitForSelector('#hud:visible')
   assert.deepEqual(errors,[])
   console.log('Training → South → Training',build)
   await page.close()
 }
}finally{
 await browser?.close()
 rmSync(dir,{recursive:true,force:true})
}
