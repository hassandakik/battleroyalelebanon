import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

// Optional first argument is an earlier offline build. Compare the actual
// browser export, including attribution, every way and all heights.
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--disable-webgpu','--enable-unsafe-swiftshader']})
try{
 let previous
 for(const file of [...process.argv.slice(2),'dist/Lebanon-South.html']){
   const p=await browser.newPage({viewport:{width:800,height:480},offline:true})
   const cdp=await p.context().newCDPSession(p)
   const errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   await p.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon'})))
   await p.goto(pathToFileURL(file).href)
   await p.waitForSelector('#royale:enabled',{timeout:90000})
   const build=await p.getAttribute('meta[name=build]','content')
   async function heap(){
     await cdp.send('HeapProfiler.collectGarbage')
     const {usedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage')
     return {usedSize,backingStorageSize}
   }
   const menu=await heap()
   await p.click('#explore')
   const download=p.waitForEvent('download')
   await p.click('#source')
   const saved=await download
   assert.equal(saved.suggestedFilename(),'South-Lebanon-ODbL.json')
   const bytes=readFileSync(await saved.path()),data=JSON.parse(bytes)
   assert.equal(data.roads.length,59387)
   assert.equal(data.heights.length,625*610)
   assert.match(data.credit,/OpenStreetMap/)
   const digest=createHash('sha256').update(bytes).digest('hex')
   if(previous)assert.equal(digest,previous)
   previous=digest
   await p.click('#return')
   await p.click('#start')
   await p.waitForSelector('#hud:visible')
   await p.waitForSelector('#radar:visible')
   await p.waitForFunction(()=>document.querySelector('#address').textContent.includes('Sidon'))
   const playing=await heap()
   await p.screenshot({path:join(tmpdir(),'south-'+build+'.jpg')})
   assert.deepEqual(errors,[])
   console.log({build,menu,playing,digest})
   await p.close()
 }
}finally{await browser.close()}
