// A phone held upright is offered landscape in the menu, the first tap asks
// the browser for it, and the menu and battle fit a phone turned sideways.
// The browser's own full screen and orientation calls are stand-ins here:
// headless Chromium has no screen to turn.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {tmpdir} from 'node:os'
const browser=await chromium.launch({...(process.env.CHROME?{executablePath:process.env.CHROME}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader','--disable-webgpu']})
const url=pathToFileURL('dist/Lebanon-Training.html').href+'?area=0'
const out=process.env.OUT||tmpdir()
async function open(viewport,{refuse=false,prefs={}}={}){
 const page=await browser.newPage({viewport,hasTouch:true,isMobile:true})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.stack))
 await page.addInitScript(({refuse,prefs})=>{
   localStorage.setItem('brl.preferences.1',JSON.stringify({period:'Noon',quality:'Low',fieldVolume:'0',...prefs}))
   window.asked=[]
   Element.prototype.requestFullscreen=function(o){asked.push('full '+o?.navigationUI);return Promise.resolve()}
   ScreenOrientation.prototype.lock=function(way){asked.push('lock '+way);return refuse?Promise.reject(new DOMException('no','NotSupportedError')):Promise.resolve()}
   ScreenOrientation.prototype.unlock=function(){asked.push('unlock')}
 },{refuse,prefs})
 await page.goto(url)
 await page.waitForSelector('#royale:enabled',{timeout:120000})
 return {page,errors,asked:()=>page.evaluate(()=>asked)}
}
// Every visible control is on the screen or can be scrolled to, and nothing
// makes the page wider than the screen.
const fits=page=>page.evaluate(()=>{
 const bad=[],W=innerWidth,H=innerHeight
 if(document.scrollingElement.scrollWidth>W+1)bad.push('page is '+document.scrollingElement.scrollWidth+' wide')
 for(const el of document.querySelectorAll('button,select,input,summary')){
   if(!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue
   const r=el.getBoundingClientRect()
   if(!r.width||!r.height)continue
   let p=el.parentElement,scrolls=false
   for(;p;p=p.parentElement)if(/auto|scroll/.test(getComputedStyle(p).overflowY)&&p.scrollHeight>p.clientHeight+1){scrolls=true;break}
   const name=el.id||el.textContent.trim().slice(0,20)
   if(r.left<-1||r.right>W+1)bad.push(name+' is off the side')
   else if((r.top<-1||r.bottom>H+1)&&!scrolls)bad.push(name+' is off the screen')
 }
 return bad
})
try{
 {
   // Upright: the note offers the turn, and its button asks for it.
   const {page,errors,asked}=await open({width:390,height:844})
   assert.equal(await page.isVisible('#turn'),true)
   assert.match(await page.textContent('#turnText'),/sideways/)
   const box=await page.locator('#turnGo').boundingBox()
   assert.ok(box.height>=44&&box.x>=0&&box.x+box.width<=390,'Turn screen is a full-size button on the screen')
   await page.screenshot({path:out+'/turn-upright.png'})
   await page.tap('#turnGo')
   await page.waitForFunction(()=>asked.length===2)
   assert.deepEqual(await asked(),['full hide','lock landscape'])
   // The phone is now sideways: no note, and the menu and settings fit.
   for(const [width,height] of [[844,390],[740,360],[568,320]]){
     await page.setViewportSize({width,height})
     await page.waitForFunction(()=>document.querySelector('#turn').hidden)
     assert.deepEqual(await fits(page),[],'menu at '+width+'×'+height)
     await page.tap('#open')
     assert.deepEqual(await fits(page),[],'settings at '+width+'×'+height)
     if(width===844)await page.screenshot({path:out+'/turn-settings.png'})
     await page.tap('#back')
   }
   // A battle on the smallest: every control on the screen.
   await page.tap('#royale')
   await page.waitForSelector('#bail:visible',{timeout:60000})
   assert.deepEqual(await fits(page),[],'transport')
   await page.tap('#bail')
   await page.waitForFunction(()=>/Free fall/.test(document.querySelector('#matchStatus').textContent),null,{timeout:60000})
   // The Bag button appears where Jump was; the same tap must not press it.
   await page.waitForTimeout(400)
   assert.equal(await page.evaluate(()=>document.querySelector('#pack').open),false,'Jumping out does not open the bag')
   await page.waitForFunction(()=>!/Free fall|Parachute/.test(document.querySelector('#matchStatus').textContent),null,{timeout:240000})
   await page.waitForSelector('#trigger:visible')
   assert.deepEqual(await fits(page),[],'on the ground')
   await page.screenshot({path:out+'/turn-battle.png'})
   // Turned upright mid-battle, the pause menu offers landscape again.
   await page.setViewportSize({width:390,height:844})
   await page.tap('#pause')
   await page.waitForSelector('#turn:visible')
   assert.equal((await asked()).length,2,'The first tap asked once')
   assert.deepEqual(errors,[])
   await page.close()
 }
 {
   // Any first tap on a button asks, not only the note's own.
   const {page,asked}=await open({width:390,height:844})
   await page.tap('#open')
   await page.waitForFunction(()=>asked.length===2)
   assert.deepEqual(await asked(),['full hide','lock landscape'])
   // Follow phone lets go and hides the note; it is remembered.
   await page.selectOption('#turnScreen','Follow phone')
   await page.tap('#back')
   assert.equal(await page.isHidden('#turn'),true)
   assert.equal((await asked()).at(-1),'unlock')
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('brl.preferences.1')).turnScreen),'Follow phone')
   await page.close()
 }
 {
   // A browser that refuses to hold the screen: the player is asked to turn it.
   const {page,asked}=await open({width:390,height:844},{refuse:true})
   await page.tap('#open');await page.tap('#back')
   await page.waitForFunction(()=>/rotation lock/.test(document.querySelector('#turnText').textContent))
   assert.equal(await page.isHidden('#turnGo'),true)
   assert.deepEqual(await asked(),['full hide','lock landscape'])
   await page.screenshot({path:out+'/turn-refused.png'})
   await page.close()
 }
 {
   // Follow phone from the start, and a tablet: no note, nothing asked.
   for(const [viewport,prefs] of [[{width:390,height:844},{turnScreen:'Follow phone'}],[{width:820,height:1180},{}]]){
     const {page,asked}=await open(viewport,{prefs})
     assert.equal(await page.isHidden('#turn'),true)
     await page.tap('#open');await page.tap('#back')
     assert.deepEqual(await asked(),[])
     await page.close()
   }
 }
 console.log('turn-browser: pass')
}finally{await browser.close()}
