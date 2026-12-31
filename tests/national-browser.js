import {chromium} from 'playwright'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {local} from '../server/local.js'

const host=local()
await once(host,'listening')
const base='http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html'
const gpu=process.env.GPU==='1'
const battleArea=Number(process.env.BATTLE_AREA||212)
assert.ok(Number.isInteger(battleArea)&&battleArea>=200&&battleArea<227)
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const p=await browser.newPage({viewport:{width:720,height:440}})
 const shot=name=>p.screenshot({path:join(process.env.OUT||tmpdir(),'national-'+name+'.jpg')})
 p.setDefaultTimeout(90000)
 const errors=[]
 let requests=0
 p.on('request',r=>{if(r.url()===new URL('/lebanon.bin',base).href)requests++})
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/invalid shader|failed to compile|validation error|invalid_operation/i.test(m.text()))errors.push(m.text())})
 await p.addInitScript(weather=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon',weather})),process.env.WEATHER||'Clear')
 // Hold the initial module seed for a reproducible approach, then restore
 // the real clock before play. No production test hook.
 if(process.env.SEED){
   const seed=Number(process.env.SEED)
   assert.ok(Number.isInteger(seed)&&seed>=0&&seed<=0xffffffff)
   await p.addInitScript(seed=>{const now=Date.now;Date.now=()=>seed;window.restoreTestClock=()=>Date.now=now},seed)
 }
 await p.goto(base)
 await p.click('#explore')
 assert.equal(await p.locator('#location option').evaluateAll(list=>list.filter(el=>+el.value>=200).length),27)
 assert.equal(requests,0)
 await p.selectOption('#location','208')
 await shot('atlas')
 await p.click('#travel')
 await p.waitForURL('**/*area=208')
 await p.waitForSelector('#start:enabled')
 assert.equal(requests,1)
 assert.match(await p.textContent('#destination'),/Tripoli/)
 await p.click('#start')
 await p.waitForSelector('#hud')
 await p.waitForFunction(()=>document.querySelector('#address').textContent.includes('Tripoli'))
 await shot('tripoli')
 console.log(await p.textContent('#address'))
 await p.goto(base+'?area='+battleArea)
 await p.waitForSelector('#royale:enabled')
 assert.equal(requests,2)
 assert.match(await p.textContent('#info'),gpu?/WebGPU/:/WebGL 2/)
 await p.evaluate(()=>window.restoreTestClock?.())
 await p.click('#royale')
 await p.waitForSelector('#bail:visible')
 await shot('transport-'+battleArea)
 await p.keyboard.press('Space')
 await p.waitForFunction(()=>/100 alive[^]*Free fall/.test(document.querySelector('#matchStatus').textContent))
 await shot('battle-'+battleArea)
 console.log(await p.textContent('#matchStatus'))
 if(['Rain','Fog'].includes(process.env.WEATHER)){
   await p.waitForFunction(()=>{
     const m=document.querySelector('#matchStatus').textContent.match(/Parachute · (\d+) m/)
     return m&&+m[1]<=30
   },null,{timeout:90000})
   await shot('battle-'+battleArea+'-chute')
   await p.waitForFunction(()=>!/(Free fall|Parachute)/.test(document.querySelector('#matchStatus').textContent),null,{timeout:90000})
   await shot('battle-'+battleArea+'-landed')
   const health=await p.textContent('#health')
   assert.match(health,/HP 100\b/)
   console.log(process.env.WEATHER+' descent and touchdown',await p.textContent('#matchStatus'),health)
 }
 assert.deepEqual(errors,[])
 await p.route('**/lebanon.bin',route=>route.fulfill({status:200,body:'truncated'}))
 await p.goto(base+'?area=223')
 await p.getByText('Lebanon map unavailable.',{exact:false}).waitFor()
 await p.click('#course')
 await p.waitForSelector('#start:enabled')
 assert.match(await p.textContent('#start'),/Enter training/)
 console.log('On-demand loading, exploration, battle and corrupt map recovery passed')
}finally{await browser?.close();host.closeAllConnections();host.close()}
