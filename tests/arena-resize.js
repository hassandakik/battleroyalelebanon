import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'

const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const landscape={width:440,height:320},portrait={width:320,height:440}
 const page=await browser.newPage({viewport:landscape,hasTouch:true,offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch',weather:'Clear'})))
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const click=id=>page.locator('#'+id).evaluate(button=>button.click())
 const canvas=page.locator('#view canvas')
 const viewport=async size=>{
   await page.setViewportSize(size)
   await page.waitForFunction(({width,height})=>{
     const canvas=document.querySelector('#view canvas')
     return canvas.clientWidth===width&&canvas.clientHeight===height&&(canvas.width>canvas.height)===(width>height)
   },size)
   await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))))
 }
 const capture=async name=>{
   // Observe the scene under the menu without toggling its lifecycle.
   const style=await page.addStyleTag({content:'#panel{opacity:0}'})
   const shot=await canvas.screenshot()
   await style.evaluate(el=>el.remove())
   if(process.env.OUT)writeFileSync(process.env.OUT+'/'+name+'-'+gpu+'.png',shot)
   assert.ok(shot.length>6000,name+' should have a rendered scene')
   return shot
 }
 const initial=await capture('training')
 await click('battle')
 const backdrop=await capture('lobby-before')
 assert.ok(!initial.equals(backdrop),'the arena lobby should display the arena')
 await viewport(portrait)
 await capture('lobby-portrait')
 await viewport(landscape)
 const returned=await capture('lobby-after')

 await page.selectOption('#format','FFA')
 await page.selectOption('#skill','Easy')
 await click('solo')
 await page.locator('#ammo').filter({hasText:'24 rounds'}).waitFor()
 await click('roundPause')
 await page.waitForSelector('#resumeSolo:visible')
 const round=await capture('pause-before')
 const stay=await page.textContent('#roundStatus')
 await viewport(portrait)
 await page.evaluate(()=>dispatchEvent(new Event('pageshow')))
 await capture('pause-portrait')
 await viewport(landscape)
 const resized=await capture('pause-after')
 assert.equal(await page.textContent('#roundStatus'),stay,'resizing should not advance the paused round')
 assert.equal(await page.locator('#resumeSolo:focus').count(),1)
 await click('resumeSolo')
 await page.waitForSelector('#combatHUD:visible')
 await page.tap('#shoot')
 await page.locator('#ammo').filter({hasText:'23 rounds'}).waitFor()
 await click('roundPause')
 await click('backBattle')
 const restored=await capture('training-restored')
 await viewport(portrait)
 await viewport(landscape)
 const restoredAfter=await capture('training-restored-after')
 assert.ok(!round.equals(restored),'returning to Training must leave the arena view')
 assert.equal(restored.equals(restoredAfter),true,'Training camera should stay stable after returning from the arena')
 assert.deepEqual(errors,[])
 assert.equal(backdrop.equals(returned),true,'arena lobby lost its camera after resize')
 assert.equal(round.equals(resized),true,'paused arena lost its camera after resize')
 console.log(browser.version(),{gpu,lobbyUnchanged:true,roundUnchanged:true,trainingRestored:true})
}finally{await browser.close()}
