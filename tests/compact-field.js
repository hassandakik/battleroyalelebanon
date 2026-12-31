import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
const offline=process.env.OFFLINE_PAGE||'dist/Lebanon-Training.html'
const baseline=process.env.HUD_BASELINE==='1'
try{
 const page=await browser.newPage({viewport:{width:360,height:250},hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',stats:true}))
   const frame=window.requestAnimationFrame.bind(window)
   window.requestAnimationFrame=callback=>frame(function render(now){
     if(window.holdNoticeFrame)frame(render)
     else callback(now)
   })
 })
 await page.goto(pathToFileURL(offline).href+'?area=9')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.tap('#start')
 await page.waitForSelector('#vitals:visible')
 async function check(state){
   const report=await page.evaluate(()=>{
     const bounds=id=>document.getElementById(id).getBoundingClientRect()
     const points=['vitals','reticle','radar','address','stick','trigger','jump','actions','zoom','message']
     const box=Object.fromEntries(points.map(id=>[id,bounds(id).toJSON()]))
     const crosses=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom
     return {rounds:document.getElementById('rounds').textContent,
       gap:box.reticle.top-box.vitals.bottom,
       centered:box.reticle.x+box.reticle.width/2===innerWidth/2&&box.reticle.y+box.reticle.height/2===innerHeight/2,
       overlaps:points.filter(id=>id!=='vitals'&&crosses(box.vitals,box[id])),
       opticCoversSight:crosses(box.zoom,box.reticle)}
   })
   console.log(state,report)
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/'+state+'-'+gpu+'.jpg'})
   assert.ok(report.centered,'sight must stay centered')
   assert.deepEqual(report.overlaps,[])
   assert.ok(report.gap>=2,'vitals should sit clear of the sight')
   assert.equal(report.opticCoversSight,false)
 }
 async function steadyVisibility(state){
   const result=await page.evaluate(async()=>{
     const ids=['watchNext','bail','playUI','reticle','actions','trigger','zoom','jump','footActions','wheelActions','ride','quickRide']
     const counts={}
     const observer=new MutationObserver(records=>{
       for(const {target} of records)counts[target.id]=(counts[target.id]||0)+1
     })
     for(const id of ids)observer.observe(document.getElementById(id),{attributes:true,attributeFilter:['hidden']})
     for(let i=0;i<12;i++)await new Promise(requestAnimationFrame)
     observer.disconnect()
     return counts
   })
   console.log(state,'visibility writes in 12 frames',result)
   if(baseline)assert.ok(result.watchNext>=10&&result.wheelActions>=10)
   else assert.deepEqual(result,{},'an unchanged HUD should not rewrite visibility')
 }
 await check('ready')
 await steadyVisibility('ready')
 await page.tap('[data-do="take"]')
 await page.waitForSelector('#zoom:visible')
 await page.tap('#zoom')
 await page.waitForSelector('#reticle.scoped')
 await check('optic')
 await steadyVisibility('optic')
 await page.tap('#trigger')
 await page.waitForFunction(()=>/^23\s*\//.test(document.querySelector('#rounds').textContent))
 await page.tap('[data-do="reload"]')
 await page.waitForSelector('#reticle[data-task=reload]')
 await check('reload')
 await page.waitForFunction(()=>/^24\s*\//.test(document.querySelector('#rounds').textContent)&&!document.querySelector('#rounds').textContent.includes('Reload'))
 await page.setViewportSize({width:420,height:270})
 await check('resized')
 // Substitute safe-area values in the packaged CSS for a simulated cutout.
 await page.evaluate(()=>{
   const hudStyle=[...document.querySelectorAll('style')].find(style=>style.textContent.includes('#reticle{'))
   hudStyle.textContent=hudStyle.textContent.replace(/env\(safe-area-inset-(left|right|top|bottom)\)/g,
     (_,edge)=>({left:'36px',right:'36px',top:'0px',bottom:'21px'})[edge])
   document.getElementById('touchSize').value='Compact'
 })
 await check('cutout')
 await page.setViewportSize({width:360,height:250})
 if(process.env.OUT)await page.evaluate(()=>{
   const message=document.getElementById('message')
   const observer=new MutationObserver(()=>{
     if(message.textContent!=='Face a low obstacle at arm’s length')return
     window.holdNoticeFrame=true
     observer.disconnect()
   })
   observer.observe(message,{childList:true,characterData:true,subtree:true})
 })
 await page.tap('[data-do="vault"]')
 await page.waitForFunction(()=>document.getElementById('message').textContent==='Face a low obstacle at arm’s length',null,{polling:50})
 const noticeGap=await page.evaluate(()=>{
   const message=document.getElementById('message')
   const action=document.querySelector('#footActions button').getBoundingClientRect()
   return {gap:action.top-message.getBoundingClientRect().bottom,
     fits:message.scrollWidth<=message.clientWidth}
 })
 assert.ok(noticeGap.gap>=1)
 assert.ok(noticeGap.fits)
 console.log('vault feedback',noticeGap)
 if(process.env.OUT){
   await page.screenshot({path:process.env.OUT+'/notice-'+gpu+'.jpg'})
   await page.evaluate(()=>{window.holdNoticeFrame=false})
 }
 await page.setViewportSize({width:420,height:270})
 await page.tap('#pause')
 await page.waitForSelector('#panel:visible')
 await page.tap('#start')
 await check('resumed')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
