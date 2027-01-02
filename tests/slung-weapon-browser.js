// Observe the actual match's local and remote stow submissions through a
// test-only Vite transform; no debug endpoint or runtime test hook is shipped.
import {createServer} from 'vite'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
const gpu=process.env.GPU==='1',out=process.env.OUT||tmpdir()+'/slung-match'
mkdirSync(out,{recursive:true})
const replace=(code,from,to)=>{
 assert.ok(code.includes(from),'instrumentation marker missing: '+from)
 return code.replace(from,to)
}
const server=await createServer({server:{host:'127.0.0.1',port:0},plugins:[{
 name:'slung-submission-fixture',transform(code,id){
   if(id.endsWith('/src/main.js'))return replace(code,'  const mate=game?.draw','  window.localSling=avatar.sling\n  const mate=game?.draw')
   if(id.endsWith('/src/theatre.js')){
     code=replace(code,'   straps.begin()','   window.slingCalls=[];straps.begin()')
     return replace(code,'   straps.end()','   straps.end();window.slingReport={own:window.slingCalls.filter(c=>c.own).map(c=>c.kind),total:window.slingCalls.length,loops:straps.mesh.count}')
   }
   if(id.endsWith('/src/models.js'))return replace(code,'    strap?.add(matrix)','    strap?.add(matrix);window.slingCalls?.push({own:anchor===window.localSling,kind})')
 }
}]})
await server.listen()
let browser
try{
 browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader',
   ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
 const page=await browser.newPage({viewport:{width:900,height:540},reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text())||/validation error|invalid renderpipeline/i.test(m.text()))errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Keyboard',period:'Noon',viewMode:'Third person'})))
 await page.goto(server.resolvedUrls.local[0]+'index.html?area=0&mode=Sabotage3D')
 await page.waitForSelector('#royale:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.click('#royale')
 await page.waitForFunction(()=>/Round 1\nBuy/.test(document.querySelector('#matchStatus').textContent))
 const check=async(expected,name,shot=false)=>{
   await page.waitForFunction(expected=>{const r=window.slingReport;return r&&JSON.stringify(r.own)===JSON.stringify(expected)&&r.total===r.loops},expected)
   const report=await page.evaluate(()=>({...window.slingReport}))
   console.log(name,report)
   if(shot)await page.screenshot({path:out+'/'+name+'.png'})
 }
 await check([],'pistol-only')
 await page.keyboard.press('f')
 await page.waitForSelector('#shop:visible')
 await page.locator('#shopList button:visible',{hasText:/^SMG/}).click()
 await page.waitForFunction(()=>/SMG/.test(document.querySelector('#rounds').textContent))
 if(await page.isVisible('#packDone'))await page.click('#packDone')
 await page.waitForSelector('#pack',{state:'hidden'})
 await check([],'smg-held')
 await page.keyboard.press('4')
 await page.waitForFunction(()=>/PISTOL/.test(document.querySelector('#rounds').textContent))
 await check(['smg'],'smg-stowed',true)
 await page.keyboard.press('v')
 await page.waitForFunction(()=>document.querySelector('#viewMode').value==='First person')
 await check([],'first-person',true)
 await page.keyboard.press('v')
 await page.waitForFunction(()=>document.querySelector('#viewMode').value==='Third person')
 await check(['smg'],'third-person-restored')
 await page.keyboard.press('1')
 await page.waitForFunction(()=>/SMG/.test(document.querySelector('#rounds').textContent))
 await check([],'smg-returned')
 await page.keyboard.press('Escape')
 await page.waitForSelector('#reset:visible')
 await page.click('#reset')
 await page.waitForFunction(()=>/Round 1\nBuy/.test(document.querySelector('#matchStatus').textContent)&&/PISTOL/.test(document.querySelector('#rounds').textContent))
 await check([],'restart')
 assert.deepEqual(errors,[])
 console.log(browser.version(),'local stow, view switch, and reset passed')
}finally{await browser?.close();await server.close()}
