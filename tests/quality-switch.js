import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
import {pathToFileURL} from 'node:url'

// The first rendered frame must be Low to exercise lazy shadow allocation.
try{
 const page=await browser.newPage({viewport:{width:800,height:480}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{
   if(m.type()==='error'||/validation error|invalid shader|destroyed texture|invalid_operation|deleted object/i.test(m.text()))errors.push(m.text())
 })
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',weather:'Clear'})))
 const url=pathToFileURL('dist/Lebanon-Training.html')
 url.searchParams.set('area','0')
 await page.goto(url.href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU.*Low/:/WebGL 2.*Low/)
 async function capture(tier){
   if(tier){
     await page.click('#open')
     await page.selectOption('#quality',tier)
     await page.click('#back')
     assert.ok((await page.innerText('#info')).includes(tier))
   }
   await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
   // Exclude the menu and its keyboard focus ring.
   const shot=await page.screenshot({clip:{x:510,y:0,width:290,height:480}})
   assert.ok(shot.length>2500)
   return shot
 }
 // Streamed scenery settles after the menu is enabled. Start from a stable frame.
 let first=await capture()
 for(let i=0;i<20;i++){
   await page.waitForTimeout(250)
   const next=await capture()
   if(first.equals(next))break
   first=next
 }
 for(const tier of ['High','Medium']){
   assert.ok(!first.equals(await capture(tier)))
   assert.ok(first.equals(await capture('Low')),'district image failed to restore after '+tier)
 }
 await page.click('#start')
 await page.waitForSelector('#radar')
 assert.deepEqual(errors,[])
 console.log('Standalone district restored after High and Medium, then entered play',gpu)
}finally{await browser.close()}
