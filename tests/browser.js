import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
try{
 const page=await browser.newPage({viewport:gpu?{width:960,height:540}:{width:390,height:844},hasTouch:!gpu})
 const errors=[]
 page.on('pageerror',e=>{console.error(e);errors.push(e)})
 page.on('console',m=>{if(m.type()==='error'){console.log(m.text());errors.push(m.text())}})
 const open=async()=>{
   await page.goto(process.env.URL||'http://localhost:5173/index.html')
   await page.waitForSelector('#start:enabled',{timeout:20000})
   const info=await page.innerText('#info')
   console.log(info)
   assert.ok(info.includes(gpu?'WebGPU':'WebGL 2'))
 }
 await open()
 await page.waitForTimeout(500);assert.match(await page.innerText('#start'),/Enter training/i);await page.screenshot({path:(process.env.OUT||'/tmp')+'/roof'+gpu+'.jpg'})
 await page.click('#open')
 await page.selectOption('#quality','Low')
 await page.check('#stats')
 await page.click('#back')
 await open()
 assert.match(await page.innerText('#info'),/Low/)
 await page.click('#start')
 await page.waitForSelector('#hud')
 await page.keyboard.down('w')
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('#metrics').textContent.includes('FPS'))
 await page.keyboard.up('w')
 if(!gpu){
   await page.waitForSelector('#stick')
   await page.tap('#jump')
   await page.tap('#pause')
 }else await page.keyboard.press('Escape')
 await page.waitForSelector('#reset')
 await page.click('#reset')
 await page.keyboard.press('Escape')
 await page.click('#exit')
 assert.match(await page.innerText('#start'),/Enter training/i)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
