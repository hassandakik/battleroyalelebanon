import assert from 'node:assert/strict'
import {once} from 'node:events'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {local} from '../server/local.js'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox','--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
let host
try{
 const page=await browser.newPage({viewport:{width:640,height:400},hasTouch:true,reducedMotion:'reduce'})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(denied=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',shadows:'Off'}))
   if(denied)Navigator.prototype.getGamepads=()=>{throw new DOMException('Gamepad access denied','SecurityError')}
 },process.env.DENY_GAMEPAD==='1')
 const focus=selector=>page.waitForFunction(selector=>document.activeElement.matches(selector),selector,{timeout:10000})
 const press=async(selector,key='Enter')=>{
   await page.locator(selector).focus()
   await page.keyboard.press(key)
 }
 const ready=async(url)=>{
   await page.goto(url+'?area=9')
   await page.waitForSelector('#royale:enabled',{timeout:90000})
   assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 }
 await ready(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await press('#royale')
 await page.waitForSelector('#bail:visible')
 await focus('#view canvas')
 await page.keyboard.press('Tab')
 await focus('#bail')
 await page.keyboard.press('Tab')
 await focus('#pause')
 await page.keyboard.press('Shift+Tab')
 await focus('#bail')
 await page.keyboard.down('o')
 assert.equal(await page.locator('#scores').isVisible(),true)
 await page.keyboard.up('o')
 assert.equal(await page.locator('#scores').isHidden(),true)
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Free fall'))
 await focus('#view canvas')
 await page.keyboard.press('Space')
 await page.waitForFunction(()=>document.querySelector('#matchStatus').textContent.includes('Parachute'))
 await page.keyboard.down('o')
 assert.equal(await page.locator('#scores').isVisible(),true)
 await page.keyboard.press('Escape')
 await focus('#start')
 assert.equal(await page.textContent('#start'),'Resume')
 await page.keyboard.press('Enter')
 await focus('#view canvas')
 assert.equal(await page.locator('#scores').isHidden(),true)
 await page.keyboard.up('o')
 console.log('Offline district drop, parachute, pause and resume passed')

 host=local(0)
 await once(host,'listening')
 await ready('http://127.0.0.1:'+host.address().port+'/Lebanon-Training.html')
 await press('#online')
 await focus('#headline')
 await press('#private')
 await page.waitForSelector('#launch:visible')
 await press('#launch')
 await page.waitForSelector('#bail:visible',{timeout:90000})
 await focus('#view canvas')
 await page.keyboard.press('Escape')
 await page.waitForSelector('#continue:visible')
 await focus('#continue')
 await page.keyboard.press('Enter')
 await focus('#view canvas')
 await page.waitForSelector('#bail:visible')
 await page.locator('#bail').focus()
 await page.waitForSelector('#bail',{state:'hidden',timeout:30000})
 await focus('#view canvas')
 await page.keyboard.press('Escape')
 await focus('#continue')
 if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/district-room-focus-'+gpu+'.jpg'})
 await press('#leaveRoom')
 await focus('#headline')
 await press('#backBattle')
 await focus('#online')

 await page.goto(pathToFileURL('dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled',{timeout:90000})
 await press('#open')
 await page.selectOption('#viewMode','First person')
 await press('#back')
 await press('#start')
 await focus('#view canvas')
 await page.waitForFunction(()=>/Loot nearby|Collect/.test(document.querySelector('#message').textContent))
 await page.keyboard.press('j')
 await page.waitForFunction(()=>document.querySelector('#start').textContent.includes('Eliminated'),null,{timeout:60000})
 await focus('#reset')
 await page.keyboard.press('Enter')
 await focus('#view canvas')
 await page.waitForFunction(()=>document.querySelector('#health').textContent.includes('HP 100'))
 assert.deepEqual(errors,[])
 console.log('Private district room and training restart keyboard focus passed',browser.version(),{gpu})
}finally{
 await browser.close()
 host?.close();host?.closeAllConnections()
}
