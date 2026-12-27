import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {review} from '../tools/device-review.js'
const out=process.env.OUT||tmpdir()
const stationary=process.argv.includes('--stationary')
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
// Observe a real 20-minute uninterrupted browser session, never a device pass.
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader','--disable-webgpu']})
try{
 const page=await browser.newPage({viewport:{width:360,height:240}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('crash',()=>errors.push('crash'))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'#webgl')
 async function begin(id){
   await page.click('#device',{timeout:90000})
   await page.click(id)
 }
 async function save(label,timeout){
   await page.waitForSelector('#export:visible',{timeout})
   const result=page.waitForEvent('download')
   await page.click('#export')
   const path=join(out,'software-'+label+'.json')
   await (await result).saveAs(path)
   const data=JSON.parse(readFileSync(path))
   console.log(label,data.results,data.resources?.length)
   assert.equal(data.complete,true)
   assert.equal(data.backend,'WebGL 2')
   return data
 }
 if(stationary)await page.click('#start',{timeout:90000})
 else await begin('#long')
 await page.waitForSelector('#hud')
 const session=await page.context().newCDPSession(page)
 const build=await page.getAttribute('meta[name=build]','content')
 console.log({build,version:browser.version(),device:'software WebGL 2',viewport:'360x240',quality:'Low'})
 await page.evaluate(()=>{
   let last=performance.now()
   window.samples=[]
   const tick=t=>{if(t>last)window.samples.push(t-last);last=t;requestAnimationFrame(tick)}
   requestAnimationFrame(tick)
 })
 const start=performance.now()
 for(let n=0;n<=40;n++){
   await page.waitForTimeout(Math.max(0,start+n*30000-performance.now()))
   const {usedSize,backingStorageSize}=await session.send('Runtime.getHeapUsage')
   const {nodes,documents,jsEventListeners}=await session.send('Memory.getDOMCounters')
   const frames=await page.evaluate(()=>window.samples.length)
   const seconds=(performance.now()-start)/1000
   console.log(JSON.stringify({n,seconds,frames,usedSize,backingStorageSize,nodes,documents,jsEventListeners}))
   assert.ok(await page.isVisible('#hud'))
   if(n%20===0)await page.screenshot({path:join(process.env.OUT||tmpdir(),'endurance-'+n+'.jpg')})
 }
 const times=await page.evaluate(()=>window.samples)
 const seconds=times.reduce((a,b)=>a+b,0)/1000
 times.sort((a,b)=>a-b)
 console.log({seconds,fps:times.length/seconds,p95:times[Math.floor(.95*times.length)],max:times.at(-1),over100:times.filter(x=>x>100).length,errors})
 assert.ok(seconds>=1198)
 if(!stationary){
   const long=await save('endurance',90000)
   await page.reload()
   await begin('#quick')
   const quick=await save('weather',450000)
   for(const kind of ['mobile','capable']){
     const check=review(build,kind,quick,long)
     const file=join(out,'software-against-'+kind+'.json')
     writeFileSync(file,JSON.stringify({...check,rig:'VPS SwiftShader software only'},null,2))
     console.log('Software comparison against',kind,check.failures)
     // Preserve performance failures. Reject incomplete or malformed exports.
     assert.deepEqual(check.failures.filter(f=>!f.endsWith('frame budget missed')&&!f.endsWith('repeated stalls over 100 ms')),[])
   }
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
