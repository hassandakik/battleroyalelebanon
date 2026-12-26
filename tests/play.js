import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',args:[
  '--no-sandbox','--enable-unsafe-swiftshader',...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])
]})
import {pathToFileURL} from 'node:url'
try{
 const page=await browser.newPage({viewport:gpu?{width:900,height:540}:{width:390,height:760},hasTouch:!gpu})
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 page.on('console',m=>{if(m.type()==='error'||/validation error/i.test(m.text())){console.error(m.text());errors.push(m.text())}})
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low'})))
 const base=pathToFileURL('dist/Lebanon-Training.html').href
 async function open(url){
   await page.goto(url)
   await page.waitForSelector('#start:enabled')
   console.log(await page.innerText('#info'))
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
   await page.click('#start');await page.waitForSelector('#vitals')
 }
 const shot=name=>page.screenshot({path:'/tmp/'+name+gpu+'.jpg'})
 const action=(key,name)=>gpu?page.keyboard.press(key):page.tap('[data-do="'+name+'"]')
 await open(base)
 await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('Collect'))
 await shot('armed')
 await action('f','take')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.includes('GRIP'))
 await action('b','pack');await shot('bag')
 await action('g','plate')
 await action('v','view')
 assert.equal(await page.inputValue('#viewMode'),'First person')
 await action('b','pack')
 await shot('first')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('50'))
 await page.evaluate(()=>{const r=document.querySelector('#rounds');new MutationObserver(()=>console.log('Magazine',r.textContent)).observe(r,{childList:true})})
 page.on('console',m=>{if(m.text().startsWith('Magazine'))console.log(m.text())})
 if(gpu)await page.keyboard.press('j')
 else await page.tap('#trigger')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.startsWith('23'))
 await action('r','reload')
 await page.waitForFunction(()=>document.querySelector('#rounds').textContent.startsWith('24'))
 await action('c','crouch')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Crouched'))
 await shot('duck')
 console.log('Kit, firing, reload, crouch passed')
 await page.keyboard.press('Escape')
 await open(base+'?area=0')
 await page.keyboard.down('s')
 await page.waitForSelector('#quickRide')
 await page.keyboard.up('s')
 if(gpu)await page.keyboard.press('t')
 else await page.tap('#quickRide')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Driver'))
 await shot('car')
 const cdp=await page.context().newCDPSession(page)
 const touch=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
 if(gpu)await page.keyboard.down('w')
 else {
   const {x,y}=await page.locator('#stick').boundingBox()
   await touch('touchStart',[{id:1,x:x+66,y:y+18}])
 }
 await page.waitForFunction(()=>/Car +[1-9]/.test(document.querySelector('#health').textContent))
 if(gpu){await page.keyboard.up('w');await page.keyboard.down('Space')}
 else {
   await touch('touchEnd')
   const {x,y,width,height}=await page.locator('#trigger').boundingBox()
   await touch('touchStart',[{id:2,x:x+width/2,y:y+height/2}])
 }
 await page.waitForFunction(()=>/Car +0 km/.test(document.querySelector('#health').textContent))
 if(gpu)await page.keyboard.up('Space')
 else await touch('touchEnd')
 console.log('First person, throttle and brake passed')
 await action('n','seat')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('Seat'))
 if(gpu)await page.keyboard.press('t')
 else await page.tap('#quickRide')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('HP'))
 console.log('Entry, seat and exit passed')
 assert.deepEqual(errors,[])
}finally{await browser.close()}
