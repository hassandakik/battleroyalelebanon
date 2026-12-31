// Observe reflected HUD attributes in the packaged Rooftops game.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
const gpu=process.env.GPU==='1'
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--enable-unsafe-swiftshader',
 ...(gpu?['--enable-unsafe-webgpu','--use-angle=swiftshader','--enable-features=Vulkan','--disable-vulkan-surface']:['--disable-webgpu'])]})
try{
 const page=await browser.newPage({viewport:{width:568,height:320},hasTouch:true,offline:true,reducedMotion:'reduce'})
 page.setDefaultTimeout(90000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',mode:'Touch'})))
 await page.goto(pathToFileURL(process.env.TRAINING_PAGE||'dist/Lebanon-Training.html').href)
 await page.waitForSelector('#start:enabled')
 assert.match(await page.innerText('#info'),gpu?/WebGPU/:/WebGL 2/)
 const ammo=page.locator('#ammo'),reload=page.locator('#arenaReload'),trigger=page.locator('#shoot')
 const start=async format=>{
   await page.click('#battle')
   await page.selectOption('#format',format)
   await page.selectOption('#skill','Easy')
   await page.click('#solo')
 }
 const snapshot=name=>process.env.OUT&&page.screenshot({path:process.env.OUT+'/'+name+'-'+gpu+'.png'})
 async function stableHud(stage){
   const {counts,beganHidden,endedHidden}=await page.evaluate(async()=>{
     const reload=document.getElementById('arenaReload'),mic=document.getElementById('micLive')
     const counts={reloadHidden:0,reloadDisabled:0,micHidden:0}
     const beganHidden=reload.hidden
     const observer=new MutationObserver(records=>{
       for(const {target,attributeName} of records){
         if(target===mic)counts.micHidden++
         else if(attributeName==='hidden')counts.reloadHidden++
         else counts.reloadDisabled++
       }
     })
     observer.observe(reload,{attributeFilter:['hidden','disabled']})
     observer.observe(mic,{attributeFilter:['hidden']})
     for(let i=0;i<12;i++)await new Promise(resolve=>requestAnimationFrame(resolve))
     observer.disconnect()
     return {counts,beganHidden,endedHidden:reload.hidden}
   })
   console.log(browser.version(),stage,counts)
   assert.equal(beganHidden,stage==='gliding')
   // A slow renderer can reach touchdown during the gliding sample.
   const touchdown=beganHidden&&!endedHidden
   assert.deepEqual(counts,{reloadHidden:Number(touchdown),reloadDisabled:0,micHidden:0})
 }
 await start('FFA')
 await ammo.filter({hasText:'24 rounds'}).waitFor()
 await stableHud('grounded')
 assert.equal(await reload.isVisible(),true)
 assert.equal(await reload.isDisabled(),true)
 assert.equal(await page.isVisible('#micLive'),false)
 await trigger.tap()
 await reload.and(page.locator(':enabled')).waitFor()
 await reload.tap()
 await ammo.filter({hasText:'Reloading'}).waitFor()
 assert.equal(await reload.isDisabled(),true)
 await snapshot('reload')
 await ammo.filter({hasText:'24 rounds'}).waitFor()
 assert.equal(await reload.isDisabled(),true)
 await page.click('#roundPause')
 await page.click('#backBattle')
 await start('Royale')
 await trigger.filter({hasText:'Chute'}).waitFor()
 assert.equal(await reload.isVisible(),false)
 await trigger.tap()
 await page.locator('#roundStatus').filter({hasText:'Gliding'}).waitFor()
 await stableHud('gliding')
 if(await reload.isHidden())await snapshot('gliding')
 await trigger.filter({hasText:'Fire'}).waitFor()
 assert.equal(await reload.isVisible(),true)
 assert.equal(await reload.isDisabled(),true)
 await snapshot('landing')
 assert.deepEqual(errors,[])
 console.log('Rooftops Reload controls passed firing, reload, descent and landing')
}finally{await browser.close()}
