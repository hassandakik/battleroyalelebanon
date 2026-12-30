import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:560,height:380},offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const session=await page.context().newCDPSession(page)
 const pen=(type,x,y,button,buttons)=>session.send('Input.dispatchMouseEvent',
   {type,x,y,button,buttons,pointerType:'pen'})
 const magazine=()=>page.locator('#ammo').evaluate(el=>parseInt(el.textContent.split('/')[1]))
 const waitForRound=before=>page.waitForFunction(n=>parseInt(document.getElementById('ammo').textContent.split('/')[1])<n,before,{timeout:10000})
 const settle=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 for(const label of ['canvas','Fire']){
   await page.click('#battle')
   await page.selectOption('#format','FFA')
   await page.selectOption('#skill','Easy')
   await page.click('#solo')
   await page.waitForSelector('#shoot:visible')
   const fire=await page.locator('#shoot').boundingBox()
   const [x,y]=label==='canvas'?[220,155]:[Math.round(fire.x+fire.width/2),Math.round(fire.y+fire.height/2)]
   await page.waitForFunction(()=>document.getElementById('ammo').textContent.includes('24 rounds'))
   await pen('mousePressed',x,y,'left',1)
   await waitForRound(24)
   await pen('mousePressed',x,y,'right',3)
   await pen('mouseReleased',x,y,'left',2)
   await settle()
   const stopped=await magazine()
   assert.ok(stopped>4,'magazine must have rounds left to detect continued Fire')
   await pen('mouseMoved',x-8,y,'none',2)
   await page.waitForTimeout(650)
   await settle()
   assert.equal(await magazine(),stopped,label+' kept firing after pen tip release')
   await pen('mousePressed',x,y,'left',3)
   await waitForRound(stopped)
   await pen('mouseReleased',x,y,'right',1)
   await waitForRound(await magazine())
   await pen('mouseReleased',x,y,'left',0)
   await settle()
   const released=await magazine()
   assert.ok(released>0,'magazine must have rounds left to detect Fire during hover')
   await pen('mouseMoved',x-8,y,'none',0)
   await page.waitForTimeout(450)
   await settle()
   assert.equal(await magazine(),released,label+' fired during pen hover')
   console.log(label+' passed independent pen tip and barrel release', {stopped,released})
   if(process.env.OUT)await page.screenshot({path:process.env.OUT+'/arena-pen-'+label+'.png'})
   if(label==='canvas'){
     await page.click('#roundPause')
     await page.click('#backBattle')
   }
 }
 assert.deepEqual(errors,[])
 console.log(browser.version(),{gpu})
}finally{await browser.close()}
