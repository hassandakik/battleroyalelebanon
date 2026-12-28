// Run after npm run preview:offline. Exercise the real standalone pages.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {readFileSync} from 'node:fs'

const browser=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/chromium',
 args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const introOnly=process.env.INTRO_ONLY==='1'
const file=area=>'dist/Lebanon-'+area+'.html'
const url=area=>introOnly?'https://last961.test/'+area:pathToFileURL(file(area)).href
async function isolateIntro(page,area){
 if(!introOnly)return
 const html=readFileSync(file(area),'utf8').replace(/<script type="module">[\s\S]*?<\/script>/g,'')
 await page.route(url(area),route=>route.fulfill({contentType:'text/html',body:html}))
}
try{
 for(const [area,viewport,method] of [
   ['Training',{width:1280,height:720},'click'],
   ['Training',{width:390,height:844},'escape'],
   ['South',{width:720,height:360},'timeout']
 ]){
   const page=await browser.newPage({viewport,offline:true,hasTouch:viewport.width===390})
   await isolateIntro(page,area)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.addInitScript(freeze=>{
     if(freeze){
       // Startup can occupy the main thread longer than the ident fallback.
       // The timeout case below still exercises the unmodified timer.
       const schedule=window.setTimeout
       window.setTimeout=function(callback,delay,...args){
         if(delay===2450){
           window.setTimeout=schedule
           delay=60000
         }
         return schedule.call(window,callback,delay,...args)
       }
     }
     // Observe before the heavyweight game module is executed. The record
     // survives a fast animation or a main-thread stall during game boot.
     const observer=new MutationObserver(()=>{
       const intro=document.getElementById('brandIntro')
       const panel=document.getElementById('panel')
       if(!intro||!panel||intro.hidden||!panel.inert)return
       const title=intro.querySelector('.intro-name')
       const range=document.createRange();range.selectNodeContents(title)
       const rect=range.getBoundingClientRect()
       window.brandStart={hidden:intro.hidden,inert:panel.inert,left:rect.left,right:rect.right,width:innerWidth}
       // The 2.4 s ident can end before a fast GPU machine delivers the input.
       if(freeze)intro.style.animationPlayState='paused'
       observer.disconnect()
     })
     observer.observe(document,{subtree:true,childList:true,attributes:true})
     localStorage.setItem('brl.preferences.1',JSON.stringify({quality:'Low',period:'Noon'}))
   },method!=='timeout')
   await page.goto(url(area),{waitUntil:'commit'})
   await page.waitForFunction(()=>window.brandStart)
   const start=await page.evaluate(()=>window.brandStart)
   assert.equal(start.hidden,false)
   assert.equal(start.inert,true)
   assert.ok(start.left>=-1&&start.right<=start.width+1)
   if(method==='click')await page.click('#skipIntro')
   if(method==='escape')await page.keyboard.press('Escape')
   await page.waitForSelector('#brandIntro',{state:'hidden',timeout:8000})
   assert.equal(await page.locator('#panel').evaluate(el=>el.inert),false)
   assert.match(await page.title(),/^LAST 961/)
   assert.match(await page.locator('#home h1').innerText(),/^LAST 961$/)
   if(!introOnly){
     await page.waitForSelector('#start:enabled',{timeout:60000})
     assert.match(await page.innerText('#info'),/WebGL 2/)
   }
   if(method==='click'){
     await page.reload({waitUntil:'domcontentloaded'})
     assert.equal(await page.locator('#brandIntro').isHidden(),true)
     assert.equal(await page.evaluate(()=>window.brandStart),undefined)
     assert.equal(await page.locator('#panel').evaluate(el=>el.inert),false)
   }
   assert.deepEqual(errors,[])
   console.log(area,viewport,method,'passed')
   await page.close()
 }
 const page=await browser.newPage({offline:true,reducedMotion:'reduce'})
 await isolateIntro(page,'Training')
 await page.goto(url('Training'),{waitUntil:'domcontentloaded'})
 assert.equal(await page.locator('#brandIntro').isHidden(),true)
 assert.equal(await page.locator('#panel').evaluate(el=>el.inert),false)
 await page.close()
 console.log('Reduced motion passed')
}finally{await browser.close()}
