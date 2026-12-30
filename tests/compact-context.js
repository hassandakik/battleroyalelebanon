// Move through actual Downtown practice and use the short-screen touch buttons.
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:360,height:250},hasTouch:true,offline:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',period:'Noon'})))
 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href+'?area=0')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 await page.evaluate(()=>{
   const css=[...document.querySelectorAll('style')].find(e=>e.textContent.includes('#reticle{'))
   css.textContent=css.textContent.replace(/env\(safe-area-inset-(left|right|top|bottom)\)/g,
     (_,edge)=>({left:'36px',right:'36px',top:'0px',bottom:'21px'})[edge])
 })
 await page.tap('#start')
 const find=async(key,selector)=>{
   await page.keyboard.down(key)
   try{await page.waitForSelector(selector,{timeout:60000})}
   finally{await page.keyboard.up(key)}
 }
 const snapshot=async(id,name)=>{
   const info=await page.locator('#'+id).evaluate(el=>{
     const {x,y,width,height}=el.getBoundingClientRect()
     const first=document.querySelector((document.getElementById('footActions').hidden?'#wheelActions':'#footActions')+' button')
     return {label:el.textContent,x,y,width,height,row:first.getBoundingClientRect().top,
       reachable:document.elementFromPoint(x+width/2,y+height/2)?.closest('button')===el}
   })
   assert.ok(info.reachable&&info.width>=40&&info.height>=40,JSON.stringify(info))
   assert.ok(Math.abs(info.y-info.row)<1,JSON.stringify(info))
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/'+name+(gpu?'-gpu':'-gl')+'.jpg'})
   console.log(name,info)
 }
 await find('w','#use:visible')
 assert.equal(await page.locator('#use').textContent(),'Open')
 await snapshot('use','open-prompt')
 await page.tap('#use')
 await page.waitForFunction(()=>document.getElementById('use').textContent==='Close')
 await snapshot('use','open-door')
 await page.tap('#use')
 const closeResult=await(await page.waitForFunction(()=>{
   const label=document.getElementById('use').textContent
   return label==='Open'||label==='Step clear'?label:false
 },null,{polling:50})).jsonValue()
 if(closeResult==='Step clear'){
   await page.keyboard.down('s')
   try{await page.waitForTimeout(260)}finally{await page.keyboard.up('s')}
   await page.waitForFunction(()=>document.getElementById('use').textContent==='Close')
   await page.tap('#use')
   await page.waitForFunction(()=>document.getElementById('use').textContent==='Open')
 }
 console.log('Door close response',closeResult)
 await find('s','#quickRide:visible')
 assert.equal(await page.locator('#quickRide').textContent(),'Ride')
 await snapshot('quickRide','ride-prompt')
 await page.tap('#quickRide')
 await page.waitForFunction(()=>document.getElementById('health').textContent.includes('Driver'))
 assert.ok(await page.locator('#vitals').evaluate(card=>{
   const range=document.createRange()
   range.selectNodeContents(document.getElementById('rounds'))
   const text=range.getBoundingClientRect(),box=card.getBoundingClientRect()
   return text.left>=box.left&&text.right<=box.right
 }),'brake guidance must fit within its card')
 await snapshot('quickRide','driver')
 await page.tap('#quickRide')
 await page.waitForFunction(()=>document.getElementById('health').textContent.startsWith('HP '))
 assert.deepEqual(errors,[])
 console.log('Door open/close, vehicle entry/exit, and compact touch targets passed')
}finally{await browser.close()}
